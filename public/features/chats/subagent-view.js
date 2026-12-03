import {imageZoomView} from '../../shared/ui/content-zoom.js';

// Retain the selected agent across a parent header remount without keeping
// detached panels or background subscriptions alive.
const selections = new Map();
const mounts = new WeakMap();
const element = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const button = (text, click) => {
  const node = element('button', '', text);
  node.type = 'button'; node.onclick = click;
  return node;
};
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const revision = row => JSON.stringify([row.eventCount, row.eventRevision, row.status]);

function selection(id) {
  return {id, events: new Map(), live: {}, liveOrder: {}, end: 0, floor: 0, earlier: null,
    following: true, top: 0, expanded: new Set(), revision: null};
}

// Absolute journal offsets survive pagination and equal or missing timestamps.
// Historical responses can fill gaps but cannot replace the current live tail.
export function mergeAgentPage(state, page, historical = false) {
  if (page.id !== state.id) throw Error('This owner returned a different agent conversation.');
  const start = page.eventStart || 0;
  state.floor = Math.max(state.floor, page.retainedStart ?? (page.earlier == null ? start : 0));
  (page.events || []).forEach((event, index) => {
    const offset = start + index;
    if (offset >= state.floor && (!historical || !state.events.has(offset))) state.events.set(offset,event);
  });
  for (const index of state.events.keys()) if (index < state.floor) state.events.delete(index);
  if (!historical) {
    state.live = page.liveMessages || {};
    state.liveOrder = page.liveOrder || {};
    state.end = page.eventCount ?? start + (page.events?.length || 0);
    state.truncated = page.truncated;
  }
  let cursor = state.end;
  while (cursor > state.floor && state.events.has(cursor - 1)) cursor--;
  state.earlier = cursor > state.floor ? cursor : null;
}

function visibleEntries(state) {
  const entries = Array.from(state.events, ([index, event]) => ({
    key: 'e' + index, order: event.sequence ?? index + 1, event
  }));
  for (const [key, text] of Object.entries(state.live)) {
    const position = state.liveOrder[key];
    entries.push({key: 's' + key, order: position?.sequence ?? (Number.isFinite(position) ? position : Infinity),
      event: {role: 'assistant', text, streaming: true}});
  }
  return entries.sort((a,b) => a.order - b.order);
}

function readAnchor(view) {
  const top = view.scroll.getBoundingClientRect().top;
  for (const entry of view.messages.children) {
    const rect = entry.getBoundingClientRect();
    if (rect.bottom > top) return {key: entry.dataset.key, offset: rect.top - top};
  }
}

function position(view, anchor) {
  const state = view.state;
  if (!state || !view.panel.isConnected || view.panel.hidden) return;
  if (state.following) view.scroll.scrollTop = view.scroll.scrollHeight;
  else if (anchor) {
    const entry = view.nodes.get(anchor.key);
    if (entry) view.scroll.scrollTop += entry.getBoundingClientRect().top - view.scroll.getBoundingClientRect().top - anchor.offset;
    else view.scroll.scrollTop = state.top;
  } else view.scroll.scrollTop = state.top;
  state.top = view.scroll.scrollTop;
}

function paint(view) {
  const state = view.state;
  const anchor = !state.following && readAnchor(view);
  view.earlier.hidden = state.earlier == null;
  view.earlier.disabled = !!view.older;
  view.truncated.hidden = !state.truncated;
  const keep = new Set();
  let next = view.messages.firstElementChild;
  for (const {key, event} of visibleEntries(state)) {
    let row = view.nodes.get(key);
    const tool = event.role === 'tool' || !!event.data?.tool;
    const text = tool && typeof event.data?.tool?.output === 'string'
      ? event.data.tool.output : event.text || '';
    if (!row) {
      row = element(tool ? 'details' : 'article', tool ? 'activity-group subagent-tool' :
        'message remote-message ' + (['assistant','user','system'].includes(event.role) ? event.role : 'system'));
      row.dataset.key = key;
      if (tool) {
        row.append(element('summary'), element('pre', 'subagent-tool-output'));
        row.open = state.expanded.has(key);
        row.ontoggle = () => {
          if (row.open) { state.expanded.add(key); setText(row.lastChild, row.agentText); }
          else { state.expanded.delete(key); setText(row.lastChild, ''); }
        };
      } else row.append(element('div', 'role'), element('div', 'text'));
      view.nodes.set(key, row);
    }
    const stamp = event.at && view.options.time ? view.options.time(event.at) : '';
    const name = tool ? (event.toolName || event.data?.tool?.name || 'Tool output') : event.role === 'assistant' ? (view.row.name || 'Assistant') : event.role;
    setText(row.firstChild, [name, event.streaming ? 'streaming' : stamp].filter(Boolean).join(' · '));
    if (row.agentText !== text) {
      row.agentText = text;
      if (tool) {
        if (row.open) setText(row.lastChild, row.agentText);
      } else {
        const render = view.options.renderMarkdown || globalThis.ProteusMarkdown.mount;
        render(row.lastChild, row.agentText, {...view.options, zoomImage: imageZoomView, resize: () => {
          if (view.state === state && state.following) position(view);
        }});
      }
    }
    if (row === next) next = next.nextElementSibling;
    else view.messages.insertBefore(row, next);
    keep.add(key);
  }
  for (const [key, row] of view.nodes) if (!keep.has(key)) {
    row.remove(); view.nodes.delete(key); state.expanded.delete(key);
  }
  position(view, anchor);
}

async function load(view, before) {
  const {state, row} = view;
  if (!state || !view.options.agentPage) return;
  const historical = before !== undefined;
  const slot = historical ? 'older' : 'tail';
  if (view[slot]) return;
  const request = {}, requestedRevision = revision(row);
  view[slot] = request;
  view.earlier.disabled = !!view.older;
  if (!state.events.size && !historical) setText(view.status, 'Loading agent conversation…');
  try {
    const page = await view.options.agentPage(state.id, before);
    if (view[slot] !== request || view.state !== state || !view.panel.isConnected) return;
    mergeAgentPage(state, page, historical);
    if (!historical) state.revision = requestedRevision;
    setText(view.status, state.events.size || Object.keys(state.live).length ? '' :
      view.row.transcriptAvailable ? 'Waiting for agent messages…' : 'No transcript is available for this agent.');
    view.retry.hidden = true;
    paint(view);
  } catch (error) {
    if (view[slot] !== request || view.state !== state || !view.panel.isConnected) return;
    setText(view.status, error.message);
    view.retry.hidden = false;
    view.retry.onclick = () => void load(view, before);
  } finally {
    if (view[slot] === request) {
      view[slot] = null;
      view.earlier.disabled = !!view.older;
      // Coalesce owner updates that arrived while the previous tail was in flight.
      if (!historical && view.state === state && view.panel.isConnected && revision(view.row) !== requestedRevision) void load(view);
    }
  }
}

function createViewer(target, title, id) {
  const panel = element('section', 'subagent-panel');
  panel.setAttribute('aria-label','Agent conversation'); panel.hidden = true;
  const tabs = element('div','subagent-tabs'), task = element('p','note subagent-task');
  const scroll = element('div','subagent-transcript'), messages = element('div','conversation-messages');
  scroll.tabIndex = 0; scroll.setAttribute('role','region'); scroll.setAttribute('aria-label','Agent messages');
  const status = element('p','note subagent-status'), truncated = element('p','note','Earlier agent detail is outside the retained history.');
  const view = {target,id,panel,tabs,task,scroll,messages,status,truncated,nodes:new Map()};
  const toggle = button('Agents', () => select(view, view.state ? null : view.run.subagents?.[0]?.id, true));
  toggle.className = 'subagent-toggle'; title.append(toggle);
  const back = button('Parent conversation', () => select(view,null,true));
  const latest = button('↓ Latest', () => { view.state.following = true; position(view); scroll.focus({preventScroll:true}); });
  latest.setAttribute('aria-label','Jump to latest agent message'); latest.className = 'subagent-latest';
  const toolbar = element('div','subagent-toolbar'); toolbar.append(back,tabs,latest);
  const earlier = button('Earlier agent messages', () => void load(view,view.state.earlier));
  const retry = button('Retry', () => void load(view)); retry.hidden = earlier.hidden = truncated.hidden = true;
  status.setAttribute('role','status');
  scroll.append(earlier,truncated,status,retry,messages); panel.append(toolbar,task,scroll); target.before(panel);
  Object.assign(view,{toggle,earlier,retry});
  scroll.addEventListener('scroll', () => {
    if (!view.state || panel.hidden) return;
    view.state.top = scroll.scrollTop;
    view.state.following = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 32;
  },{passive:true});
  return view;
}

function select(view, id, userAction) {
  const {target,run,panel} = view;
  const row = run.subagents?.find(item => item.id === id);
  if (row && view.state?.id !== row.id) {
    const parentScroll = target.querySelector('.conversation');
    if (!view.state && parentScroll) view.parentTop = parentScroll.scrollTop;
    const saved = selections.get(run.id);
    view.state = saved?.id === row.id ? saved : selection(row.id);
    view.state.view = new WeakRef(view);
    selections.delete(run.id); selections.set(run.id,view.state);
    while (selections.size > 16) selections.delete(selections.keys().next().value);
    view.nodes.clear(); view.messages.replaceChildren(); view.tail = view.older = null;
    view.retry.hidden = true; view.navSignature = null;
    view.row = row; view.needsPaint = true;
  }
  if (!row) {
    selections.delete(run.id); view.state = null; view.tail = view.older = null;
    view.nodes.clear(); view.messages.replaceChildren(); view.navSignature = null;
  }
  const pane = target.closest('.chat-pane,.remote-chat-main') || target.parentElement;
  for (const other of [target, pane.querySelector('#remote-composer,.composer'), pane.querySelector(':scope > .pending,:scope > .remote-pending')]) other?.classList.toggle('subagent-parent-hidden', !!row);
  panel.hidden = !row; view.toggle.setAttribute('aria-expanded',String(!!row));
  if (!row) {
    if (userAction) {
      view.restoreParent?.();
      const parentScroll = target.querySelector('.conversation');
      if (parentScroll && Number.isFinite(view.parentTop)) {
        parentScroll.scrollTop = view.parentTop;
        parentScroll.dispatchEvent(new Event('proteus:view-restored'));
      }
      view.toggle.focus({preventScroll:true});
    }
    return;
  }
  view.row = row;
  const signature = JSON.stringify([id,run.subagents.map(agent=>[agent.id,agent.name,agent.status])]);
  if (view.navSignature !== signature) {
    view.navSignature = signature;
    view.tabs.replaceChildren(...run.subagents.map(agent => {
      const tab = button((agent.name || 'Agent') + ' · ' + (agent.status || 'unknown'), () => select(view,agent.id,true));
      tab.setAttribute('aria-pressed',String(agent.id === id)); return tab;
    }));
  }
  setText(view.task,row.task || ''); view.task.hidden = !row.task;
  if (view.needsPaint) { paint(view); view.needsPaint = false; }
  if (!view.options.agentPage) setText(view.status,'This computer cannot provide the agent transcript.');
  else if (view.state.revision !== revision(row)) void load(view);
}

// Only the selected parent can request a child page. No child run actions are
// exposed. Parent refreshes can update the header without replacing the reader.
export function refreshSelectedSubagent(target,run) {
  const view = mounts.get(target);
  if (!view?.state || view.id !== run.id || !view.panel.isConnected) return false;
  view.run = run;
  setText(view.toggle,'Agents ' + (run.subagents?.length || 0));
  select(view,view.state.id,false);
  return !!view.state;
}

export function mountSubagentViewer(target,run,options,restoreParent) {
  let view = mounts.get(target);
  if (!view && !run.subagents?.length) return false;
  const root = target.closest('#main,.remote-chat-main') || target.parentElement;
  const title = root?.querySelector('.chat-title-line') || root?.querySelector('#peer-run-title')?.parentElement ||
    target.closest('.remote-chat-view')?.querySelector('.remote-chat-title-line');
  if (!title) return false;
  if (view && view.id !== run.id) { select(view,null,false);view.toggle.remove();view.panel.remove();view = null; }
  let reattached = false;
  if (!view) {
    const previous = selections.get(run.id)?.view?.deref();
    if (previous && !previous.target.isConnected) {
      view = previous; view.target = target;
      title.append(view.toggle); target.before(view.panel); reattached = true;
    } else view = createViewer(target,title,run.id);
    mounts.set(target,view);
  }
  view.run = run; view.options = options; view.restoreParent = restoreParent;
  view.toggle.hidden = !run.subagents?.length;
  setText(view.toggle,'Agents ' + (run.subagents?.length || 0));
  const selected = view.state?.id || selections.get(run.id)?.id;
  if (selected) select(view,selected,false);
  if (reattached) position(view);
  return !!view.state;
}
