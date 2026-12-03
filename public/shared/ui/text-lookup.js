const dictionaryOrigin = 'https://api.dictionaryapi.dev';

export function lookupLabel(text) {
  const characters = [...text.replace(/\s+/g, ' ').trim()];
  return 'Lookup ' + (characters.length > 48 ? characters.slice(0, 47).join('') + '…' : characters.join(''));
}

export function googleLookupURL(text) {
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('q', text);
  return url.href;
}

function dictionaryTerm(text) {
  const term = text.trim().replace(/\s+/g, ' ');
  return /^[\p{L}\p{M}]+(?:[’'\-][\p{L}\p{M}]+)*(?: [\p{L}\p{M}]+(?:[’'\-][\p{L}\p{M}]+)*){0,4}$/u.test(term) && term.length <= 120 ? term : null;
}

export async function lookupDefinition(text, {signal, request = globalThis.fetch} = {}) {
  const term = dictionaryTerm(text);
  if (!term) return {state:'search'};
  const timeout = AbortSignal.timeout(8000);
  try {
    const response = await request(`${dictionaryOrigin}/api/v2/entries/en/${encodeURIComponent(term)}`, {
      credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', cache:'no-store',
      signal:signal ? AbortSignal.any([signal, timeout]) : timeout
    });
    if (response.status === 404) return {state:'missing'};
    if (!response.ok) return {state:'unavailable'};
    const entries = await response.json();
    if (!Array.isArray(entries)) return {state:'unavailable'};
    for (const entry of entries) {
      for (const meaning of entry?.meanings || []) {
        const definition = meaning?.definitions?.find(row => typeof row?.definition === 'string' && row.definition.trim());
        if (!definition) continue;
        return {state:'defined', definition:definition.definition, part:meaning.partOfSpeech,
          source:entry.sourceUrls?.find(httpsURL), license:entry.license?.name,
          licenseURL:httpsURL(entry.license?.url) ? entry.license.url : null};
      }
    }
    return {state:'missing'};
  } catch {
    return {state:'unavailable'};
  }
}

function httpsURL(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
}

// Self-contained so the desktop owner can run the same hit test in a website's isolated world.
export function captureTextAtPoint(doc, x, y, eventTarget) {
  const view = doc.defaultView;
  const target = eventTarget?.nodeType === 1 ? eventTarget : doc.elementFromPoint(x, y);
  if (!target || target.closest('input[type=password], [data-lookup-exclude]')) return null;
  const field = target.closest('input,textarea');
  const contains = rect => rect.width > 0 && rect.height > 0 && x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom;
  const box = rect => ({x:rect.left, y:rect.bottom});
  const segmenter = new Intl.Segmenter(undefined, {granularity:'word'});
  const wordAt = (text, offset) => {
    const word = segmenter.segment(text).containing(offset);
    return word?.isWordLike ? word : null;
  };
  function hit(textNode, selection, root) {
    const range = doc.createRange();
    if (selection?.start < selection?.end) {
      range.setStart(textNode,selection.start);range.setEnd(textNode,selection.end);
      const rect=[...range.getClientRects()].find(contains);
      if (rect) return {text:textNode.data.slice(selection.start,selection.end),...box(rect)};
    }
    const caret = doc.caretPositionFromPoint?.(x, y, root ? {shadowRoots:[root]} : undefined) || doc.caretRangeFromPoint?.(x,y);
    const node = caret?.offsetNode || caret?.startContainer;
    const offset = caret?.offset ?? caret?.startOffset;
    if (!node || node.nodeType !== 3 || (textNode ? node !== textNode : !target.contains(node))) return null;
    const text = node.data;
    for (const index of [offset, offset - 1]) {
      const word = wordAt(text,index);
      if (!word) continue;
      range.setStart(node,word.index); range.setEnd(node,word.index+word.segment.length);
      const rect = [...range.getClientRects()].find(contains);
      if (rect) return {text:word.segment,...box(rect)};
    }
    return null;
  }
  if (field) {
    if (field.tagName === 'INPUT' && !['text','search','url','tel','email','number'].includes(field.type)) return null;
    const value = field.value, bounds = field.getBoundingClientRect();
    if (!value || !contains(bounds)) return null;
    const container = doc.createElement('div'), root = container.attachShadow({mode:'open'}), mirror = doc.createElement('div');
    const style = view.getComputedStyle(field);
    Object.assign(container.style, {position:'fixed', inset:'0', zIndex:'2147483647', pointerEvents:'none'});
    Object.assign(mirror.style, {all:'initial', position:'fixed', pointerEvents:'auto', opacity:'0', overflow:'hidden',
      left:bounds.left+'px', top:bounds.top+'px', width:bounds.width+'px', height:bounds.height+'px', boxSizing:'border-box',
      borderStyle:'solid', borderColor:'transparent', whiteSpace:field.tagName==='TEXTAREA'&&field.wrap!=='off'?'pre-wrap':'pre', overflowWrap:'break-word'});
    for (const property of ['font','lineHeight','letterSpacing','wordSpacing','textIndent','textAlign','textTransform','tabSize','direction','paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth']) mirror.style[property]=style[property];
    if (field.tagName==='INPUT' && style.lineHeight==='normal') mirror.style.lineHeight=Math.max(1,field.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom))+'px';
    const textNode = doc.createTextNode(value);
    mirror.append(textNode); root.append(mirror);doc.documentElement.append(container);
    try {
      mirror.scrollLeft=field.scrollLeft; mirror.scrollTop=field.scrollTop;
      const start=field.selectionStart,end=field.selectionEnd;
      return hit(textNode,Number.isInteger(start)&&start<end?{start,end}:null,root);
    } finally {container.remove();}
  }
  const selection = view.getSelection();
  if (selection && !selection.isCollapsed && selection.toString().trim()) {
    for (let index=0;index<selection.rangeCount;index++) {
      const range=selection.getRangeAt(index);
      if (!range.intersectsNode(target)) continue;
      const rect=[...range.getClientRects()].find(contains);
      if (rect) return {text:selection.toString(),...box(rect)};
    }
  }
  return hit(null,null,null);
}
