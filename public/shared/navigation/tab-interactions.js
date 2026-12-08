// Shared tab-strip behavior. The scroll mask appears only when the strip is clipped.
const revealedStrips=new Map();
export function resetTabReveals(){
  for(const record of revealedStrips.values()){cancelAnimationFrame(record.frame);clearTimeout(record.expiry);record.resize?.disconnect();}
  revealedStrips.clear();
}
export function revealWholeTab(list,node,margin=8){
  if(!list?.isConnected||!node?.isConnected)return;
  const bounds=list.getBoundingClientRect(),rect=node.getBoundingClientRect();
  if(rect.width>bounds.width-margin*2){list.scrollLeft+=rect.left-bounds.left;return;}
  if(rect.left<bounds.left+margin)list.scrollLeft-=bounds.left+margin-rect.left;
  else if(rect.right>bounds.right-margin)list.scrollLeft+=rect.right-bounds.right+margin;
}
// Detect insertions at the strip boundary, including background/link/tool opens.
// Retain pending work across a DOM replacement; metadata polls and reorders do not scroll.
export function revealNewTabs(list,key,selector,getId){
  if(!list)return;
  const nodes=[...list.querySelectorAll(selector)],ids=nodes.map(getId),prior=revealedStrips.get(key);
  const record=prior||{ids:new Set(ids),pending:null,frame:null,tracked:null};
  const added=prior?ids.filter(id=>!record.ids.has(id)):[];
  record.ids=new Set(ids);record.list=list;record.selector=selector;record.getId=getId;
  if(added.length){
    record.pending=added.at(-1);record.tracked=record.pending;record.expires=Date.now()+10000;
    const addedNode=nodes[ids.indexOf(record.pending)];
    record.linked=addedNode.hasAttribute('data-linked-insertion');
    if(record.linked&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      addedNode.firstElementChild?.animate([{transform:'translateX(8px)'},{transform:'translateX(0)'}],{duration:160,easing:'ease-out'});
    }
  }
  revealedStrips.delete(key);revealedStrips.set(key,record);
  const stopTracking=()=>{record.resize?.disconnect();record.observedList=null;record.observedTab=null;clearTimeout(record.expiry);};
  while(revealedStrips.size>128){const oldest=revealedStrips.keys().next().value,expired=revealedStrips.get(oldest);expired.resize?.disconnect();clearTimeout(expired.expiry);revealedStrips.delete(oldest);}
  const cancel=()=>{record.pending=null;record.tracked=null;stopTracking();};
  if(!list.dataset.revealBound){list.dataset.revealBound='true';for(const event of ['wheel','pointerdown','touchstart','keydown'])list.addEventListener(event,cancel,{passive:true});}
  const schedule=()=>{
  if(!record.pending&&(!record.tracked||Date.now()>record.expires)){stopTracking();return;}
  if(record.frame)return;
  // Chrome adds its right-side overview control in the next frame. Measure
  // after that layout settles so its width cannot clip the newly revealed tab.
  record.frame=requestAnimationFrame(()=>{record.frame=requestAnimationFrame(()=>{
    record.frame=null;const current=record.list;if(!current.isConnected)return;
    const tab=[...current.querySelectorAll(record.selector)].find(node=>record.getId(node)===(record.pending||record.tracked));
    if(!tab){stopTracking();return;}
    if(record.linked){
      const overflow=tab.getBoundingClientRect().right-current.getBoundingClientRect().right;
      if(overflow>0)current.scrollLeft+=overflow;
    }else revealWholeTab(current,tab);
    record.pending=null;
    if(record.observedList!==current||record.observedTab!==tab){
      stopTracking();record.observedList=current;record.observedTab=tab;
      record.resize=new ResizeObserver(schedule);record.resize.observe(current);record.resize.observe(tab);
      record.expiry=setTimeout(cancel,Math.max(0,record.expires-Date.now()));
    }
  });});
  };
  schedule();
}
export function bindTabEdges(list) {
  if (!list) return;
  const update = () => {
    const left = list.scrollLeft > 1;
    const right = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
    list.classList.toggle('clipped-left', left);
    list.classList.toggle('clipped-right', right);
  };
  list.addEventListener('scroll', update, {passive:true});
  const observer=new ResizeObserver(update);observer.observe(list);
  requestAnimationFrame(update);
  return () => observer.disconnect();
}

// Reordering never moves a tab across its parent or over a fixed workspace tab.
export function bindTabReorder(list, selector, getId, move, {start,finish}={}) {
  if (!list) return;
  let dragged = null;
  const nodes = () => [...list.querySelectorAll(selector)];
  for (const node of nodes()) {
    node.draggable = true;
    node.setAttribute('aria-keyshortcuts', 'Alt+Shift+ArrowLeft Alt+Shift+ArrowRight');
    node.addEventListener('dragstart', event => {
      dragged = getId(node); node.classList.add('dragging');
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', dragged);
      start?.(dragged,event.dataTransfer);
    });
    node.addEventListener('dragend', () => {
      dragged = null;
      finish?.();
      for (const item of nodes()) item.classList.remove('dragging', 'drop-before', 'drop-after');
    });
    node.addEventListener('dragover', event => {
      if (!dragged || dragged === getId(node)) return;
      event.preventDefault(); event.dataTransfer.dropEffect = 'move';
      const after = event.clientX > node.getBoundingClientRect().left + node.clientWidth / 2;
      for (const item of nodes()) item.classList.remove('drop-before', 'drop-after');
      node.classList.add(after ? 'drop-after' : 'drop-before');
      const rect = list.getBoundingClientRect();
      if (event.clientX < rect.left + 28) list.scrollLeft -= 18;
      if (event.clientX > rect.right - 28) list.scrollLeft += 18;
    });
    node.addEventListener('drop', event => {
      event.preventDefault();
      const source = dragged, target = getId(node), after = event.clientX > node.getBoundingClientRect().left + node.clientWidth / 2;
      dragged = null;for(const item of nodes())item.classList.remove('dragging','drop-before','drop-after');
      if (source && target && source !== target) move(source, target, after);
    });
    node.addEventListener('keydown', event => {
      if (!(event.altKey && event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key))) return;
      const items = nodes(), index = items.indexOf(node), direction = event.key === 'ArrowLeft' ? -1 : 1;
      const neighbor = items[index + direction]; if (!neighbor) return;
      event.preventDefault(); move(getId(node), getId(neighbor), direction > 0);
    });
  }
}

export function reorderById(items, source, target, after, getId = item => item.id) {
  const from = items.findIndex(item => getId(item) === source);
  const to = items.findIndex(item => getId(item) === target);
  if (from < 0 || to < 0 || from === to) return false;
  const [item] = items.splice(from, 1);
  const index = items.findIndex(entry => getId(entry) === target);
  items.splice(index + (after ? 1 : 0), 0, item);
  return true;
}
// Use the displayed order before removal so a bulk close can skip every tab
// being removed. Only the owning strip decides its empty-state destination.
export function successorAfterClose(order, selected, survives = () => true) {
  const index = order.indexOf(selected);
  if (index < 0) return undefined;
  for (let i = index + 1; i < order.length; i++) if (survives(order[i])) return order[i];
  for (let i = index - 1; i >= 0; i--) if (survives(order[i])) return order[i];
}

/** The tab to show when `tab` leaves its strip (moved or sent elsewhere) while
 * active: its right neighbour, else left, else its parent. Moving never follows the
 * tab into its destination; the user stays in the current project/scope. */
export function neighborAfterRemoval(tabs, tab, visible = item => !item.hidden && !item.navigationClosed, {preferLeft=false}={}) {
  const siblings = tabs.filter(item => item === tab || ((item.parentId || null) === (tab.parentId || null) && visible(item)));
  const index = siblings.indexOf(tab), next = preferLeft ? siblings[index - 1] || siblings[index + 1] : successorAfterClose(siblings, tab);
  return next ? next.id : (tab.parentId || 'overview');
}

// One delegated hint serves every strip, including dynamically mounted feature
// tabs. Text stays in this window; private page metadata is never captured.
let hintsInstalled=false;
export function installTabHints({nativeHint}={}){
 if(hintsInstalled||typeof document==='undefined')return;hintsInstalled=true;
 let timer,hint,target,nativeToken;
 const observer=new MutationObserver(()=>{if(target&&!target.isConnected)hide();});
 const selector='[data-tab-hint],[data-tab],[data-chat-subtab],[data-team-tab],[data-preview-page],.shell-tab>a,.feature-tab-bar button:not([aria-label^="Close"]):not(.tabclose),.shell-tabbar [data-shell-tab],.remote-inner-tabs [data-chat-document],.remote-inner-tabs [data-chat-panel]';
 const hide=()=>{
  clearTimeout(timer);observer.disconnect();hint?.remove();hint=null;target=null;
  if(nativeToken){const token=nativeToken;nativeToken=null;void nativeHint({token,visible:false}).catch(()=>{});}
 };
 const show=node=>{
  hide();target=node;timer=setTimeout(async()=>{
   if(!node.isConnected)return;hint=document.createElement('div');hint.className='proteus-tab-hint';hint.setAttribute('role','tooltip');
   const name=node.dataset.tabHint||node.querySelector('span:last-child')?.textContent||node.textContent;
   const title=document.createElement('strong');title.textContent=name?.trim().slice(0,800)||'Tab';hint.append(title);
   const url=node.dataset.tabUrl||(node.title&&node.title!==name?node.title:'');if(/^https?:/.test(url)){const detail=document.createElement('span');detail.textContent=url.slice(0,1000);hint.append(detail);}
   const current=hint;
   if(nativeHint)current.style.visibility='hidden';
   document.body.append(current);
   const anchor=node.getBoundingClientRect(),width=current.offsetWidth,height=current.offsetHeight;
   const x=Math.max(8,Math.min(anchor.left,innerWidth-width-8)),y=Math.max(8,Math.min(innerHeight-height-8,anchor.bottom+6));
   current.style.left=x+'px';current.style.top=y+'px';
   observer.observe(document.body,{childList:true,subtree:true});
   if(!nativeHint)return;
   const token=nativeToken=crypto.randomUUID(),style=getComputedStyle(current),detail=current.querySelector('span');
   const shown=await nativeHint({token,visible:true,bounds:{x,y,width,height},title:title.textContent,detail:detail?.textContent,colors:{background:style.backgroundColor,text:style.color,border:style.borderTopColor,muted:detail&&getComputedStyle(detail).color}}).catch(()=>false);
   if(nativeToken!==token||!node.isConnected)return;
   if(!shown){nativeToken=null;current.style.visibility='';}
  },450);
 };
 document.addEventListener('pointerover',event=>{if(event.pointerType==='touch')return;const node=event.target.closest(selector);if(node&&node!==target)show(node);else if(!node)hide();});
 document.addEventListener('pointerout',event=>{if(target&&!target.contains(event.relatedTarget))hide();});
 document.addEventListener('focusin',event=>{const node=event.target.closest(selector);if(node)show(node);});
 document.addEventListener('focusout',event=>{if(target?.contains(event.target)&&!target.contains(event.relatedTarget))hide();});
 document.defaultView?.addEventListener('blur',hide);
 for(const name of ['pointerdown','keydown','scroll','visibilitychange'])document.addEventListener(name,hide,{capture:true,passive:true});
}
