import {createHash} from 'node:crypto';
import {browserObservation} from '../browser/browser-observation.js';
import {revision} from '../scheduling/schedules.js';
import {chatMembership} from '../../../public/features/chats/chat-membership.js';
import {WorkspaceDeletion} from './workspace-deletion.js';

const projectChanges=new Map([
 ['rename-project','rename'],['reorder-project','reorder'],['default-project','default'],['delete-project','delete'],
]);

export class TabManagement {
 constructor(service){this.service=service;this.tail=Promise.resolve();this.workspaceDeletion=new WorkspaceDeletion(service);}
 scope({scope,id}){if(scope==='chat')this.service.engine.getRun(id);else if(scope==='workspace')this.service.context.scope(id);else if(scope==='project')this.service.workspaceProjects.projectFor({projectId:id});this.service.contentTabs.key(scope,id);}
 handle(value={},runId){const task=this.tail.then(()=>this.perform(value,runId));this.tail=task.catch(()=>{});return task;}
 projectView(workspaceId,projectId){
  const {context,workspaceProjects,engine,contentTabs}=this.service;
  const workspace=context.scope(workspaceId),catalog=workspaceProjects.read();
  const projects=catalog.projects.filter(project=>project.workspaceId===workspace.id);
  const view={workspace:{id:workspace.id,name:workspace.name},projects,defaultProjectId:catalog.defaultProjectIds[workspace.id],revision:catalog.revision};
  if(!projectId)return view;
  const project=projects.find(row=>row.id===projectId);
  if(!project)throw Error('Project is unavailable in this workspace.');
  const chats=engine.listRuns().filter(run=>workspaceProjects.membership(run,catalog).projectId===project.id)
   .map(run=>({id:run.id,title:run.title,status:run.status,archived:!!run.archivedAt}));
  const saved=contentTabs.get('project',project.id);
  const tabs=saved.tabs.map(({id,type,title})=>({id,type,title}));
  return {...view,project,chats,tabs,tabsRevision:saved.revision};
 }
 async changeProject(value,runId){
  const {engine,workspaceProjects:projects,contentTabs}=this.service;
  const turn=engine.running.get(runId);
  if(!runId||!turn||turn.controller.signal.aborted)throw Error('Project changes need an active chat on the owning computer.');
  const {workspaceId,projectId,operationId,expectedProjectRevision}=value;
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(operationId||''))throw Error('Use a stable UUID operationId.');
  if(!workspaceId||!projectId)throw Error('Choose a workspace and project from the current owner catalog.');
  const action=projectChanges.get(value.action);
  const request={action,workspaceId,projectId,expectedRevision:expectedProjectRevision,
   ...(action==='rename'?{name:value.name}:action==='reorder'?{targetId:value.targetId,after:value.after}:{})};
  const key=createHash('sha256').update(JSON.stringify([runId,operationId.toLowerCase()])).digest('hex');
  const signature=revision(request),prior=projects.read().agentProjectChanges?.[key];
  if(prior&&prior.signature!==signature)throw Error('This operation ID belongs to a different project request.');
  if(!prior){
   const review=this.projectView(workspaceId,projectId);
   const proposed=projects.projects(request,engine,{preview:true});
   const {workspace,project,chats,tabs,tabsRevision}=review;
   const receivingProject=action==='delete'?review.projects.find(row=>row.id===review.defaultProjectId):null;
   const after=proposed.projects.find(row=>row.id===projectId);
   const order=proposed.projects.filter(row=>row.workspaceId===workspaceId).map(({id,name})=>({id,name}));
   const verb={rename:`Rename the project “${project.name}” to “${after?.name}”`,reorder:`Reorder the project “${project.name}”`,default:`Make “${project.name}” the default project`,delete:`Delete “${project.name}” and move its ${chats.length} chats and ${tabs.length} saved tabs to “${receivingProject?.name}”`}[action];
   const intention=`${verb} in “${workspace.name}” on this computer?`;
   const args={action:value.action,operationId,expectedProjectRevision,workspace,project,
    ...(action==='delete'?{receivingProject,chats,tabs}:action==='reorder'?{order}:action==='rename'?{name:after.name}:{})};
   const answer=await engine.ask(engine.getRun(runId),{type:'permission',question:intention,
    details:{kind:'project-change',managedApprovalRequired:true,toolName:'proteus_tabs',intention,args}},turn.controller.signal);
   if(answer!=='approve')throw Error('Project change was not approved.');
   if(engine.running.get(runId)!==turn||turn.controller.signal.aborted)throw Error('The originating turn changed before saving the project.');
   const current=this.projectView(workspaceId,projectId);
   if(current.revision!==review.revision||current.workspace.name!==workspace.name||receivingProject&&(
    current.tabsRevision!==tabsRevision||revision(current.chats.map(chat=>chat.id).sort())!==revision(chats.map(chat=>chat.id).sort())
   ))throw Error('The project or affected resources changed. Review again before saving.');
   projects.projects(request,engine,{agentReceipt:{key,signature}});
  }
  if(action==='delete')await projects.reconcileContentTabs(contentTabs,engine);
  await this.service.reconcileWorkspaceProjects?.();
  this.service.notify?.();this.service.remote?.changed();
  return {...this.projectView(workspaceId),projectId,operationId,replayed:!!prior};
 }
 async perform(value,runId){
  const {contentTabs,engine,context}=this.service;
  if(value.action==='projects')return this.projectView(value.workspaceId,value.projectId);
  if(projectChanges.has(value.action))return this.changeProject(value,runId);
  if(value.action==='create-project'){
   const projects=this.service.workspaceProjects,turn=engine.running.get(runId);
   if(!runId||!turn||turn.controller.signal.aborted)throw Error('Project creation needs an active chat on the owning computer.');
   const review=projects.agentCreate(value,runId,{preview:true});
   if(review.replayed)return {...review,revision:projects.read().revision};
   const intention=`Create the project “${review.name}” in “${review.workspace.name}” on this computer?`;
   const answer=await engine.ask(engine.getRun(runId),{type:'permission',question:intention,details:{kind:'project-create',managedApprovalRequired:true,toolName:'proteus_tabs',args:{action:'create-project',workspaceId:review.workspace.id,name:review.name},intention}},turn.controller.signal);
   if(answer!=='approve')throw Error('Project creation was not approved.');
   if(engine.running.get(runId)!==turn||turn.controller.signal.aborted)throw Error('The originating turn changed before project creation.');
   const current=projects.agentCreate(value,runId,{preview:true});
   if(current.replayed)return {...current,revision:projects.read().revision};
   if(current.workspaceRevision!==review.workspaceRevision)throw Error('The target workspace changed. Review it again before creating a project.');
   const result=projects.agentCreate(value,runId);this.service.notify?.();this.service.remote?.changed();return result;
  }
  if(value.action==='move-project'){const projects=this.service.workspaceProjects;projects.projects(value,engine);await projects.reconcileContentTabs(contentTabs,engine);await this.service.reconcileWorkspaceProjects?.();this.service.notify?.();this.service.remote?.changed();return projects.get(engine);}
  if(value.action==='delete-workspace')return this.workspaceDeletion.remove(value);
  if(value.action==='list'){
   let origin;if(runId&&this.service.agentTabInventory)origin=this.service.agentTabInventory(runId);
   const inventory=origin?.tabs||this.service.tabInventory?.()||[];
   let runtime=inventory;
   if(value.tabId){
    const exact=inventory.filter(row=>row.id===value.tabId);
    const views=inventory.filter(row=>row.runtimeId===value.tabId||row.browserId===value.tabId);
    const native=views.filter(row=>row.type==='browser'&&typeof row.loaded==='boolean');
    // A stale saved mirror may still carry an ID now registered to another window.
    if(!exact.length&&native.length>1)throw Error('This browser ID matches multiple live views. Use the window-specific tab ID.');
    runtime=exact.length?exact:native.length?native:views.length?views:inventory.filter(row=>row.logicalId===value.tabId);
   }
   if(runId&&!value.scope&&!value.id){
    const exactLocation=value.tabId&&runtime.length===1?runtime[0].location:null;
    if(exactLocation&&!exactLocation.hostId)value={...value,scope:exactLocation.scope,id:exactLocation.id};
    else{const run=engine.getRun(runId),member=this.service.workspaceProjects?.membership(run),workspaceId=chatMembership(run).workspaceId;value={...value,scope:member?.projectId?'project':workspaceId?'workspace':'chat',id:member?.projectId||workspaceId||runId};}
   }
   const matchesView=(tab,row)=>(row.logicalId||row.id)===tab.id&&(!value.tabId||!row.location||!row.location.hostId&&row.location.scope===tab.scope&&row.location.id===tab.scopeId);
   const persisted=contentTabs.list({...value,type:['workspace','viewer'].includes(value.type)?undefined:value.type,scope:value.scope==='shell'?undefined:value.scope})
    .filter(tab=>!value.tabId||(runtime.length?runtime.some(row=>matchesView(tab,row)):tab.id===value.tabId));
   const tabs=[...persisted.map(tab=>{const views=runtime.filter(item=>matchesView(tab,item)),live=views[0];return {...live,...tab,url:tab.url||live?.url||null,...(views.length?{views:views.map(({id,windowId,runtimeId})=>({id,windowId,runtimeId}))}:{})};}),...runtime.filter(tab=>value.scope==='shell'||!persisted.some(existing=>matchesView(existing,tab)))].filter(tab=>(!value.scope||tab.scope===value.scope||tab.location?.scope===value.scope)&&(!value.id||(tab.scopeId||tab.id)===value.id||tab.location?.id===value.id)&&(!value.type||tab.type===value.type));
   const offset=Math.max(0,Math.floor(Number(value.offset)||0)),limit=Math.max(1,Math.min(200,Math.floor(Number(value.limit)||100)));
   return {...(origin?{windowId:origin.window.id,windowNote:origin.window.note}:{}),tabs:tabs.slice(offset,offset+limit),total:tabs.length,offset,limit,nextOffset:offset+limit<tabs.length?offset+limit:null,workspaces:context.get().workspaces.map(({id,name})=>({id,name})),observedAt:new Date().toISOString()};
  }
  if(value.scope==='shell'){
   const tabs=this.service.tabInventory?.()||[],tab=tabs.find(tab=>tab.id===value.tabId);
   if(!tab)throw new Error('Tab is no longer open.');if(tab.manageable===false)throw new Error('This permanent application surface stays open.');if(value.expectedRevision!==tab.revision)throw new Error('Navigation changed. Refresh before managing this tab.');
   if(!['close','hide','restore','reorder','move','load','unload'].includes(value.action))throw new Error('Choose a supported navigation operation.');
   if(value.action==='move'){if(['workspace','chat'].includes(tab.type))throw new Error('Use workspace/chat membership operations for this tab.');if(value.destination.scope==='shell'){const parent=tabs.find(row=>(row.id===value.destination.id||row.runtimeId===value.destination.id)&&(!row.windowId||row.windowId===tab.windowId));if(!parent||!['workspace','chat'].includes(parent.type)||parent.revision!==value.destination.expectedRevision)throw new Error('Destination navigation changed. Refresh before moving.');}else this.scope(value.destination);}
   return this.service.tabRuntime({action:'shell-action',operation:value.action,tab,ids:value.ids,destination:value.destination,expectedRevision:value.expectedRevision});
  }
  if(['archive','unarchive','move-chat','delete-workspace'].includes(value.action)){
   if(value.action!=='move-chat')return engine.lifecycle(value.chatId,value.action,{expectedUpdatedAt:value.expectedUpdatedAt,expectedArchivedAt:value.expectedArchivedAt});
   if(value.projectId){
    const projects=this.service.workspaceProjects;if(!projects)throw new Error('Projects are unavailable.');
    projects.projects({...value,action:'move-chat',expectedRevision:value.expectedProjectRevision||value.expectedRevision},engine);
    await projects.reconcileContentTabs(contentTabs,engine);this.service.notify?.();this.service.remote?.changed();
    const run=engine.getRun(value.chatId),membership=projects.membership(run);
    const project=projects.projectFor({projectId:value.projectId}),workspace=context.scope(project.workspaceId);
    await this.service.tabRuntime?.({action:'chat-project-moved',chatId:run.id,project:{id:project.id,name:project.name,workspaceId:workspace.id},workspace:{id:workspace.id,name:workspace.name}});
    return {id:run.id,...membership,updatedAt:run.updatedAt,moved:true};
   }
   const profile=value.workspaceId===null?null:context.scope(value.workspaceId);
   if(profile&&contentTabs.get('workspace',profile.id).tabs.filter(tab=>tab.chatId!==value.chatId).length>=1000)throw new Error('Destination workspace is full.');
   const children=contentTabs.list().filter(tab=>tab.scope==='chat'&&tab.scopeId===value.chatId||tab.associationChatId===value.chatId&&tab.scope==='workspace');
   const destination={scope:profile?'workspace':'chat',id:profile?.id||value.chatId};
   const target=contentTabs.get(destination.scope,destination.id);
   if(target.tabs.length+children.filter(tab=>tab.scope!==destination.scope||tab.scopeId!==destination.id).length+1>1000)throw new Error('Destination is full. Close or move tabs before moving this chat.');
   for(const tab of children)await this.service.tabRuntime?.({action:'prepare-move',tab,destination,source:{scope:tab.scope,id:tab.scopeId}});
   const run=engine.moveWorkspace(value.chatId,{workspaceId:profile?.id||null,workspaceName:profile?.name||'',expectedUpdatedAt:value.expectedUpdatedAt});
   for(const tab of children){if(tab.scope===destination.scope&&tab.scopeId===destination.id)continue;await contentTabs.moveAsync({scope:tab.scope,id:tab.scopeId,tabId:tab.id,expectedRevision:contentTabs.get(tab.scope,tab.scopeId).revision,destination:{...destination,expectedRevision:contentTabs.get(destination.scope,destination.id).revision},beforePublish:()=>this.service.tabRuntime?.({action:'move',tab,destination,source:{scope:tab.scope,id:tab.scopeId}})});}
   contentTabs.rehouseChat(run.id,chatMembership(run),run.title);
   await this.service.tabRuntime?.({action:'chat-moved',chatId:run.id,workspaceId:profile?.id||null,workspaceName:profile?.name||'',title:run.title});
   return {id:run.id,...chatMembership(run),updatedAt:run.updatedAt,moved:true};
  }
  this.scope(value);const current=await contentTabs.getAsync(value.scope,value.id),tab=current.tabs.find(tab=>tab.id===value.tabId);
  if(value.action!=='reorder'&&!tab)throw new Error('Tab is no longer open.');
  if(value.expectedRevision!==current.revision)throw new Error('Content tabs changed. Refresh before retrying.');
  if(value.action==='move'){
   this.scope(value.destination);
   if(tab.type==='chat'){
    if(value.destination.scope==='project'){
     const target=await contentTabs.getAsync('project',value.destination.id);if(target.revision!==value.destination.expectedRevision)throw Error('Destination tabs changed. Refresh before moving.');
     const projects=this.service.workspaceProjects,catalog=projects.read(),project=projects.projectFor({projectId:value.destination.id}),run=engine.getRun(tab.chatId);
     return this.perform({action:'move-chat',chatId:run.id,workspaceId:project.workspaceId,projectId:project.id,expectedProjectRevision:catalog.revision,expectedUpdatedAt:run.updatedAt});
    }
    if(value.destination.scope!=='workspace')throw new Error('Move a chat to a workspace using move-chat, or close its navigation tab.');
    return this.perform({action:'move-chat',chatId:tab.chatId,workspaceId:value.destination.id});
   }
   await this.service.tabRuntime?.({action:'prepare-move',tab,destination:value.destination,source:{scope:value.scope,id:value.id}});
   const result=await contentTabs.moveAsync({...value,tabId:tab.id,beforePublish:()=>this.service.tabRuntime?.({action:'move',tab,destination:value.destination,source:{scope:value.scope,id:value.id}})});
   return result;
  }
  if(value.action==='load'||value.action==='unload'){
   if(tab.type!=='browser')throw new Error('Load/unload applies to browser pages. Close a chat/viewer tab to release its view; terminal detach/end are separate.');
   if(!this.service.tabRuntime)throw new Error('The desktop browser is unavailable.');
   const browser=await this.service.tabRuntime({action:value.action,tab,destination:{scope:value.scope,id:value.id}});
   if(!browser)throw new Error('The browser tab is not available on this owner. Refresh its inventory.');
   return {...contentTabs.get(value.scope,value.id),browser};
  }
  const action={hide:'visibility',restore:'visibility',close:'close',reorder:'reorder',touch:'touch',persist:'persist'}[value.action];
  if(!action)throw new Error('Unknown tab management action.');
  const runtime={action:value.action,tab,destination:{scope:value.scope,id:value.id},enabled:value.enabled};
  const guardedVisibility=!!(this.service.workspaceProjects||this.service.desktopPreview)&&!!this.service.tabRuntime&&action==='visibility'&&tab.type==='browser';
  if(guardedVisibility){
   if(!this.service.tabRuntime)throw new Error('The desktop browser is unavailable.');
   await this.service.tabRuntime({...runtime,nativeOnly:true});
  }
  let result;
  try{
   result=await contentTabs.mutateAsync({scope:value.scope,id:value.id,expectedRevision:value.expectedRevision,operations:[{action,id:value.tabId,...(action==='visibility'?{hidden:value.action==='hide'}:{}),...(action==='reorder'?{ids:value.ids}:{}),...(action==='persist'?{enabled:value.enabled}:{})}]});
  }catch(error){
   if(guardedVisibility){
    try{await this.service.tabRuntime({...runtime,action:tab.hidden?'hide':'restore',nativeOnly:true});}
    catch(rollback){throw new AggregateError([error,rollback],error.message+' Browser visibility could not be restored: '+rollback.message);}
   }
   throw error;
  }
  await this.service.tabRuntime?.({...runtime,...(guardedVisibility?{notifyOnly:true}:{})});
  return result;
 }
}
export function tabTools(manager,runId){return manager?[{name:'proteus_tabs',defer:'never',description:'List or manage Proteus tab metadata across browser, document/viewer, terminal and chat tabs. List supports scope/id/type filters and offset/limit pages (follow nextOffset until null), and returns title, URL, favicon, opened/last interaction dates and revision when recorded. Hidden tabs remain registered; hiding a browser unloads it unless Persisted, restore only unhides it, and load/unload explicitly controls its page without removing it. Browser pages can be loaded while hidden. Move preserves execution/source owner; closing a chat tab does not delete or cancel its chat. Archive/unarchive and move-chat manage conversations explicitly. move-project takes projectId, destination workspaceId and the project catalog expectedRevision; it retains chat settings and uses destination defaults for new chats. List projects in order with workspaceId, optionally with projectId to inspect its chats and saved tabs. Create, rename, reorder, set the default or delete a project using the current catalog expectedProjectRevision and a stable UUID operationId. Reorder uses targetId and after within the same workspace. Project creation and these changes require explicit owner approval in an active chat. Deletion reviews the receiving default project and affected chats and tabs. Set another default before deleting the current one.',parameters:{type:'object',properties:{offset:{type:'integer',minimum:0},limit:{type:'integer',minimum:1,maximum:200},action:{type:'string',enum:['projects','create-project','rename-project','reorder-project','default-project','delete-project','list','hide','restore','reorder','close','move','touch','persist','archive','unarchive','move-chat','move-project','delete-workspace','load','unload']},scope:{type:'string',enum:['main','team','workspace','project','chat','shell']},id:{type:'string'},type:{type:'string',enum:['browser','terminal','document','chat','workspace','viewer']},tabId:{type:'string'},expectedRevision:{type:['integer','string']},ids:{type:'array',items:{type:'string'}},destination:{type:'object',properties:{scope:{type:'string',enum:['main','team','workspace','project','chat','shell']},id:{type:'string'},expectedRevision:{type:['integer','string']}},required:['scope','id','expectedRevision'],additionalProperties:false},enabled:{type:'boolean'},chatId:{type:'string'},operationId:{type:'string'},name:{type:'string'},workspaceId:{type:['string','null']},projectId:{type:'string'},targetId:{type:'string'},after:{type:'boolean'},expectedProjectRevision:{type:'string'},moveToWorkspaceId:{type:['string','null']},expectedUpdatedAt:{type:'string'},expectedArchivedAt:{type:['string','null']}},required:['action'],additionalProperties:false},handler:async args=>JSON.stringify(browserObservation(await manager(args,runId)))}]:[];}
