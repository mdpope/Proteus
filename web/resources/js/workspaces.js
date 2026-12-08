import {availableProjectName} from '../../../public/shared/navigation/project-names.js';
import {successorAfterClose} from '../../../public/shared/navigation/tab-interactions.js';
import {fileBrowserLocation,mountFileBrowser,mountFileDocument} from '../../../public/features/workspaces/file-browser.js';
import '../../../public/features/workspaces/file-browser.css';
import {updateWebState} from './remote-state.js';
import {acceptWebTabs as acceptTabs} from "./workspace-tab-state.js";
import {moveMenuMarkup} from '../../../public/shared/navigation/move-menu.js';
import {browserLabel} from '../../../public/features/browser/browser-label.js';
import {createWorkspaceTree} from './workspace-tree.js';
import {navIcon,resourceIcon} from './navigation-icons.js';
import {resolvePreviewProject} from '../../../public/features/workspaces/preview-project-placement.js';
import {mountWorkspaceTabs,reorderWorkspaceTabSiblings} from '../../../public/features/workspaces/workspace-tabs.js';
import {workspaceDeleteDialog} from '../../../public/features/workspaces/workspace-delete-dialog.js';
import {chatLink} from '../../../public/features/chats/chat-links.js';
import {openContextMenu} from './context-menu.js';
import {launchLookupSearch} from './lookup-browser.js';
import {renderWorkspaceList,mountWorkspaceConfiguration,mountWorkspaceApprovals,workspaceIcon} from '../../../public/features/workspaces/workspace-ui.js';
import {browserTarget} from '../../../public/features/browser/browser-home.js';
import {createScratchpadView} from '../../../public/features/scratchpad/scratchpad.js';
import {mount as mountScratchMarkdown} from '../../../src/shared/markdown-renderer.js';
import {mutateBrowserNavigation} from '../../../public/features/browser/browser-tab-action.js';
// Render keys retain metadata revisions, not entire browser history arrays.
const tabStamp=value=>[value?.revision,...(value?.tabs||[]).map(tab=>[tab.id,tab.type,tab.title,tab.customTitle,tab.hidden,tab.url,tab.history?.revision,tab.history?.index,tab.documentId,tab.lastTouchedAt])];
// Workspace ownership is always the authenticated computer, never the viewing browser.
export function createWebWorkspaces(ui){
 const scratchpads=new Map();let activeScratchpad=null;
 const leaveScratchpad=()=>{const view=activeScratchpad;activeScratchpad=null;view?.persist();void view?.leave();};
 window.addEventListener('pagehide',leaveScratchpad);
 const key='proteus.workspace-view.v1.'+ui.account;let saved={recent:[],views:{},expanded:[]},active=null,lastRender=null,projectBusy=false,enterGeneration=0,disposeFiles=null;
 try{const value=JSON.parse(localStorage.getItem(key));if(value&&Array.isArray(value.recent)&&value.views&&typeof value.views==='object')saved=value;}catch{}
 const persist=()=>{try{localStorage.setItem(key,JSON.stringify({...saved,expanded:[...expanded],views:Object.fromEntries(Object.entries(saved.views).map(([id,v])=>[id,{tabs:v.tabs,page:v.page,selected:v.selected,title:v.title,hostId:v.hostId,workspaceId:v.workspaceId,projectId:v.projectId,fileTabs:v.fileTabs||[]}]))}));}catch{}};
 const identity=(host,id,projectId)=>host+':'+id+(projectId?':project:'+projectId:'');
 const expanded=new Set(saved.expanded||[]),visibleCounts=new Map();
 const viewIdentity=()=>identity(active.hostId,active.id,active.projectId);
 const ownerScope=()=>({scope:active.projectId?'project':'workspace',id:active.projectId||active.id});
 const projectCatalog=()=>current()?.state?.workspaceProjects;
 const projects=()=>projectCatalog()?.projects?.filter(p=>p.workspaceId===active?.id)||[];
 const project=()=>projects().find(p=>p.id===active?.projectId);
 const projectEnabled=()=>current()?.state?.capabilities?.includes('projects.v1');
 const membership=row=>projectCatalog()?.memberships?.[row.id]||row;
 const projectRows=()=>ui.rows().map(row=>row.hostId===active?.hostId?{...row,...membership(row)}:row);
 const e=ui.escape;
 const record=()=>active?saved.views[viewIdentity()]:null;
 const current=()=>active?ui.sessions.get(active.hostId):null;
 const viewTabs=(view=record())=>[...(view?.tabs?.tabs||[]),...(view?.fileTabs||[])];
 const visibleChildren=view=>viewTabs(view).filter(tab=>!tab.hidden&&!tab.navigationClosed);
 function nearbyTab(id){const tabs=viewTabs().filter(row=>row.id===id||!row.hidden&&!row.navigationClosed),index=tabs.findIndex(row=>row.id===id);return index<0?null:(tabs[index-1]||tabs[index+1])?.id||null;}
 async function retainSourceAfterChatMove(source,chatId,neighbor){
  if(!source||active?.hostId!==source.hostId||active?.id!==source.id||active?.projectId!==source.projectId)return false;
  if(record().selected&&record().selected!=='chat:'+chatId)return true;
  await sync();
  const target=viewTabs().find(row=>row.id===neighbor);
  if(target?.type==='chat'){await openChat(target.chatId,target.title);return true;}
  record().selected=target?.id||null;persist();ui.setView('workspaces');ui.render();return true;
 }
 function suspendFiles(){disposeFiles?.();disposeFiles=null;lastRender=null;leaveScratchpad();}
 document.addEventListener('proteus:section',event=>{if(event.detail?.key!=='workspaces')suspendFiles();});
 const catalog=()=>record()?.catalog||current()?.state?.context;
 const workspace=()=>catalog()?.workspaces?.find(w=>w.id===active?.id);
 const request=(method,args)=>ui.request(current(),method,args);
 const emit=()=>{if(active){active.title=workspace()?.name||active.title;record().title=active.title;}document.dispatchEvent(new CustomEvent('proteus:workspace-open',{detail:active?{hostId:active.hostId,id:active.id,title:workspace()?.name||active.title}:null}));renderRecents();};
 async function sync(){
  if(!active)return;const target={...active},view=record(),owner=ui.sessions.get(target.hostId),scope=ownerScope();
  const [context,tabs,catalog]=await Promise.all([ui.request(owner,'context.get',{workspaceId:target.id}),ui.request(owner,'tabs.get',scope),projectEnabled()?ui.request(owner,'projects.get',{}):null]);
  if(!view)return;view.catalog=context;acceptTabs(view,tabs);
  if(owner?.state){updateWebState(owner,{context:{...owner.state.context,workspaces:context.workspaces},...(catalog?{workspaceProjects:catalog}:{})});}
  // Sidebar groups fetch their own visible project on expansion. Opening a
  // workspace must not retrieve every project's tab history over the relay.
  view.projectTabs ||= {};
  persist();
 }
 async function enter(row,page){
  const intent=++enterGeneration;ui.preserve();const hostId=row.hostId;let id=row.id;if(!ui.hosts.has(hostId))throw new Error('This workspace’s computer is no longer paired.');
  await ui.connect(hostId);if(intent!==enterGeneration)return;if(ui.sessions.get(hostId)?.client?.status!=='online')throw new Error('Connect the owning computer to open this workspace.');
  if(row.projectId){const catalog=await ui.request(ui.sessions.get(hostId),'projects.get',{}),resolved=resolvePreviewProject(catalog,row.projectId,id);if(intent!==enterGeneration)return;if(!resolved)throw Error('This project is unavailable.');id=resolved.workspaceId;row={...row,id,projectId:resolved.id};updateWebState(ui.sessions.get(hostId),{workspaceProjects:catalog});}
  active={hostId,id,projectId:row.projectId||null,title:row.name||row.title||'Workspace'};const name=viewIdentity();saved.views[name]??={tabs:{revision:0,tabs:[]},page:'chats'};Object.assign(record(),{hostId,workspaceId:id,projectId:row.projectId||null});record().page=page||(projectEnabled()&&!row.projectId?'projects':'chats');record().selected=null;record().title=active.title;
  const workspaceKey=identity(hostId,id);saved.recent=[workspaceKey,...saved.recent.filter(x=>x!==workspaceKey)].slice(0,50);await sync();if(intent!==enterGeneration||active?.hostId!==hostId||active?.id!==id||active?.projectId!==(row.projectId||null))return;ui.setView('workspaces');emit();persist();ui.render();
 }
 function leave(){enterGeneration++;disposeFiles?.();disposeFiles=null;active=null;lastRender=null;visibleCounts.clear();emit();}
 async function changed(hostId,change){tree.invalidate(hostId,change);const target=active,view=record();if(!target||target.hostId!==hostId)return;
  if(change.event==='state'&&change.data?.workspaceProjects){const next=change.data.workspaceProjects;const moved=target.projectId&&resolvePreviewProject(next,target.projectId,target.id);if(moved&&moved.workspaceId!==target.id){ui.preserve();const previous=viewIdentity();active={...target,id:moved.workspaceId,projectId:moved.id};saved.views[viewIdentity()]={...view,workspaceId:moved.workspaceId,projectId:moved.id};delete saved.views[previous];updateWebState(current(),{workspaceProjects:next});await sync();persist();emit();ui.render();return;}if(target.projectId&&!next.projects.some(p=>p.id===target.projectId)){const redirect=next.projectRedirects?.[target.projectId];if(redirect?.workspaceId===target.id){await enter({...target,projectId:redirect.projectId},view.page);return;}}if(next.revision!==projectCatalog()?.revision){updateWebState(current(),{workspaceProjects:next});await sync();if(active===target)ui.render();}}
  if(change.event==='tabs'&&change.data?.scope===ownerScope().scope&&change.data.id===ownerScope().id&&change.data.revision>=(view.tabs?.revision||0)){
   const tabs=await ui.request(ui.sessions.get(hostId),'tabs.get',ownerScope());
   const id=view.selected, previous=id&&visibleChildren(view).map(tab=>tab.id);
   if(acceptTabs(view,tabs)){
    persist();
    if(active===target){
     if(previous?.includes(id)&&!viewTabs(view).some(tab=>tab.id===id))await focusAfterClose(view,id,previous);
     else ui.render();
    }
   }
  }
  if(change.event==='state'&&change.data?.context?.revision&&change.data.context.revision!==view.catalog?.revision){const context=await ui.request(ui.sessions.get(hostId),'context.get',{workspaceId:target.id});view.catalog=context;if(active===target){emit();ui.render();}}
 }
 async function mutateTabs(operations){const owner=active,view=record();if(!owner||!view)throw new Error('Open a workspace first.');const tabs=await request('tabs.mutate',{...ownerScope(),expectedRevision:view.tabs?.revision||0,operations});acceptTabs(view,tabs);persist();return view.tabs;}
 function lookupOrigin(target){
  const owner=active,snapshot=record();if(!owner||!snapshot)return null;
  const source=target.closest('[data-workspace-child]')?.dataset.workspaceChild||snapshot.selected;
  const valid=()=>active===owner&&(!source||visibleChildren(snapshot).some(tab=>tab.id===source));
  return {valid,search:async url=>{
   ui.preserve();
   const id=crypto.randomUUID(),tabs=snapshot.tabs?.tabs||[],ids=tabs.map(tab=>tab.id);
   const sourceTab=tabs.find(tab=>tab.id===source);
   ids.splice(source?ids.indexOf(source)+1:0,0,id);
   launchLookupSearch(url);
   await mutateTabs([{action:'open',tab:{id,type:'browser',url,title:'Google Search',profileId:sourceTab?.profileId}},{action:'reorder',ids}]);
   if(valid()){snapshot.selected=id;persist();ui.setView('workspaces');ui.render();}
  }};
 }
 async function navigateBrowser(tab,url,entry){const owner=active,view=record(),session=ui.sessions.get(owner.hostId);const tabs=await mutateBrowserNavigation((method,args)=>ui.request(session,method,args),{...ownerScope(),tab,revision:view.tabs?.revision||0,url,entry});acceptTabs(view,tabs);persist();if(active===owner)ui.render();}
 async function openChat(id,title){const row=projectRows().find(r=>r.id===id&&r.hostId===active?.hostId);if(projectEnabled()&&row?.projectId&&active.projectId!==row.projectId)await enter({...active,projectId:row.projectId},'chats');const owner=active,view=record();const existing=record()?.tabs?.tabs?.find(t=>t.type==='chat'&&t.chatId===id);if(!existing)await mutateTabs([{action:'open',tab:{id:'chat:'+id,type:'chat',chatId:id,title:title||'Chat'}}]);if(active!==owner)return;view.selected=existing?.id||'chat:'+id;persist();await ui.openChat(id,active.hostId,'conversation',{...active});emit();}
 async function sendChat(row){await enter({hostId:row.hostId,id:row.workspaceId,projectId:row.projectId,name:row.workspaceName});await openChat(row.id,row.title);}
 function selectWorkspace(page='chats'){ui.preserve();record().selected=null;record().page=page;record().selected=null;record().title=active.title;persist();ui.setView('workspaces');emit();ui.render();}
 const attempt=fn=>(...args)=>Promise.resolve().then(()=>fn(...args)).catch(error=>ui.notify(error.message));
 const tree=createWorkspaceTree({account:ui.account,notify:ui.notify,primaryHost:ui.defaultHost,
  workspaces:()=>[...ui.sessions].flatMap(([hostId,s])=>(s.state?.context?.workspaces||[]).map(w=>({...w,hostId,hostName:ui.hosts.get(hostId)?.label||'Computer'}))),
  status:hostId=>({online:ui.sessions.get(hostId)?.client?.status==='online',supported:ui.sessions.get(hostId)?.state?.capabilities?.includes('projects.v1')}),
  projects:hostId=>ui.sessions.get(hostId)?.state?.workspaceProjects?.projects||[],
  chats:(hostId,projectId)=>{const catalog=ui.sessions.get(hostId)?.state?.workspaceProjects;return ui.rows().filter(r=>r.hostId===hostId&&(catalog?.memberships?.[r.id]?.projectId||r.projectId)===projectId);},
  active:()=>active?{...active,tab:record()?.selected}:null,
  tabs:(hostId,workspaceId,projectId)=>saved.views[identity(hostId,workspaceId,projectId)]?.tabs||saved.views[identity(hostId,workspaceId)]?.projectTabs?.[projectId],
  request:(hostId,method,args)=>ui.request(ui.sessions.get(hostId),method,args),
  open:async(row,item)=>{await enter(row,item&&item.type!=='chat'?'tabs':undefined);if(item){if(item.type==='chat')await openChat(item.chatId||item.id,item.title);else await manageTab('open',item);}},
 });
 function renderRecents(){tree.render();}
 function nav(){if(!active)return '';const selected=record().selected,tabs=visibleChildren(record()).map(tab=>tab.type==='chat'?{...tab,title:ui.rows().find(row=>row.id===tab.chatId&&row.hostId===active.hostId)?.title||tab.title}:tab);return `<nav class="remote-inner-tabs workspace-inner-tabs" aria-label="Workspace tabs">${projectEnabled()?'':`<button data-workspace-home class="${!selected?'selected':''}">${workspaceIcon}<span>${e(workspace()?.name||'Workspace')}</span></button>`}<div class="workspace-fixed-tabs">${(projectEnabled()?(active.projectId?['chats','tabs','scratches','reminders']:['projects','chats','tabs','scratches','reminders','configuration']):[]).map(page=>`<button data-workspace-page-button="${page}" class="${!selected&&record().page===page?'selected':''}"><span class="web-tab-icon">${navIcon(({projects:'folder',chats:'chat',tabs:'grid',scratches:'document',reminders:'document',configuration:'gear'})[page])}</span>${page[0].toUpperCase()+page.slice(1)}</button>`).join('')}</div><div class="remote-inner-scroll">${tabs.map(tab=>`<div class="workspace-child ${tab.id===selected?'selected':''}"><button data-workspace-child="${e(tab.id)}" title="${e(browserLabel(tab)||tab.type)}"><span class="web-tab-icon">${resourceIcon(tab)}</span><span class="web-tab-title">${e(browserLabel(tab)||tab.type)}</span></button><button data-workspace-close="${e(tab.id)}" aria-label="Close ${e(browserLabel(tab)||tab.type)}">×</button></div>`).join('')}</div><details class="shell-add-menu remote-inner-add"><summary aria-label="Add workspace tab">+</summary><div class="shell-add-options"><button type="button" disabled title="Open workspace files on the owning computer"><span class="tab-create-icon markdown" aria-hidden="true"></span><span>Markdown file</span></button><button type="button" data-workspace-new="browser"><span class="tab-create-icon browser" aria-hidden="true"></span><span>Browser</span></button><button type="button" disabled title="Create terminals on the owning computer"><span class="tab-create-icon terminal" aria-hidden="true"></span><span>Terminal</span></button>${document.querySelector('[data-shell-nav="instant-messages"]')?'<button type="button" data-workspace-new="instant-messages"><span class="tab-create-icon chat" aria-hidden="true"></span>Instant Messages</button>':''}<button type="button" data-workspace-new="chat"><span class="tab-create-icon chat" aria-hidden="true"></span><span>New chat</span></button><button type="button" data-workspace-new="internet"><span class="tab-create-icon browser" aria-hidden="true"></span><span>Internet Search</span></button></div></details></nav>`;}
 async function selectChild(tab){if(!tab)return;if(tab.setup){record().selected=tab.id;persist();await ui.newChat(tab.setup.kind==='internet',{...active,setupId:tab.id});return;}if(tab.type==='chat'){await openChat(tab.chatId,tab.title);return;}ui.preserve();record().selected=tab.id;persist();ui.setView('workspaces');ui.render();}
 async function focusAfterClose(view,id,order){
  if(record()!==view)return;
  if(view.selected!==id){ui.render();return;}
  const available=new Map(visibleChildren(view).map(tab=>[tab.id,tab]));
  const next=successorAfterClose(order,id,candidate=>available.has(candidate));
  if(next)await selectChild(available.get(next));else selectWorkspace(view.page);
 }
 function bindNav(container){
  container.querySelectorAll('[data-workspace-page-button]').forEach(button=>button.onclick=()=>selectWorkspace(button.dataset.workspacePageButton));
  const selected=record()?.selected;requestAnimationFrame(()=>{if(record()?.selected!==selected)return;container.querySelector('[data-workspace-child="'+CSS.escape(selected||'')+'"]')?.closest('.workspace-child')?.scrollIntoView({block:'nearest',inline:'nearest'});});
  container.querySelector('[data-workspace-home]')?.addEventListener('click',()=>selectWorkspace(record().page));
  container.querySelectorAll('[data-workspace-child]').forEach(button=>button.onclick=attempt(()=>selectChild(viewTabs().find(t=>t.id===button.dataset.workspaceChild))));
  container.querySelectorAll('[data-workspace-child]').forEach(button=>button.oncontextmenu=event=>{const tab=viewTabs().find(t=>t.id===button.dataset.workspaceChild);if(tab?.type!=='chat')return;void openContextMenu(event,[{id:'copy-chat-link',label:'Copy chat link'}]).then(async choice=>{if(choice)await navigator.clipboard.writeText(chatLink({id:tab.chatId,hostId:active.hostId},{origin:location.origin}));}).catch(error=>ui.notify(error.message));});
  container.querySelectorAll('[data-workspace-close]').forEach(button=>button.onclick=attempt(async()=>{
   const id=button.dataset.workspaceClose, view=record(), owner=active;
   const order=visibleChildren(view).map(tab=>tab.id);
   if((view.fileTabs||[]).some(tab=>tab.id===id)){
    view.fileTabs=view.fileTabs.filter(tab=>tab.id!==id);
    if(view.fileLocationStates)delete view.fileLocationStates[id];
    persist();
   }else await mutateTabs([{action:'close',id}]);
   if(active===owner)await focusAfterClose(view,id,order);
  }));
  container.querySelectorAll('[data-workspace-new]').forEach(button=>button.onclick=attempt(async()=>{const kind=button.dataset.workspaceNew;button.closest('details').open=false;if(kind==='instant-messages'){
    const view=record(),tab={id:crypto.randomUUID(),title:'Instant Messages',type:kind};
    (view.fileTabs??=[]).push(tab);view.selected=tab.id;persist();ui.setView('workspaces');ui.render();return;
   }if(kind==='browser'){const id=crypto.randomUUID();await mutateTabs([{action:'open',tab:{id,type:'browser',url:'',title:'New browser tab'}}]);record().selected=id;ui.setView('workspaces');ui.render();return;}record().selected='new';persist();await ui.newChat(kind==='internet',{...active});}));
 }
 async function editConfig(value){const context=await request('context.update',value);record().catalog=context;updateWebState(current(),{context:{...current().state.context,workspaces:context.workspaces}});persist();emit();return context;}
 function approvals(container,profile,context){mountWorkspaceApprovals(container,{profile,catalog:context,desktopPreview:projectEnabled(),save:editConfig,notify:ui.notify,onSaved:()=>ui.render()});}
 function configuration(container){container.classList.add('workspace-context-view');mountWorkspaceConfiguration(container,{catalog:catalog(),workspaceId:active.id,hostId:active.hostId,hostName:current().host.label,desktopPreview:projectEnabled(),readonlyPaths:true,notify:ui.notify,mutate:editConfig,refresh:async args=>{const next=await request('context.refresh',args);record().catalog=next;persist();return next;},copyPath:path=>navigator.clipboard.writeText(path),openSource:()=>ui.notify('Open source files on the owning computer. Their paths and selections remain visible here.'),copyWorkspace:()=>copy({hostId:active.hostId,...workspace()},true),permissions:approvals,onUpdate:next=>{record().catalog=next;persist();}});}
 async function copy(row,other=false){await ui.connect(row.hostId);const source=ui.sessions.get(row.hostId),context=await ui.request(source,'context.get',{workspaceId:row.id}),profile=context.workspaces.find(w=>w.id===row.id);const dialog=document.createElement('dialog');dialog.className='remote-rename-dialog';const candidates=[...ui.hosts.values()],copyHost=other?candidates.find(h=>h.hostId!==row.hostId)?.hostId||row.hostId:row.hostId;dialog.innerHTML=`<form><h2>Copy workspace</h2><label>Name<input name="name" value="${e(profile.name+' copy')}" required maxlength="100"></label><label>Owning machine<select name="host">${candidates.map(h=>`<option value="${e(h.hostId)}" ${h.hostId===copyHost?'selected':''}>${e(h.label)}</option>`).join('')}</select></label><div data-mapping hidden><p>Map source folders to existing folders on the destination computer. Sign-ins and approvals are reviewed there.</p>${[...new Set([profile.cwd,...(profile.additionalDirectories||[]),...(profile.libraryFolders||[]),...(profile.documents||[]).map(d=>d.path||d.file)])].filter(Boolean).map((path,i)=>`<label>${e(path)}<input data-from="${e(path)}" data-map="${i}" placeholder="Existing destination folder"></label>`).join('')}</div><p data-error role="status"></p><menu><button type="button" data-close>Cancel</button><button class="primary">Copy workspace</button></menu></form>`;dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();const host=dialog.querySelector('[name=host]');host.onchange=()=>dialog.querySelector('[data-mapping]').hidden=host.value===row.hostId;host.onchange();dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();const submit=dialog.querySelector('.primary');submit.disabled=true;try{const targetId=host.value;await ui.connect(targetId);const target=ui.sessions.get(targetId),targetContext=await ui.request(target,'context.get',{}),name=dialog.querySelector('[name=name]').value.trim();const payload=targetId===row.hostId?{action:'copy-workspace',workspaceId:profile.id,name,expectedRevision:targetContext.revision}:{action:'import-workspace',name,configuration:profile,entries:context.entries,pathMappings:[...dialog.querySelectorAll('[data-map]')].map(input=>({from:input.dataset.from,to:input.value.trim()})),expectedRevision:targetContext.revision};const result=await ui.request(target,'context.update',payload);updateWebState(target,{context:result});dialog.close();await enter({id:result.copiedWorkspaceId,hostId:targetId,name},'configuration');}catch(error){dialog.querySelector('[data-error]').textContent=error.message;}finally{submit.disabled=false;}};document.body.append(dialog);dialog.showModal();dialog.querySelector('input').focus();}
 async function create(){
  const online=[...ui.sessions.values()].filter(s=>s.client?.status==='online'&&s.state?.context?.workspaces?.length);if(!online.length){ui.notify('Connect an owning computer first.');return;}
  const dialog=document.createElement('dialog');dialog.className='remote-rename-dialog';dialog.innerHTML=`<form><h2>New workspace</h2><label>Name<input name="name" required maxlength="100"></label><label>Owning machine<select name="host">${online.map(s=>`<option value="${e(s.host.hostId)}" ${s.host.hostId===ui.defaultHost()?'selected':''}>${e(s.host.label)}</option>`).join('')}</select></label><label>Starting folder<select name="cwd"></select></label><p class="note">Choose an existing folder on the owning machine. Configure additional folders there.</p><p data-error role="status"></p><menu><button type="button" data-close>Cancel</button><button class="primary">Create workspace</button></menu></form>`;
  const host=dialog.querySelector('[name=host]'),folders=dialog.querySelector('[name=cwd]');const draw=()=>{folders.innerHTML=[...new Set(ui.sessions.get(host.value).state.context.workspaces.flatMap(w=>[w.cwd,...(w.additionalDirectories||[])]))].map(path=>`<option>${e(path)}</option>`).join('');};host.onchange=draw;draw();dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();const button=dialog.querySelector('.primary');button.disabled=true;try{const target=ui.sessions.get(host.value),context=await ui.request(target,'context.get',{}),name=dialog.querySelector('[name=name]').value.trim(),result=await ui.request(target,'context.update',{action:'workspace',workspaceId:context.defaultWorkspaceId,create:true,name,cwd:folders.value,expectedRevision:context.revision}),created=result.workspaces.find(w=>!context.workspaces.some(old=>old.id===w.id));if(!created)throw Error('Refresh the workspace list to review the created workspace.');updateWebState(target,{context:result});dialog.close();await enter({...created,hostId:host.value},'configuration');}catch(error){dialog.querySelector('[data-error]').textContent=error.message;}finally{button.disabled=false;}};document.body.append(dialog);dialog.showModal();dialog.querySelector('[name=name]').focus();
 }
 // Workspace and project Reminders: the account's reminders, hard-filtered to this location.
 let lifeAccount=null,reminderCache=null,scopedReminders=null;
 async function lifeRequest(path,body){
  const response=await fetch('/life/api/'+path,{method:'POST',headers:{'Accept':'application/json','Content-Type':'application/json','X-Proteus-Account':document.body.dataset.browserAccount,'X-CSRF-TOKEN':document.querySelector('meta[name="csrf-token"]').content},body:JSON.stringify(body),cache:'no-store',redirect:'error'});
  const value=await response.json();if(!response.ok)throw Object.assign(Error(value.message||'Life is unavailable.'),{status:response.status});
  if(lifeAccount&&(lifeAccount.accountId!==value.accountId||lifeAccount.workspaceId!==value.workspaceId))throw Error('Life account changed. Reload this page.');
  lifeAccount??={accountId:value.accountId,workspaceId:value.workspaceId};return value;
 }
 async function renderScopedReminders(target){
  const binding={...active},owner=current(),key=JSON.stringify([binding.hostId,binding.id,binding.projectId||'']);
  scopedReminders?.destroy();
  const {browserReminderReplica}=await import('./reminder-replica.js'),{mountReminderWorkbench}=await import('../../../public/features/tools/life-reminders.js');
  reminderCache??=browserReminderReplica({binding:location.origin+':'+document.body.dataset.browserAccount,request:query=>lifeRequest('data',{section:'reminders',query})});
  const catalog=owner.state?.workspaceProjects?.projects||[],workspaces=(owner.state?.context?.workspaces||[]).map(row=>({id:row.id,name:row.name}));
  const host=document.createElement('section');target.replaceChildren(host);
  scopedReminders=mountReminderWorkbench(host,{detailOnly:false,storageKey:'proteus.reminder-scope:'+document.body.dataset.browserAccount+':'+key,scope:{workspaceId:binding.id,projectId:binding.projectId||null},scopes:()=>({workspaces,projects:catalog.map(row=>({id:row.id,name:row.name,workspaceId:row.workspaceId}))}),read:query=>reminderCache.read(query),write:async(action,input,idempotencyKey)=>{const result=await lifeRequest('action',{action:'reminders.'+action,input,idempotencyKey,expectedAccountId:lifeAccount.accountId,expectedWorkspaceId:lifeAccount.workspaceId});reminderCache.invalidate();return result;}});
 }
 function renderScratchpad(target){
  const binding={...active},owner=current(),id=viewIdentity();
  let notes=scratchpads.get(id);
  if(!notes){notes=createScratchpadView({
   request:args=>ui.request(owner,'scratchpad.command',args),projectId:binding.projectId,workspaceId:binding.projectId?undefined:binding.id,
   projects:()=>owner.state?.workspaceProjects?.projects||[],
   storageKey:'proteus.scratchpad.'+ui.account+':'+binding.hostId+':'+binding.projectId,
   markdown:(container,text)=>mountScratchMarkdown(container,text,{allowExternalImages:false,copy:text=>navigator.clipboard.writeText(text),link:url=>{if(/^https?:\/\//i.test(url))window.open(url,'_blank','noopener,noreferrer');}}),
   notify:ui.notify
  });scratchpads.set(id,notes);}
  activeScratchpad=notes;void notes.mount(target);
 }
 function render(container){
  renderRecents();const stamp=active?JSON.stringify([active.hostId,active.id,active.projectId,projectCatalog()?.revision,record().selected,record().page,tabStamp(record().tabs),record().fileTabs,record().catalog?.revision,record().catalog?.refreshedAt,ui.rows().filter(row=>row.hostId===active.hostId&&row.workspaceId===active.id).map(row=>[row.id,row.updatedAt,row.title,row.status,row.archivedAt])]):null;if(active&&lastRender?.container===container&&lastRender.stamp===stamp&&container.querySelector('[data-workspace-page]'))return;const addOpen=!!container.querySelector('.remote-inner-add')?.open;lastRender={container,stamp};if(!active){const catalogs=[...ui.sessions].map(([hostId,s])=>({hostId,hostName:ui.hosts.get(hostId)?.label||'computer',online:s.client?.status==='online',context:s.state?.context}));renderWorkspaceList(container,{catalogs,recent:saved.recent.map(key=>'workspace:'+key),open:attempt((row,page)=>enter(row,page==='chats'&&ui.sessions.get(row.hostId)?.state?.capabilities?.includes('projects.v1')?'projects':page)),copy,create,notify:ui.notify});return;}
  const tab=viewTabs().find(t=>t.id===record().selected);leaveScratchpad();disposeFiles?.();disposeFiles=null;container.innerHTML=nav()+'<div data-workspace-page></div>';bindNav(container);container.querySelector('.remote-inner-add').open=addOpen;const page=container.querySelector('[data-workspace-page]');
  if(tab?.type==='instant-messages'){
   const view=record();
   import('./instant-messages.js').then(module=>module.openWebMessenger(page,tab.id,{single:true,initialConversation:tab.conversation,
    onSelected:row=>{tab.conversation={id:row.id,type:row.type,title:row.title};tab.title=row.title||'Instant Messages';persist();
      const label=container.querySelector('[data-workspace-child="'+CSS.escape(tab.id)+'"] .web-tab-title');if(label)label.textContent=tab.title;}
   })).then(close=>{if(record()===view&&page.isConnected)disposeFiles=close;else close?.();}).catch(error=>{if(page.isConnected)page.textContent=error.message;});
   return;
  }
  if(tab?.type==='files-location'){
   const locations=record().fileLocationStates||={};
   renderFileBrowser(page,tab.workspaceId,locations[tab.id]||={...tab.location},tab);return;
  }
  if(tab?.type==='workspace-file'){renderFileTab(page,tab);return;}
  if(tab?.type==='document'&&tab.workspaceFile){renderFileTab(page,{...tab,...tab.workspaceFile});return;}
  if(tab&&tab.type!=='chat'){
   if(tab.type==='browser'){page.innerHTML=`<section class="card"><h2>${e(tab.title||'Browser')}</h2><div class="actions"><button data-workspace-back ${!tab.history||tab.history.index<=0?'disabled':''} aria-label="Back">← Back</button><button data-workspace-forward ${!tab.history||tab.history.index>=tab.history.entries.length-1?'disabled':''} aria-label="Forward">Forward →</button></div><form data-workspace-browser><label>Website address or search<input name="url" value="${e(tab.url||'')}" placeholder="Search or enter a URL"></label><button class="primary">Open website ↗</button></form><p class="note">This tab’s address stays in the workspace. Websites use this browser’s session. The owning computer keeps its own browser sessions.</p></section>`;page.querySelector('form').onsubmit=event=>{event.preventDefault();let url;try{url=browserTarget(page.querySelector('input').value);}catch(error){ui.notify(error.message);return;}window.open(url,'_blank','noopener,noreferrer');void attempt(()=>navigateBrowser(tab,url))();};for(const [selector,delta] of [['[data-workspace-back]',-1],['[data-workspace-forward]',1]])page.querySelector(selector).onclick=()=>{const entry=tab.history?.entries[tab.history.index+delta];if(!entry)return;window.open(entry.url,'_blank','noopener,noreferrer');void attempt(()=>navigateBrowser(tab,entry.url,entry))();};}
   else page.innerHTML=`<section class="card"><h2>${e(browserLabel(tab)||tab.type)}</h2><p>${tab.type==='terminal'?'Terminal session '+e(tab.terminalId||'')+' belongs to '+e(current().host.label)+'. Open it on that computer to reconnect; no command is replayed.':'Open this workspace document on its owning computer. Chat-linked approved documents remain available from their chat.'}</p></section>`;return;
  }
  page.innerHTML=`<div class="workspace-button-pages actions"><button data-workspace-page-button="chats" class="${record().page==='chats'?'primary':''}">Chats</button><button data-workspace-page-button="tabs" class="${record().page==='tabs'?'primary':''}">Tabs</button><button data-workspace-page-button="files">Files</button><button data-workspace-page-button="configuration" class="${record().page==='configuration'?'primary':''}">Configuration</button><button data-workspace-delete class="danger">Delete workspace</button></div><div data-workspace-content></div>`;page.querySelectorAll('[data-workspace-page-button]').forEach(button=>button.onclick=()=>selectWorkspace(button.dataset.workspacePageButton));page.querySelector('[data-workspace-delete]').onclick=attempt(deleteWorkspace);if(projectEnabled())page.querySelector('.workspace-button-pages').remove();const target=page.querySelector('[data-workspace-content]');if(projectEnabled()){const heading=document.createElement('header');heading.className='web-workspace-heading heading';heading.innerHTML=`<div><h1>${e(project()?.name||workspace()?.name||'Workspace')}</h1><p class="muted">${e(current().host.label)}${project()?' · '+e(workspace()?.name):''}</p></div>`;target.before(heading);const files=document.createElement('button');files.textContent='Workspace files';files.onclick=()=>selectWorkspace('files');heading.append(files);}if(record().page==='files'){
    renderFileBrowser(target,active.id,record().filesState||={});
   }else if(record().page==='scratches'){renderScratchpad(target);}else if(record().page==='reminders'){renderScopedReminders(target);}else if(record().page==='projects'&&projectEnabled()){renderProjects(target);}else if(record().page==='tabs'){mountWorkspaceTabs(target,{tabs:managedTabs(),preview:projectEnabled(),allowReorder:!!active.projectId,act:manageTab,refresh:managedTabs,notify:ui.notify,reorder:async(source,target,after)=>{const tabs=reorderWorkspaceTabSiblings(managedTabs(),{id:source.id,targetId:target.id,parentId:source.parentId,after});await mutateTabs([{action:'reorder',ids:tabs.map(t=>t.id)}]);}});}else if(record().page==='configuration')configuration(target);else ui.renderIndex(target,{workspaceId:active.id,projectId:active.projectId,hostId:active.hostId,name:workspace()?.name,projectName:project()?.name,rows:projectRows(),open:(id,hostId)=>attempt(openChat)(id,ui.rows().find(r=>r.id===id&&r.hostId===hostId)?.title)});
 }

 function renderFileBrowser(target,workspaceId,state,tab){
  const owner=current(),view=record(),request=(action,args)=>ui.request(owner,'files.'+action,args);
  disposeFiles=mountFileBrowser(target,{workspaceId,escape:e,remote:true,ownerId:owner.host.hostId,state,request,
   onFolderChanged:({name})=>{
    if(!tab||tab.title===name||record()!==view)return;
    tab.title=name;persist();
    const button=document.querySelector('[data-workspace-child="'+CSS.escape(tab.id)+'"]');
    if(button){button.title=name;button.querySelector('.web-tab-title').textContent=name;}
   },
   onLocation:async location=>openFileLocation(owner,view,workspaceId,(await request('roots',{workspaceId})).roots,location),
   open:value=>openFileTab({workspaceId,rootId:value.rootId,file:value.relativePath})});
 }
 function openFileLocation(owner,view,workspaceId,roots,location){
  if(current()!==owner||record()!==view)return;
  const tab={id:'files-location:'+crypto.randomUUID(),type:'files-location',title:'Workspace files',workspaceId,location:fileBrowserLocation(roots,location)};
  view.fileTabs=[...(view.fileTabs||[]),tab];view.selected=tab.id;persist();ui.setView('workspaces');ui.render();
 }
 async function openDocumentLocation(owner,run,location){
  const workspaceId=run.workspaceId||run.context?.workspaceId||run.schedule?.context?.workspaceId;
  if(!workspaceId)throw Error('This chat has no shared Workspace Files location.');
  const {roots}=await ui.request(owner,'files.roots',{workspaceId});
  fileBrowserLocation(roots,location);
  if(active?.hostId!==owner.host.hostId||active?.id!==workspaceId){
   await enter({hostId:owner.host.hostId,id:workspaceId,projectId:run.projectId,name:run.workspaceName},'files');
  }
  openFileLocation(owner,record(),workspaceId,roots,location);
 }

 async function openReferenceFolder(owner,run,folder){
  if(active?.hostId!==owner.host.hostId||active?.id!==folder.workspaceId)await enter({hostId:owner.host.hostId,id:folder.workspaceId,projectId:run.workspaceId===folder.workspaceId?run.projectId:undefined},'files');
  const view=record();
  const existing=(view.fileTabs||[]).findLast(tab=>tab.workspaceId===folder.workspaceId&&tab.location?.rootId===folder.rootId&&tab.location?.directory===folder.directory);
  const tab=existing||{id:'files-location:'+crypto.randomUUID(),type:'files-location',title:folder.name,workspaceId:folder.workspaceId,location:{rootId:folder.rootId,directory:folder.directory}};
  if(!existing)view.fileTabs=[...(view.fileTabs||[]),tab];
  view.selected=tab.id;persist();ui.setView('workspaces');ui.render();
 }

 // The owner registers file navigation. Every viewer still needs its current
 // paired workspace grant; opening a tab never grants another device file access.
 async function openFileTab({rootId,file,workspaceId=active.id}){
  const owner=current(),view=record(),binding=ownerScope();
  try{
   if(!owner.state?.capabilities?.includes('workspace.files.tabs.v1'))throw Error('Update this computer to open shared workspace file tabs.');
   const result=await ui.request(owner,'files.open',{workspaceId,rootId,file,scope:binding.scope,scopeId:binding.id});
   view.tabs=result;view.selected=result.tabId;view.fileTabs=(view.fileTabs||[]).filter(row=>row.rootId!==rootId||row.file!==file);persist();if(record()===view)ui.render();
  }catch(error){ui.notify(error.message);}
 }
 function renderFileTab(target,tab){
  const owner=current(),workspaceId=tab.workspaceId||active.id,binding={workspaceId,rootId:tab.rootId},memory=record().fileTabStates||={},key=tab.rootId+':'+tab.file;let disposed=false,generation=0,documentView;
  const request=(action,args)=>ui.request(owner,'files.'+action,{...binding,...args});
  const remember=()=>{const position=documentView?.position(),draft=documentView?.draft();if(position)memory[key]={...position,...(draft?{draft}:{})};};
  const render=async()=>{
   const mine=++generation;remember();documentView?.dispose();documentView=null;target.replaceChildren();if(document.hidden)return;
   target.innerHTML='<p role="status">Loading file from its owning computer…</p>';
   try{
    const [value,roots]=await Promise.all([request('preview',{file:tab.file}),request('roots',{})]);
    if(disposed||mine!==generation||!target.isConnected||document.hidden)return;
    target.innerHTML='<p role="status" data-file-error></p><article class="file-text-tab"></article>';
    documentView=mountFileDocument(target.querySelector('article'),{value,request,canWrite:roots.canWrite===true,state:{...memory[key]},onLocation:location=>openFileLocation(owner,record(),workspaceId,roots.roots,location),open:entry=>openFileTab({workspaceId,rootId:tab.rootId,file:entry.path}),onError:error=>{if(!disposed&&mine===generation)target.querySelector('[data-file-error]').textContent=error.message;}});
   }catch(error){if(!disposed&&mine===generation&&target.isConnected)target.textContent=error.message;}
  };
  const visibility=()=>{void render();};document.addEventListener('visibilitychange',visibility);
  disposeFiles=()=>{disposed=true;generation++;remember();documentView?.dispose();document.removeEventListener('visibilitychange',visibility);target.replaceChildren();};
  void render();
 }

 function managedTabs(){const view=record();return [...(view.tabs?.tabs||[]).map(t=>({...t,parentId:ownerScope().scope+':'+ownerScope().id,owner:ownerScope()})),...Object.entries(view.projectTabs||{}).flatMap(([id,value])=>value.tabs.map(t=>({...t,parentId:'project:'+id,owner:{scope:'project',id}})))];}
 async function manageTab(action,tab){
  if(tab.owner?.scope==='project'&&active.projectId!==tab.owner.id){await enter({...active,projectId:tab.owner.id},'tabs');return manageTab(action,{...tab,owner:undefined});}
  if(action==='open'){if(tab.hidden)await mutateTabs([{action:'visibility',id:tab.id,hidden:false}]);if(tab.setup){record().selected=tab.id;persist();await ui.newChat(tab.setup.kind==='internet',{...active,setupId:tab.id});return;}if(tab.type==='chat'){await openChat(tab.chatId,tab.title);return;}ui.preserve();record().selected=tab.id;persist();ui.setView('workspaces');ui.render();return;}
  if(['up','down'].includes(action)){const ids=record().tabs.tabs.map(row=>row.id),index=ids.indexOf(tab.id),other=index+(action==='up'?-1:1);if(other>=0&&other<ids.length){[ids[index],ids[other]]=[ids[other],ids[index]];await mutateTabs([{action:'reorder',ids}]);}return;}
  if(action==='move'){
   const owner=current(),location={...active},sourceScope=ownerScope(),sourceView=record(),neighbor=nearbyTab(tab.id);
   const [context,projectSnapshot,source]=await Promise.all([ui.request(owner,'context.get',{}),projectEnabled()?ui.request(owner,'projects.get',{}):null,ui.request(owner,'tabs.get',sourceScope)]);
   if(!source.tabs.some(item=>item.id===tab.id&&item.type===tab.type))throw Error('This tab changed or closed. Refresh before moving.');
   const workspaceNames=new Map(context.workspaces.map(row=>[row.id,row.name]));
   const destinations=[{scope:'main',id:'main',title:'Application tabs'},{scope:'team',id:'team',title:'Team Tools'},...context.workspaces.map(row=>({scope:'workspace',id:row.id,title:row.name+' · Workspace'})),...(projectSnapshot?.projects||[]).filter(row=>workspaceNames.has(row.workspaceId)).map(row=>({scope:'project',id:row.id,title:row.name,workspaceId:row.workspaceId})),...ui.rows().filter(row=>row.hostId===location.hostId).map(row=>({scope:'chat',id:row.id,title:row.title||'Chat'}))];
   const currentKey=sourceScope.scope+':'+sourceScope.id;
   const groups=[{label:'Application',tabs:destinations.filter(row=>['main','team'].includes(row.scope)).map(row=>({id:row.scope+':'+row.id,label:row.title}))},...context.workspaces.map(workspace=>({label:workspace.name,tabs:destinations.filter(row=>row.scope==='project'&&row.workspaceId===workspace.id||row.scope==='workspace'&&row.id===workspace.id).map(row=>({id:row.scope+':'+row.id,label:row.title}))})),{label:'Chats',tabs:destinations.filter(row=>row.scope==='chat').map(row=>({id:'chat:'+row.id,label:row.title}))}];
   const dialog=document.createElement('dialog');dialog.className='remote-rename-dialog';dialog.innerHTML=`<form><h2>Move tab</h2><p>${e(browserLabel(tab)||tab.type)} · ${e(owner.host.label)}</p>${moveMenuMarkup({groups,current:currentKey,escape:e,application:false})}<p data-error role="alert"></p><button type="button">Cancel</button><button type="submit">Move tab</button></form>`;
   dialog.querySelector('[type=button]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();let moving=false;
   dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();if(moving)return;moving=true;dialog.querySelector('[type=submit]').disabled=true;try{
    const destination=destinations.find(row=>row.scope+':'+row.id===dialog.querySelector('select').value);if(destination?.scope===sourceScope.scope&&destination?.id===sourceScope.id){dialog.close();return;}if(!destination)throw Error('Choose an available destination.');
    const target=await ui.request(owner,'tabs.get',{scope:destination.scope,id:destination.id});
    const result=await ui.request(owner,'tabs.manage',{action:'move',...sourceScope,tabId:tab.id,expectedRevision:source.revision,destination:{scope:destination.scope,id:destination.id,expectedRevision:target.revision}});
    if(result.source)acceptTabs(sourceView,result.source);if(sourceView.selected===tab.id)sourceView.selected=neighbor;persist();dialog.close();
    if(active?.hostId===location.hostId&&active?.id===location.id&&active?.projectId===location.projectId){await sync();lastRender=null;ui.render();}
   }catch(error){dialog.querySelector('[data-error]').textContent=error.message;}finally{moving=false;dialog.querySelector('[type=submit]').disabled=false;}};
   document.body.append(dialog);dialog.showModal();return;
  }
  if(action==='close'&&tab.type==='terminal'&&!window.confirm('Close this terminal tab? Persistent tmux sessions remain available; ordinary shell processes stop.'))return;
  if(['hide','restore'].includes(action))await mutateTabs([{action:'visibility',id:tab.id,hidden:action==='hide'}]);
  else {await request('tabs.manage',{action,...ownerScope(),tabId:tab.id,expectedRevision:record().tabs.revision});await sync();}
 }
 async function updateProject(value){
  if(projectBusy)throw Error('Project update is already in progress.');
  if(value.action==='create'||value.action==='rename')value={...value,name:availableProjectName(projectCatalog(),active.id,value.name,value.projectId)};
  projectBusy=true;document.querySelectorAll('[data-project] button,[data-project-create]').forEach(button=>button.disabled=true);const target={...active},owner=current();try{const result=await ui.request(owner,'projects.update',{...value,workspaceId:target.id,expectedRevision:projectCatalog().revision});updateWebState(owner,{workspaceProjects:result});await sync();return result;}finally{projectBusy=false;lastRender=null;ui.render();}}
 function renderProjects(container){
  const rows=projects(),defaultId=projectCatalog().defaultProjectIds[active.id];container.innerHTML=`<section class="card"><header class="heading"><h2>Projects</h2><button data-project-create>New project</button></header><p>Projects organize chats and tabs. Workspace configuration supplies defaults.</p><div class="web-project-list">${rows.map(p=>`<div class="web-project-row" data-project="${e(p.id)}" tabindex="0" draggable="true"><button class="preview-project-title" data-project-open>${navIcon('folder')}<span><strong>${e(p.name)}</strong><small>${Object.values(projectCatalog().memberships||{}).filter(member=>member.projectId===p.id).length} chats</small></span></button><div class="actions"><button data-project-chat>New chat</button><button data-project-rename>Rename</button>${p.id===defaultId?'<span class="note" title="Choose another default project before deleting this project.">Default project</span>':'<button data-project-default>Set default</button><button data-project-delete class="danger">Delete</button>'}</div></div>`).join('')}</div><p class="note">Drag projects or use Alt+Shift+↑/↓ to change their order.</p><button data-delete-workspace class="danger">Delete workspace</button></section>`;
  const nameDialog=(title,value,save)=>{const dialog=document.createElement('dialog');dialog.className='remote-rename-dialog';dialog.innerHTML=`<form><h2>${e(title)}</h2><label>Name<input required maxlength="200" value="${e(value)}"></label><p data-error role="alert"></p><button type="button">Cancel</button><button>Save</button></form>`;dialog.querySelector('[type=button]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();try{await save(dialog.querySelector('input').value.trim());dialog.close();}catch(error){dialog.querySelector('[data-error]').textContent=error.message;}};document.body.append(dialog);dialog.showModal();dialog.querySelector('input').focus();};
  container.querySelector('[data-project-create]').onclick=()=>nameDialog('New project','',name=>updateProject({action:'create',name}));container.querySelector('[data-delete-workspace]').onclick=attempt(deleteWorkspace);
  let dragged;for(const node of container.querySelectorAll('[data-project]')){const p=rows.find(p=>p.id===node.dataset.project);node.querySelector('[data-project-open]').onclick=attempt(()=>enter({...active,projectId:p.id},'chats'));node.querySelector('[data-project-chat]').onclick=attempt(async()=>{await enter({...active,projectId:p.id},'chats');record().selected='new';persist();await ui.newChat(false,{...active});});node.querySelector('[data-project-rename]').onclick=()=>nameDialog('Rename project',p.name,name=>updateProject({action:'rename',projectId:p.id,name}));node.querySelector('[data-project-default]')?.addEventListener('click',attempt(()=>updateProject({action:'default',projectId:p.id})));node.querySelector('[data-project-delete]')?.addEventListener('click',attempt(async()=>{const target=rows.find(p=>p.id===defaultId);if(window.confirm(`Delete “${p.name}”? All chats and tabs move to “${target.name}”. History, drafts and permissions are preserved.`))await updateProject({action:'delete',projectId:p.id});}));node.onkeydown=event=>{if(projectBusy||!event.altKey||!event.shiftKey||!['ArrowUp','ArrowDown'].includes(event.key))return;event.preventDefault();const index=rows.indexOf(p),other=rows[index+(event.key==='ArrowUp'?-1:1)];if(other)void attempt(()=>updateProject({action:'reorder',projectId:p.id,targetId:other.id,after:event.key==='ArrowDown'}))();};node.ondragstart=event=>{if(event.target.closest('button,input')){event.preventDefault();return;}dragged=p.id;event.dataTransfer.setData('text/plain',p.id);};node.ondragover=event=>event.preventDefault();node.ondrop=event=>{event.preventDefault();if(!projectBusy&&dragged&&dragged!==p.id)void attempt(()=>updateProject({action:'reorder',projectId:dragged,targetId:p.id,after:event.clientY>node.getBoundingClientRect().top+node.offsetHeight/2}))();dragged=null;};}if(projectBusy)container.querySelectorAll('button').forEach(button=>button.disabled=true);
 }
 async function deleteWorkspace(){const owner={...active},context=await request('context.get',{});workspaceDeleteDialog({workspaceId:owner.id,catalog:context,notify:ui.notify,
  create:async(name,profile)=>{const before=await request('context.get',{}),next=await request('context.update',{action:'workspace',create:true,name,cwd:profile.cwd,expectedRevision:before.revision});return {catalog:next,workspaceId:next.workspaces.find(row=>!before.workspaces.some(old=>old.id===row.id)).id};},
  remove:args=>request('workspace.delete',args),onDeleted:result=>{updateWebState(current(),{context:result.context});delete saved.views[identity(owner.hostId,owner.id)];saved.recent=saved.recent.filter(id=>id!==identity(owner.hostId,owner.id));leave();persist();ui.setView('workspaces');ui.render();}});}
 function restore(scope){active=scope;saved.views[identity(scope.hostId,scope.id,scope.projectId)]??={tabs:{revision:0,tabs:[]},page:'chats'};emit();}
 const pendingChats=new Set();
 async function adoptChat(run){if(!active)return;const member=membership(run);if(projectEnabled()&&member.projectId&&member.projectId!==active.projectId){await enter({...active,projectId:member.projectId},'chats');}const tab=record().tabs?.tabs?.find(t=>t.type==='chat'&&t.chatId===run.id);record().selected=tab?.id||'chat:'+run.id;if(!tab&&!pendingChats.has(run.id)){pendingChats.add(run.id);void attempt(async()=>{await mutateTabs([{action:'open',tab:{type:'chat',id:'chat:'+run.id,chatId:run.id,title:run.title||'Chat'}}]);ui.render();})().finally(()=>pendingChats.delete(run.id));}persist();emit();}
 document.addEventListener('proteus:workspace-close',event=>{if(active?.id===event.detail?.id&&active?.hostId===event.detail?.hostId){leave();ui.setView('workspaces');ui.render();}});
 return {get active(){return active;},get route(){return active?{...active,page:record()?.page,tab:record()?.selected}:null;},get profile(){return workspace();},get project(){return project();},refresh:sync,nearbyTab,lookupOrigin,openDocumentLocation,openReferenceFolder,retainSourceAfterChatMove,async openResource(id){const tab=viewTabs().find(tab=>tab.id===id);if(tab?.type==='workspace-file'){record().selected=id;ui.setView('workspaces');ui.render();}else if(tab)await manageTab('open',tab);},enter,leave,changed,restore,selectSetup(id){if(active){record().selected=id;persist();emit();}},selectChat(id){if(active){delete active.setupId;record().selected='chat:'+id;}},isChatCurrent(scope,id){return active?.hostId===scope.hostId&&active?.id===scope.id&&active?.projectId===scope.projectId&&record()?.selected==='chat:'+id;},render,nav,bindNav,openChat,sendChat,adoptChat,renderRecents,selectWorkspace,clear(){leaveScratchpad();scratchpads.clear();active=null;saved={recent:[],views:{}};localStorage.removeItem(key);renderRecents();}};
}
