// Only composer text crosses this boundary. Tab descriptors carry an empty setup
// marker; attachment bytes, provider/source choices and approvals never enter it.
const bindings=new WeakMap();
const sending=new Set();
export async function holdSharedDraftSend(input){
 return bindings.get(input)?.holdSend() || {release(){}};
}
export function bindSharedDraftText({input,identity,request,storage,changed=()=>{},notify=()=>{}}){
 if(!input)return {stop(){},sync:async()=>{}};
 // Keyed web renders keep the input alive. Replace its old observer/timer before rebinding.
 bindings.get(input)?.stop();
 const windowId=window.desktop?.windowId,legacyKey='shared-text:'+JSON.stringify(identity);
 const key=windowId?legacyKey+':'+windowId:legacyKey;storage??=localStorage;
 const status=document.createElement('div');status.className='note shared-draft-status';status.setAttribute('role','status');
 // Draft state belongs with the chat heading; the composer is for message entry.
 const setupHeading=input.closest('.new-chat-tab-panel')?.querySelector(':scope > h2');
 const chatHeading=input.closest('#main,.remote-chat-view')?.querySelector('[data-chat-draft-status]')||input.closest('#main')?.querySelector(':scope > .heading > div')||input.closest('.remote-chat-view')?.querySelector('.remote-chat-heading-copy');
 if(setupHeading)setupHeading.after(status);
 else if(chatHeading){chatHeading.querySelectorAll('.shared-draft-status').forEach(node=>node.remove());chatHeading.append(status);}
 else input.after(status);
 let state;
 try{
  state=JSON.parse(storage.getItem(key)||'null');
  if(!state&&windowId&&storage===localStorage){
   // The old cache was shared by all windows. Carry forward saved copies
   // without trusting its base revision or replaying another window's save.
   const legacy=JSON.parse(storage.getItem(legacyKey)||'null');
   if(legacy){
    const copies=[...(legacy.copies||[])];
    for(const draft of [legacy.pending,legacy.conflict])if(draft?.text&&!copies.some(copy=>copy.text===draft.text))copies.push({text:draft.text,at:new Date().toISOString()});
    state={base:null,copies:copies.slice(-8)};
   }
  }
 }catch{}
 state??={base:null,copies:[]};
 let syncing,closed=false,initialized=false,editedHere=false,applyingRemote=false,lastInput=0,timer;
 const save=()=>storage.setItem(key,JSON.stringify(state));
 const set=text=>{
  if(input.value===text)return;
  applyingRemote=true;
  try{input.value=text;changed(text);input.dispatchEvent(new Event('input',{bubbles:true}));}
  finally{applyingRemote=false;}
 };
 const retain=text=>{if(text&&!state.copies.some(item=>item.text===text)){state.copies=[...(state.copies||[]),{text,at:new Date().toISOString()}].slice(-8);save();}};
 const paint=(message='Draft text syncs across devices')=>{
  status.replaceChildren(document.createTextNode(message));
  if(state.conflict){
   const other=document.createElement('button');other.textContent='Use other draft';other.type='button';other.onclick=()=>{retain(input.value);set(state.conflict.text);state.base=state.conflict;delete state.conflict;delete state.pending;save();paint();};
   const mine=document.createElement('button');mine.textContent='Keep this draft';mine.type='button';mine.onclick=()=>{retain(state.conflict.text);state.base=state.conflict;delete state.conflict;delete state.pending;save();void tick();};status.append(' ',other,' ',mine);
  }
  if(state.copies?.length){const copies=document.createElement('details'),title=document.createElement('summary');title.textContent='Saved draft copies ('+state.copies.length+')';copies.append(title);for(const copy of state.copies){const text=document.createElement('pre');text.textContent=copy.text;copies.append(text);}status.append(copies);}
 };
 const conflict=remote=>{state.conflict=remote;save();paint('Draft changed on another device. Both versions are retained.');};
 const surface=input.closest('form,.new-chat-tab-panel')||input.closest('.composer');
 const guardSend=event=>{if(!state.conflict)return;if(event.type==='submit'||event.target.closest('[type="submit"],[data-chat-setup-submit],#continue,#steer,#peer-send,#peer-steer,[data-search-provider]')){event.preventDefault();event.stopImmediatePropagation();paint('Choose which draft to use before sending. Both versions are retained.');}};
 surface?.addEventListener('submit',guardSend,true);surface?.addEventListener('click',guardSend,true);
 function tick(){
  if(syncing||sending.has(key)||closed||Date.now()-lastInput<750)return syncing;
  syncing=syncDraft().finally(()=>{syncing=null;});
  return syncing;
 }
 async function syncDraft(){
  if(!input.isConnected){stop();return;}
  if(input.offsetParent===null&&state.base&&input.value===state.base.text&&!state.pending)return;
  try{
   let local=input.value,remote=await request('get',identity);if(closed||!input.isConnected||input.value!==local)return;
   if(state.pending){const pending=state.pending;remote=await request('save',{...identity,...pending});if(closed||!input.isConnected)return;if(remote.conflict){delete state.pending;conflict(remote);return;}state.base={...remote,text:pending.text,revision:remote.appliedRevision};delete state.pending;save();local=input.value;}
   // A restored base is a revision against which to compare edits. An empty newly
   // mounted input is not an edit against it until the user has changed the input.
   if(!initialized&&!editedHere&&!local&&!state.conflict){state.base=remote;set(remote.text);local=remote.text;save();}
   initialized=true;
   if(state.conflict){if(local===remote.text){state.base=remote;delete state.conflict;save();paint();}else conflict(remote);return;}
   if(!state.base){state.base=remote;if(local&&remote.text&&local!==remote.text){conflict(remote);return;}if(!local){set(remote.text);local=remote.text;}save();}
   if(local===state.base.text||local===remote.text){set(remote.text);state.base=remote;save();paint();return;}
   // Sending clears only the exact accepted text on the owner. A newer local
   // edit can safely continue from that clear without being mistaken for conflict.
   if(remote.text===''&&remote.clearedRevision===state.base.revision)state.base=remote;
   if(remote.text!==state.base.text){conflict(remote);return;}
   state.pending={text:local,expectedRevision:remote.revision,operationId:crypto.randomUUID()};save();
   const result=await request('save',{...identity,...state.pending});if(closed||!input.isConnected)return;
   if(result.conflict){delete state.pending;conflict(result);return;}
   state.base={...result,text:local,revision:result.appliedRevision};delete state.pending;save();paint('Draft text synced');
  }catch(error){paint('Draft kept on this device · '+(error.message||'Waiting for the owning computer'));}
 }
 const edited=()=>{lastInput=Date.now();if(!applyingRemote)editedHere=true;};input.addEventListener('input',edited);
 function stop(){if(closed)return;closed=true;if(bindings.get(input)?.stop===stop)bindings.delete(input);clearInterval(timer);input.removeEventListener('input',edited);surface?.removeEventListener('submit',guardSend,true);surface?.removeEventListener('click',guardSend,true);status.remove();}
 const binding={stop,sync:tick,async holdSend(){
  if(sending.has(key))throw Error('This message is already being sent.');
  // Keep the saved base fixed between an in-flight draft save and send acknowledgement,
  // including when the chat replaces the textarea while rendering a new turn.
  sending.add(key);
  try{
   await syncing;
   return {revision:initialized&&!state.conflict&&!state.pending?state.base?.revision:undefined,release:()=>sending.delete(key)};
  }catch(error){sending.delete(key);throw error;}
 }};
 bindings.set(input,binding);timer=setInterval(()=>void tick(),1500);paint();void tick();return binding;
}
