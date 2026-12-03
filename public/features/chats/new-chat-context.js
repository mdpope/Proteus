export function changedChatSource(error) {
  if (error?.code === 'CHAT_CONTEXT_STALE') return error.details || {};
  const match = /Instructions changed\. Refresh context before starting:\s*(.+)/i.exec(error?.message || '');
  return match ? {sourceName: match[1]} : null;
}

export function mountNewChatContext({composer, surface, ownerId, active, alive, selection, refresh, accept, picker, toast, changed}) {
  const actions = composer.querySelector('.composer-actions');
  const send = actions.querySelector('button');
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.contextRefresh = '';
  const feedback = document.createElement('div');
  feedback.className = 'note new-chat-context-feedback';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  const review = document.createElement('button');
  review.type = 'button';
  review.textContent = 'Review sources';
  review.onclick = () => {
    const sources = picker();
    if (!sources) return;
    sources.open = true;
    const summary = sources.querySelector('summary');
    summary?.scrollIntoView({block: 'nearest'});
    summary?.focus({preventScroll: true});
  };
  feedback.append(status, review);
  actions.parentElement.after(feedback);
  send.before(button);
  // Clicking a refresh button must not move the editor's focus or scroll position.
  button.addEventListener('mousedown', event => event.preventDefault());

  let scope = selection().workspaceId;
  const saved = surface?.tab.newChatDraft?.contextRecovery;
  let state = saved?.ownerId === ownerId && saved?.workspaceId === scope ? saved : null;
  let pending, revision = 0;

  function paint() {
    const focused = document.activeElement === button;
    button.hidden = !pending && (!state || state.phase === 'refreshed');
    button.disabled = !!pending;
    button.textContent = pending ? 'Refreshing context…' : state?.phase === 'error' ? 'Retry refresh' : 'Refresh context';
    status.textContent = pending ? 'Refreshing context…' : state?.message || '';
    review.hidden = !state?.review || !!pending;
    changed?.();
    if (focused && button.hidden && active()) (send.disabled ? composer.querySelector('textarea') : send).focus({preventScroll: true});
  }

  function setState(value) {
    state = value && {...value, ownerId, workspaceId: scope};
    surface?.remember({contextRecovery: state});
    paint();
  }

  function scopeChanged() {
    const id = selection().workspaceId;
    if (id === scope) return;
    scope = id;
    revision++;
    pending = null;
    setState(null);
  }

  function run() {
    if (!alive()) return;
    scopeChanged();
    if (pending) return pending;
    const requestedRevision = revision;
    const current = () => alive() && revision === requestedRevision && selection().workspaceId === scope;
    const task = Promise.resolve().then(async () => {
      try {
        while (current()) {
          const requested = selection();
          const result = await refresh(requested);
          if (!current()) return;
          if (result?.workspaceId && result.workspaceId !== requested.workspaceId) throw Error('The owner returned context for a different workspace.');
          if (result?.handled) return;
          accept(result);
          // Selection changes during the scan stay in the draft. Verify the
          // revised selection before announcing that it is ready to send.
          if (JSON.stringify(requested) !== JSON.stringify(selection())) continue;
          const issues = result?.issues || [];
          if (result?.refreshed === true && !issues.length) setState({phase: 'refreshed', message: 'Context refreshed'});
          else if (issues.length) {
            const retry = issues.some(issue => ['CONTEXT_SCAN_FAILED', 'CONTEXT_SCOPE_CHANGED', 'CHAT_CONTEXT_STALE'].includes(issue.code));
            setState({phase: retry ? 'error' : 'review', review: issues.some(issue => issue.sourceId || issue.sourceName || issue.code === 'CONTEXT_VALIDATION_FAILED'), message: issues.map(issue => issue.message).join(' ')});
          }
          else setState({phase: 'error', message: 'The owning computer could not verify the selected sources.'});
          return;
        }
      } catch (error) {
        if (current()) setState({phase: 'error', message: error.message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')});
      } finally {
        if (pending === task) {
          pending = null;
          if (current()) paint();
        }
      }
    });
    pending = task;
    paint();
    return task;
  }

  button.onclick = run;
  paint();
  return {
    get blocking() { return !!pending || !!state && state.phase !== 'refreshed'; },
    run,
    scopeChanged,
    warn({sourceName}, {notify = true} = {}) {
      scopeChanged();
      const message = sourceName ? `${sourceName} changed on disk. Refresh context to load the latest instructions.` : 'An instruction source changed on disk. Refresh context to load the latest instructions.';
      setState({phase: 'stale', message});
      const requestedRevision = revision;
      if (notify) toast({message, dedupeKey: crypto.randomUUID(), actions: [{label: 'Refresh context', run: () => {
        if (revision === requestedRevision && selection().workspaceId === scope) return run();
      }}]});
    },
  };
}
