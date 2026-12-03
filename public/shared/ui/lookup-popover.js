import {captureTextAtPoint, googleLookupURL, lookupDefinition, lookupLabel} from './text-lookup.js';

const captures = new WeakMap();
let dismissCurrent;

export function capturedLookup(event) { return captures.get(event); }

export function rememberResolvedLookup(event,text,origin) {
  captures.set(event,{text,origin,target:event.target,x:event.clientX,y:event.clientY,focus:document.activeElement});
}

export function rememberLookup(event, captureOrigin) {
  if (captures.has(event)) return captures.get(event);
  const target = event.composedPath()[0];
  const hit = captureTextAtPoint(document,event.clientX,event.clientY,target);
  const origin = hit && captureOrigin(event,target);
  const value = origin && {...hit, origin, target,
    focus:document.activeElement, inputStart:target.selectionStart, inputEnd:target.selectionEnd, inputDirection:target.selectionDirection};
  captures.set(event,value || null);
  return value;
}

export function lookupItems(event, items) {
  const lookup = capturedLookup(event);
  return lookup ? [{id:'lookup-text',label:lookupLabel(lookup.text)},...items] : items;
}

export function showLookup(capture) {
  if (!capture?.origin.valid()) return;
  dismissCurrent?.();
  const {origin, text, focus} = capture, controller = new AbortController();
  const popup = document.createElement('section');
  popup.className = 'proteus-lookup'; popup.setAttribute('role','dialog'); popup.setAttribute('aria-label','Lookup');
  const parent = capture.target?.closest('dialog[open]') || document.body;
  let observer,closed=false;
  const close = (restore = false) => {
    if(closed)return;
    closed=true;
    controller.abort(); observer?.disconnect(); popup.remove(); dismissCurrent = null;
    if (restore && focus?.isConnected) {
      focus.focus?.({preventScroll:true});
      if (Number.isInteger(capture.inputStart)) capture.target.setSelectionRange?.(capture.inputStart,capture.inputEnd,capture.inputDirection);
    }
  };
  dismissCurrent = close;
  mountLookup(popup, text, {
    signal:controller.signal, search:async () => {
      if (!origin.valid()) return close();
      await origin.search(googleLookupURL(text));close();
    }, changed:() => place()
  });
  parent.append(popup);
  function place() {
    const rect = popup.getBoundingClientRect();
    popup.style.left = Math.max(6,Math.min(capture.x,innerWidth-rect.width-6))+'px';
    popup.style.top = Math.max(6,Math.min(capture.y+3,innerHeight-rect.height-6))+'px';
  }
  place();
  document.addEventListener('pointerdown', event => {if (!popup.contains(event.target)) close();}, {capture:true,signal:controller.signal});
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {event.preventDefault();event.stopImmediatePropagation();close(true);}
    if(event.key==='Tab'&&!popup.contains(document.activeElement)){event.preventDefault();popup.querySelector('button')?.focus();}
  }, {capture:true,signal:controller.signal});
  window.addEventListener('pagehide', () => close(), {once:true,signal:controller.signal});
  window.addEventListener('blur', () => close(), {once:true,signal:controller.signal});
  observer = new MutationObserver(() => {if (!origin.valid()) close();});
  observer.observe(document.body,{childList:true,subtree:true});
}

// The native browser popup supplies its own lifetime, position and Search handler.
export function mountLookup(popup, text, {signal, search, changed = () => {}}) {
  const term = document.createElement('h2'); term.textContent = text;
  const status = document.createElement('div'); status.setAttribute('role','status'); status.textContent = 'Looking up…';
  const action = document.createElement('button'); action.type = 'button'; action.textContent = 'Search Google';
  let opening = false;
  action.onclick = async () => {
    if (opening) return;
    opening = true;
    try {await search();} catch(error) {status.textContent=error.message;opening=false;changed();}
  };
  popup.replaceChildren(term,status,action);
  void lookupDefinition(text,{signal}).then(result => {
    if (signal.aborted) return;
    if (result.state === 'defined') {
      const part = document.createElement('em'); part.textContent = result.part || '';
      const definition = document.createElement('p'); definition.textContent = result.definition;
      const attribution = document.createElement('small');
      if (result.source) {
        const source=document.createElement('span');source.textContent=`Source ${new URL(result.source).hostname}`;source.title=result.source;
        attribution.append(source);
      }
      if (result.license) {
        const license=document.createElement('span');license.textContent=(result.source?' · ':'')+result.license;
        if(result.licenseURL)license.title=result.licenseURL;
        attribution.append(license);
      }
      if (!attribution.textContent) attribution.textContent = 'Free Dictionary API';
      status.replaceChildren(part,definition,attribution);
    } else status.textContent = result.state === 'missing' ? 'No dictionary entry' : result.state === 'unavailable' ? 'Dictionary unavailable' : '';
    changed();
  });
}

export function installLookupMenus({captureOrigin, menu, nativeEdits = false}) {
  document.addEventListener('contextmenu', event => {
    if (!event.target.closest?.('.proteus-lookup,.proteus-context-menu')) rememberLookup(event,captureOrigin);
  },true);
  window.addEventListener('contextmenu', event => {
    const capture=capturedLookup(event);
    if (event.defaultPrevented || !capture) return;
    const editable = capture.target.isContentEditable || capture.target.closest('input,textarea');
    if (editable && nativeEdits) return;
    const link = capture.target.closest('a[href]');
    const items = editable ? [
      {id:'undo',label:'Undo'}, {id:'redo',label:'Redo'}, {id:'cut',label:'Cut'},
      {id:'copy',label:'Copy'}, {id:'paste',label:'Paste'}, {id:'selectAll',label:'Select All'}
    ] : [
      {id:'copy',label:'Copy',enabled:!!window.getSelection()?.toString()},
      ...(link ? [{id:'copy-link',label:'Copy link address'},{id:'open-link',label:'Open link in new tab'}] : [])
    ];
    void menu(event,items).then(async choice => {
      if (choice === 'copy-link') await navigator.clipboard.writeText(link.href);
      else if (choice === 'open-link') window.open(link.href,'_blank','noopener,noreferrer');
      else if (choice === 'paste' && navigator.clipboard?.readText) document.execCommand('insertText',false,await navigator.clipboard.readText());
      else if (choice) document.execCommand(choice);
    }).catch(error=>document.dispatchEvent(new CustomEvent('proteus-notice',{detail:error.message})));
  });
}
