import {installTerminalPaste,pasteTerminalText} from './terminal-clipboard.js';
import {terminalOutputBatch} from './terminal-output.js';
import { showContextMenu, copyContextText } from '../workspaces/context-menu.js';
import {remoteTerminalView} from './remote-terminal-view.js';
let ui,enginePromise,unsubscribe;
const views=new Map();
export function captureTerminalScroll(id){const view=views.get(id),buffer=view?.term?.buffer?.active;if(!buffer)return null;return {line:buffer.viewportY,follow:buffer.viewportY>=Math.max(0,buffer.length-view.term.rows)};}
export function syncTerminalTitle(id,title){const input=views.get(id)?.host.querySelector('[data-terminal-title]');if(input)input.value=title;}
export function applyTerminalScroll(id,position){const view=views.get(id);if(!view?.host.isConnected||!view.term||!position)return false;view.output?.flush();if(position.follow)view.term.scrollToBottom();else if(Number.isSafeInteger(position.line))view.term.scrollToLine(Math.max(0,position.line));else return false;return true;}
const esc=value=>ui.escape(String(value??''));
const bridge=value=>{if(!window.desktop?.terminal)throw new Error('Interactive terminals are available in the desktop app only.');return window.desktop.terminal(value);};
const act=callback=>async event=>{event?.preventDefault();try{await callback(event);}catch(error){ui.toast(error.message);}};
export function initTerminals(value){
 ui=value;unsubscribe?.();
 unsubscribe=window.desktop?.onTerminal?.(event=>{
  for(const view of views.values()){
   if(view.tab.hostId)continue;
   if(event.type==='output'&&event.ids.includes(view.tab.terminal?.id)){
    view.outputDirty=true;view.readOutput?.();
   }else if(event.id===view.tab.terminal?.id&&(event.type==='exit'||event.type==='access')){
    view.session=event.session;updateStatus(view);
   }
  }
 });
}
async function renderer(){return enginePromise||=(async()=>{const module=await import('/terminal/ghostty.js');const ghostty=await module.Ghostty.load('/terminal/ghostty-vt.wasm');return {...module,ghostty};})().catch(error=>{enginePromise=null;throw error;});}
const remoteRequest=(hostId,action,args)=>ui.peerTerminal(hostId,action,args);
function updateStatus(view){
 const {session,host,tab}=view;
 const share=host.querySelector('[data-terminal-share]');
 if(share){
  const enabled=!view.failure&&session?.status==='running'&&session?.agentShared===true;
  const remoteLabel=view.failure||typeof session?.agentShared!=='boolean'?'Agent sharing status unavailable':enabled?'Terminal shared with agents':'Terminal not shared with agents';
  share.setAttribute('aria-pressed',String(enabled));
  share.setAttribute('aria-label',tab.hostId?remoteLabel:enabled?'Stop sharing terminal with agents':'Share terminal with agents');
  share.title=tab.hostId?remoteLabel+'. Manage agent sharing on the owning computer.':enabled?'Stop agent access to this shell':'Allow agents to read saved output and type commands with this shell’s OS permissions';
  share.disabled=!!tab.hostId||session?.status!=='running';
 }
 host.querySelector('[data-terminal-profile-name]').textContent=session?.name||'Terminal';
 host.querySelector('[data-terminal-save]').disabled=!session;
 host.querySelector('[data-terminal-history]').disabled=!session||!!(tab.hostId&&session.status!=='running');
 const status=host.querySelector('[data-terminal-status]');
 const parts=[tab.hostId?ui.peerLabel(tab.hostId):'',session?.cwd?'Started in '+session.cwd:'',
  view.failure||(!session?'Connecting…':session.status==='running'?'':session.persistence==='tmux'&&!tab.hostId&&session.status!=='ended'?'tmux viewer detached':'Shell ended'+(session.exitCode!=null?' · exit '+session.exitCode:''))].filter(Boolean);
 status.textContent=parts.join(' · ');status.title=status.textContent;
 host.querySelector('[data-terminal-resume]').hidden=!!tab.hostId||!session||session.status==='running';
 // Private setup shells stay on this screen only: no agent sharing, saved transcript, history or restart.
 const privateSession=!!(session?.private||tab.privateSession);
 host.classList?.toggle('terminal-private',privateSession);
 if(privateSession){
  for(const selector of ['[data-terminal-share]','[data-terminal-save]','[data-terminal-history]','[data-terminal-resume]','[data-terminal-end]'])host.querySelector(selector)?.setAttribute('hidden','');
  status.textContent=['Private to this Mac · not shared with agents, chats, transcripts or logs',view.failure?'This private session has ended. Close this tab.':session?.status&&session.status!=='running'?'Finished'+(session.exitCode!=null?' · exit '+session.exitCode:''):''].filter(Boolean).join(' · ');
  status.title=status.textContent;
 }
 host.querySelector('[data-terminal-end]').hidden=!!tab.hostId||session?.persistence!=='tmux'||session?.status==='ended';
}
function saveTranscript(view){
 const projects=ui.transcriptProjects?.()||[];
 if(!projects.length)throw Error('Create a project before saving terminal output.');
 const projectId=ui.terminalProject?.(view.tab), id=view.session.id;
 const title=view.tab.customTitle||view.session.name;
 const options=projects.map(project=>`<option value="${esc(project.id)}" ${project.id===projectId?'selected':''}>${esc(project.workspaceName+' / '+project.name)}</option>`).join('');
 const dialog=ui.showDialog(`<form data-dialog-submit><h2>Save terminal transcript</h2><label>Project<select required><option value="">Choose a project</option>${options}</select></label><p class="note">Saves available output in this project and continues capturing output from this session. The transcript is read-only and can contain sensitive text shown in the terminal.</p><div class="actions"><button type="button" id="close-dialog">Cancel</button><button class="primary" id="dialog-submit">Save transcript</button></div></form>`,async()=>{
  const item=await bridge({action:'transcript-save',id,projectId:dialog.querySelector('select').value,title});
  ui.toast(item.partial?'Transcript saved with the available output.':'Transcript saved in the project’s Transcripts tab.');
 });
}
function showOutputHistory(view){
 const {tab,session}=view;
 const read=before=>tab.hostId?remoteRequest(tab.hostId,'read',{id:session.id,archive:true,before}):bridge({action:'output-history',id:session.id,before});
 const dialog=ui.showDialog('<h2>Terminal output history</h2><p class="note" data-history-status role="status"></p><pre class="terminal-history-page" tabindex="0"></pre><div class="actions"><button type="button" data-history-earlier>Earlier</button><button type="button" data-history-newer>Newer</button><button type="button" data-history-latest>Latest</button><button type="button" id="close-dialog">Close</button></div>');
 const earlier=dialog.querySelector('[data-history-earlier]'),newer=dialog.querySelector('[data-history-newer]'),latest=dialog.querySelector('[data-history-latest]');
 const status=dialog.querySelector('[data-history-status]'),output=dialog.querySelector('pre'),later=[];
 let page,busy=false;
 function controls(){earlier.disabled=busy||!page?.start;newer.disabled=busy||!later.length;latest.disabled=busy;}
 async function load(before,after){
  busy=true;controls();status.textContent='Loading output…';
  try{
   const next=await read(before);
   if(!dialog.open||!output.isConnected)return;
   if(!Number.isSafeInteger(next.start))throw Error('Output history is unavailable on the owning computer.');
   after?.();page=next;output.textContent=next.data;
   const format=new Intl.NumberFormat();
   const range='Bytes '+format.format(next.start+1)+'–'+format.format(next.end)+' of '+format.format(next.size);
   status.textContent=(next.size?range:'No output recorded yet.')+(next.partial?' · Available output only':'');
   output.scrollTop=before===undefined?output.scrollHeight:0;
  }catch(error){if(output.isConnected)status.textContent=error.message;}
  finally{busy=false;controls();}
 }
 earlier.onclick=()=>{const end=page.end;void load(page.start,()=>later.push(end));};
 newer.onclick=()=>void load(later.at(-1),()=>later.pop());
 latest.onclick=()=>void load(undefined,()=>{later.length=0;});
 void load();
}
export function terminalTabFor(session){return {id:'terminal:'+session.id,type:'terminal',label:session.name,terminal:{id:session.id,profileId:session.profileId,rootId:session.rootId,directory:session.directory,persistence:session.persistence||'process',tmuxSessionId:session.tmuxSessionId||'',tmuxSessionTag:session.tmuxSessionTag||''}};}
async function replaceSession(view,data){if(view.restarting)return false;view.restarting=true;try{const old=view.tab,tmux=old.terminal?.persistence==='tmux'&&old.terminal.tmuxSessionId&&old.terminal.tmuxSessionTag;const session=await bridge({action:'create',...old.terminal,resumeShell:true,...(tmux?{persistence:'tmux'}:{persistence:'process',tmuxSessionId:null,tmuxSessionTag:null})});const next={...terminalTabFor(session),...(old.parentId?{parentId:old.parentId}:{}),...(old.customTitle?{customTitle:old.customTitle,label:old.customTitle}:{}),...(old.detachedOutput?{detachedOutput:old.detachedOutput}:{})};disposeTerminalUi(old.id);if(old.teamOnResume)old.teamOnResume(next,old);else{const index=ui.state.tabs.findIndex(t=>t.id===old.id);if(index>=0)ui.state.tabs.splice(index,1);ui.openTab(next);}if(data){await bridge({action:'write',id:session.id,data});ui.onInput?.(next,data);}return true;}catch(error){ui.toast(error.message);view.restarting=false;return false;}}
export function disposeTerminalUi(id){const view=views.get(id)||views.get('terminal:'+id)||[...views.values()].find(item=>item.tab.terminal?.id===id);if(!view)return;view.remoteControl?.stop();if(view.visibility)document.removeEventListener('visibilitychange',view.visibility);view.resize?.disconnect();view.paste?.dispose();view.input?.dispose();view.size?.dispose();view.scroll?.dispose();view.output?.dispose();cancelAnimationFrame(view.frame);view.term?.dispose();views.delete(view.id);}
export function renderTerminal(tab,container=document.querySelector('#main')){
 if(!window.desktop?.terminal){container.textContent='Open Proteus desktop to use this terminal.';return;}
 let view=views.get(tab.id);
 if(view){
  view.tab=tab;
  const attached=view.host.isConnected;
  if(tab.hostId&&!attached&&!view.failure&&!view.loading)view.host.classList.add('terminal-checking');
  container.replaceChildren(view.host);
  const title=view.host.querySelector('[data-terminal-title]');
  if(document.activeElement!==title)title.value=tab.customTitle||'';
  view.remoteControl?.resume();
  view.readOutput?.();
  view.output?.flush();
  cancelAnimationFrame(view.frame);
  view.frame=requestAnimationFrame(()=>focusTerminal(view));
  return;
 }
 view={id:tab.id,tab,loading:true,outputDirty:true,host:document.createElement('section')};
 const host=view.host;host.className='terminal-page'+(tab.hostId?' remote-terminal-page':'');
 host.innerHTML=`<div class="terminal-header"><div class="terminal-location"><strong data-terminal-profile-name>Terminal</strong><span data-terminal-status>Connecting…</span></div>
 <input type="text" maxlength="200" aria-label="Tab name" placeholder="Tab name" data-terminal-title>
 <div class="terminal-actions"><button type="button" data-terminal-history disabled>Output history</button><button type="button" data-terminal-save ${tab.hostId?'hidden':''} disabled>Save transcript</button><button type="button" data-terminal-share class="browser-agent-toggle" aria-label="Share terminal with agents" aria-pressed="false" disabled><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 8V4H9M2 13v4m20-4v4"/><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M9 12v2m6-2v2m-6 3h6"/></svg></button><button type="button" data-terminal-retry hidden>Reconnect view</button><button type="button" data-terminal-resume hidden>Start shell</button><button type="button" data-terminal-end hidden>End tmux session</button><button type="button" data-terminal-profiles>Profiles</button></div></div><div class="terminal-problem note" data-terminal-problem role="status" hidden></div><div class="terminal-canvas" aria-label="Interactive terminal"></div>`;
 const title=host.querySelector('[data-terminal-title]');
 title.value=tab.customTitle||'';
 title.oninput=()=>ui.rename(view.tab,title.value.trim(),view.session?.name);
 title.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();title.blur();focusTerminal(view);}};
 views.set(tab.id,view);container.replaceChildren(host);
 host.querySelector('[data-terminal-retry]').onclick=()=>{disposeTerminalUi(tab.id);renderTerminal(tab,container);};
 if(!tab.hostId)host.querySelector('[data-terminal-share]').onclick=act(async()=>{
  const button=host.querySelector('[data-terminal-share]'),enabled=!view.session.agentShared;
  button.disabled=true;
  try{
   await bridge({action:'agent-access',id:view.tab.terminal.id,enabled,expectedRevision:view.session.agentAccessRevision});
   view.session=(await bridge({action:'snapshot',id:view.tab.terminal.id,tail:true})).session;
   if(view.session.agentShared!==enabled)throw Error('Terminal sharing did not match the requested state.');
  }finally{updateStatus(view);}
 });
 host.querySelector('[data-terminal-save]').onclick=act(()=>saveTranscript(view));
 host.querySelector('[data-terminal-history]').onclick=act(()=>showOutputHistory(view));
 host.querySelector('[data-terminal-profiles]').onclick=()=>tab.hostId?openTerminalDialog(tab.parentId,null,undefined,{hostId:tab.hostId}):openTerminalProfiles();
 host.querySelector('[data-terminal-resume]').onclick=()=>void replaceSession(view,'');
 host.querySelector('[data-terminal-end]').onclick=act(async()=>{
  await bridge({action:'end',id:tab.terminal.id});view.session.status='ended';updateStatus(view);ui.toast('tmux session ended.');
 });
 updateStatus(view);
 void attach(view).catch(async error=>{
  if(views.get(view.id)!==view)return;
  if(!tab.hostId){try{view.session=(await bridge({action:'snapshot',id:tab.terminal.id,tail:true})).session;}catch{}}
  if(views.get(view.id)===view)showTerminalFailure(view,error);
 });
}
function focusTerminal(view){
 if(views.get(view.id)!==view||!view.host.isConnected)return;
 if(!view.tab.hostId)view.fit?.fit();
 if(document.activeElement!==view.host.querySelector('[data-terminal-title]')&&!document.querySelector('dialog[open]'))view.term?.focus();
}
function showTerminalFailure(view,error){
 view.loading=false;view.failure=view.tab.hostId?'Disconnected':'Terminal unavailable';
 view.remoteControl?.stop();view.output?.dispose();
 if(view.tab.hostId){view.term?.dispose();view.term=null;}
 const host=view.host, problem=host.querySelector('[data-terminal-problem]');
 host.classList.remove('terminal-checking');
 host.querySelector('.terminal-canvas').replaceChildren();
 problem.textContent=error.message;problem.hidden=false;
 host.querySelector('[data-terminal-retry]').hidden=false;
 updateStatus(view);
}
async function attach(view){
 const {tab}=view,remote=!!tab.hostId;
 const request=(action,args)=>remoteRequest(tab.hostId,action,{id:tab.terminal.id,...args});
 const module=await renderer();if(views.get(view.id)!==view)return;
 const snapshot=await (remote?request('open',{}):bridge({action:'snapshot',id:tab.terminal.id,tail:true}));
 if(views.get(view.id)!==view)return;
 if(!remote&&!snapshot.live&&snapshot.session.persistence==='tmux'&&snapshot.session.status!=='ended'){
  view.tab.detachedOutput=snapshot.detachedOutput?.data||'';
  if(await replaceSession(view,''))return;
 }
 view.session=snapshot.session;
 if(!remote&&!snapshot.live&&snapshot.session.status==='running')view.session={...view.session,status:'exited'};
 const term=new module.Terminal({ghostty:module.ghostty,...view.session.appearance,cols:view.session.cols,rows:view.session.rows,cursorBlink:true});
 const canvas=view.host.querySelector('.terminal-canvas');
 view.term=term;
 if(!remote){view.fit=new module.FitAddon();term.loadAddon(view.fit);}
 term.open(canvas);
 view.paste=installTerminalPaste(canvas,term);
 const write=data=>{
  view.applyingOutput=true;
  try{term.write(data);}finally{view.applyingOutput=false;}
 };
 view.output=terminalOutputBatch({write,visible:()=>view.host.isConnected&&!document.hidden});
 view.scroll=term.onScroll?.(()=>{if(view.host.isConnected)view.host.dispatchEvent(new CustomEvent('proteus:terminal-scroll',{bubbles:true,detail:{tabId:view.id,position:captureTerminalScroll(view.id)}}));});
 canvas.oncontextmenu=event=>{
  const selected=term.getSelection?.()||'';
  const items=[{id:'copy-selection',label:'Copy selection',enabled:!!selected},{id:'paste',label:'Paste',enabled:view.session?.status==='running'&&!view.failure},{id:'select-all',label:'Select All in terminal output'},{id:'clear',label:'Clear visible output'}];
  void showContextMenu(event,items,ui.toast).then(async choice=>{
   if(choice==='copy-selection')await copyContextText(selected);
   else if(choice==='paste')pasteTerminalText(term,await navigator.clipboard.readText());
   else if(choice==='select-all')term.selectAll?.();
   else if(choice==='clear')term.clear?.();
  }).catch(error=>ui.toast(error.message));
 };
 const current=snapshot;
 if(current.data)write(current.data);
 view.loading=false;
 if(remote){
  view.remoteControl=remoteTerminalView({request,shown:()=>view.host.isConnected&&!document.hidden,
   update:next=>{
    if(next.reset){view.output.flush();write('\x1bc');}
    if(next.session.cols!==view.session.cols||next.session.rows!==view.session.rows)term.resize(next.session.cols,next.session.rows);
    view.session=next.session;view.output.push(next.data);view.host.classList.remove('terminal-checking');updateStatus(view);
   },
   failed:error=>showTerminalFailure(view,error),
  });
  if(view.session.status==='running')view.remoteControl.start(current.cursor);
  view.visibility=()=>view.remoteControl.resume();
  document.addEventListener('visibilitychange',view.visibility);
  view.input=term.onData(data=>{if(view.session.status==='running'&&!view.applyingOutput&&!view.failure)view.remoteControl.type(data);});
 }else{
  let cursor=current.cursor,reading=false;
  view.readOutput=async()=>{
   if(!view.outputDirty||reading||!view.host.isConnected||document.hidden||cursor===undefined)return;
   view.outputDirty=false;reading=true;
   try{
    const next=await bridge({action:'output-frame',id:tab.terminal.id,cursor});
    if(views.get(view.id)!==view)return;
    cursor=next.cursor;
    if(next.reset){view.output.flush();write('\x1bc');}
    view.output.push(next.data);view.outputDirty||=next.more;
   }catch(error){if(view.session?.status==='running'&&views.get(view.id)===view)ui.toast(error.message);}
   finally{reading=false;if(view.outputDirty&&view.host.isConnected&&!document.hidden&&views.get(view.id)===view)setTimeout(view.readOutput,0);}
  };
  view.visibility=()=>void view.readOutput();
  document.addEventListener('visibilitychange',view.visibility);
  void view.readOutput();
  view.input=term.onData(data=>{
   if(view.session.status==='running')void bridge({action:'write',id:view.session.id,data}).then(()=>{if(data)ui.onInput?.(view.tab,data);}).catch(error=>ui.toast(error.message));
   else void replaceSession(view,data);
  });
  view.size=term.onResize(({cols,rows})=>{if(view.session.status==='running')void bridge({action:'resize',id:view.session.id,cols:Math.max(2,Math.min(500,cols)),rows:Math.max(1,Math.min(300,rows))}).catch(error=>ui.toast(error.message));});
  view.resize=new ResizeObserver(()=>{if(view.host.isConnected)view.fit.fit();});view.resize.observe(canvas);
  const detachedOutput=snapshot.detachedOutput?.data||view.tab.detachedOutput;
  if(detachedOutput){
   const details=document.createElement('details');details.className='terminal-detached-output';details.innerHTML='<summary>Output while this tmux viewer was detached</summary><pre></pre>';
   details.querySelector('pre').textContent=detachedOutput;view.host.append(details);
  }
  if(snapshot.detachedOutputError){const note=document.createElement('p');note.className='note';note.textContent=snapshot.detachedOutputError;view.host.append(note);}
 }
 view.frame=requestAnimationFrame(()=>focusTerminal(view));
 updateStatus(view);
}
export async function openTerminalDialog(parentId=null,onCreated=null,guard=()=>{},{hostId}={}){
 try{
  const parent=ui.state.tabs.find(tab=>tab.id===parentId),fixed=hostId||parent?.hostId||'';
  const peers=fixed||parent?[]:await ui.listPeers();
  const computers=[{hostId:'',label:'This computer'},...peers];
  const selectComputer=!fixed&&computers.length>1
   ?`<label>Computer<select id="terminal-computer">${computers.map(peer=>`<option value="${esc(peer.hostId)}">${esc(peer.label)}</option>`).join('')}</select></label>`
   :fixed?`<p class="note">${esc(ui.peerLabel(fixed))}</p>`:'';
  let current,loading=0;
  const dialog=ui.showDialog(`<form data-dialog-submit><h2>Open terminal</h2>${selectComputer}<div id="terminal-options"></div><p class="note" id="terminal-choice-status" role="status"></p><div class="actions"><button type="button" id="terminal-manage-profiles" hidden>Manage profiles</button><button type="button" id="close-dialog">Cancel</button><button class="primary" id="dialog-submit" disabled>Open terminal</button></div></form>`,async()=>{
   const {owner,managed}=current,choice=dialog.querySelector('#terminal-session').value;
   const attachId=choice.startsWith('live:')?choice.slice(5):'';
   const rootId=dialog.querySelector('#terminal-root').value,directory=dialog.querySelector('#terminal-directory').value;
   if(!attachId&&!rootId&&directory)throw Error('Select a starting folder before entering its subfolder.');
   guard();
   const existing=managed.find(item=>item.id===choice);
   if(existing?.attached)throw Error('This tmux session already has an attached viewer.');
   let session;
   if(owner)session=attachId?current.sessions.find(item=>item.id===attachId):await remoteRequest(owner,'create',{profileId:dialog.querySelector('#terminal-profile').value,rootId,directory});
   else session=await bridge({action:'create',profileId:dialog.querySelector('#terminal-profile').value,rootId,directory,persistence:choice==='process'?'process':'tmux',...(existing?{tmuxSessionId:existing.id,tmuxSessionTag:existing.tag,resumeShell:true}:{})});
   const tab={...terminalTabFor(session),...(parentId?{parentId}:{}),...(owner?{
    id:(parentId?parentId+':':'')+'terminal:peer:'+owner+':'+session.id,hostId:owner,clientTerminalView:true,
   }:{})};
   if(onCreated)await onCreated(tab);else ui.openTab(tab);
  });
  const field=selector=>dialog.querySelector(selector);
  const computer=field('#terminal-computer'),status=field('#terminal-choice-status'),submit=field('#dialog-submit'),options=field('#terminal-options'),manage=field('#terminal-manage-profiles');
  async function load(){
   const version=++loading,owner=fixed||computer?.value||'';
   current=null;submit.disabled=true;manage.hidden=true;status.textContent='Loading terminal profiles…';options.replaceChildren();
   try{
    const state=await (owner?remoteRequest(owner,'options',{}):bridge({action:'state'}));
    if(!dialog.open||version!==loading)return;
    const roots=state.roots.filter(root=>root.available!==false&&(parent?.type!=='workspace'||root.workspaceId===parent.workspaceId));
    const managed=state.tmux?.managedSessions||[],sessions=owner?state.sessions:[];
    if(!roots.length&&!sessions.length)throw Error('Add an available folder on the owning computer first.');
    current={owner,managed,sessions};
    options.innerHTML=`<label>Session<select id="terminal-session"><option value="process" ${roots.length?'':'disabled'}>New shell</option>${state.tmux?.available?'<option value="tmux">New persistent tmux session</option>':''}${managed.map(item=>`<option value="${esc(item.id)}">${esc(item.name)} · ${item.attached?'attached':'detached'}</option>`).join('')}${sessions.map(item=>`<option value="live:${esc(item.id)}">${esc(item.title||item.name)} · ${esc(item.cwd)} · ${esc(new Date(item.createdAt).toLocaleTimeString())}</option>`).join('')}</select></label><div id="terminal-launch-options"><label>Profile<select id="terminal-profile">${state.profiles.profiles.map(profile=>`<option value="${esc(profile.id)}">${esc(profile.name)}</option>`).join('')}</select></label><label>Starting folder<select id="terminal-root"><option value="">Profile folder or first configured root</option>${roots.map(root=>`<option value="${esc(root.id)}">${esc(root.workspaceName)} · ${esc(root.path)}</option>`).join('')}</select></label><label>Subfolder (optional)<input id="terminal-directory" placeholder="Relative path within selected folder"></label></div><p id="terminal-command" class="note"></p>`;
    const root=field('#terminal-root'),session=field('#terminal-session');
    if(parent?.type==='workspace'&&roots.length){root.options[0].remove();root.value=(roots.find(item=>item.primary)||roots[0]).id;}
    if(!roots.length)session.value='live:'+sessions[0].id;
    const describe=()=>{
     const profile=state.profiles.profiles.find(item=>item.id===field('#terminal-profile').value),existing=managed.find(item=>item.id===session.value),attach=session.value.startsWith('live:');
     field('#terminal-launch-options').hidden=attach;
     field('#terminal-command').textContent=attach?'Opens a view of the running shell.':existing?'Attaches to the selected session.':profile?.command?'Startup command: '+profile.command:'Starts the selected profile on the owning computer.';
    };
    session.onchange=field('#terminal-profile').onchange=describe;
    describe();manage.hidden=!!owner;status.textContent='';submit.disabled=false;
   }catch(error){if(dialog.open&&version===loading)status.textContent=error.message;}
  }
  if(computer)computer.onchange=load;
  manage.onclick=()=>{dialog.close();void openTerminalProfiles();};
  await load();
 }catch(error){ui.toast(error.message);}
}
export async function openTerminalProfiles(){try{let value=(await bridge({action:'state'})).profiles,profiles=structuredClone(value.profiles),selected=0;const draw=()=>{const p=profiles[selected];ui.showDialog(`<h2>Terminal profiles</h2><p class="note">Ghostty VT supports font, colors, shell, starting folder and startup command here. Native Ghostty settings remain unchanged.</p><label>Profile<select id="terminal-edit-profile">${profiles.map((p,i)=>`<option value="${i}" ${i===selected?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><div class="row"><label>Name<input data-profile-field="name" value="${esc(p.name)}"></label><label>Shell executable<input data-profile-field="shell" value="${esc(p.shell)}"></label></div><label>Starting folder (must be within configured roots)<input data-profile-field="workingDirectory" value="${esc(p.workingDirectory)}"></label><label>Startup command (optional)<textarea data-profile-field="command" rows="2">${esc(p.command)}</textarea></label><div class="row"><label>Font family<input data-profile-field="fontFamily" value="${esc(p.fontFamily)}"></label><label>Font size<input type="number" min="8" max="40" data-profile-field="fontSize" value="${p.fontSize}"></label></div><div class="row"><label>Background<input type="color" data-theme-field="background" value="${esc(p.theme.background||'#111716')}"></label><label>Foreground<input type="color" data-theme-field="foreground" value="${esc(p.theme.foreground||'#edf2ec')}"></label></div><p class="note" id="terminal-import-status"></p><div class="actions"><button id="terminal-add-profile">Add profile</button><button id="terminal-import-ghostty">Import Ghostty settings</button><button id="terminal-delete-profile" ${profiles.length===1?'disabled':''}>Delete profile</button><button id="close-dialog">Cancel</button><button class="primary" id="dialog-submit">Save profiles</button></div>`,async()=>{capture();await bridge({action:'save-profiles',profiles,expectedRevision:value.revision});ui.toast('Terminal profiles saved. New terminals use these settings.');});const capture=()=>{for(const input of document.querySelectorAll('[data-profile-field]'))p[input.dataset.profileField]=input.type==='number'?Number(input.value):input.value;for(const input of document.querySelectorAll('[data-theme-field]'))p.theme[input.dataset.themeField]=input.value;};document.querySelector('#terminal-edit-profile').onchange=event=>{capture();selected=Number(event.target.value);draw();};document.querySelector('#terminal-add-profile').onclick=()=>{capture();profiles.push({...structuredClone(profiles[0]),id:'profile-'+crypto.randomUUID(),name:'New profile',command:''});selected=profiles.length-1;draw();};document.querySelector('#terminal-delete-profile').onclick=()=>{profiles.splice(selected,1);selected=0;draw();};document.querySelector('#terminal-import-ghostty').onclick=act(async()=>{capture();const imported=await bridge({action:'import-ghostty'});const index=profiles.findIndex(p=>p.id==='ghostty');if(index>=0){profiles[index]=imported.profile;selected=index;}else{profiles.push(imported.profile);selected=profiles.length-1;}draw();document.querySelector('#terminal-import-status').textContent=imported.unsupported.length?'Not mapped to the embedded renderer: '+imported.unsupported.join(', '):'Supported Ghostty settings imported. Save to keep this profile.';});};draw();}catch(error){ui.toast(error.message);}}
