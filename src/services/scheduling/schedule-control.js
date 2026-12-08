import {ownerSelectionUpdate} from './source-selection-overrides.js';
import {qualifyScopedCommandRuntime} from './host-scoped-executor.js';
import {managedWorkspace} from '../integrations/managed-requirements.js';
import {reconciliationPlan} from './source-reconciliation.js';
import {inspectSchedule,scheduleSources,refreshScheduleCatalog} from './schedule-inspection.js';
import {futureScheduleAccessReview,saveFutureScheduleAccess} from './future-schedule-access.js';
import {refreshRunSources} from './schedule-context.js';
import {scheduleAccessScope} from '../settings/schedule-access-rule.js';
import path from 'node:path';
import fs from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {atomicJSON,readJSON} from '../../shared/files.js';
import {revision,validateSchedule} from './schedules.js';
import {validateModelOptions} from '../../models/model-catalog.js';
const active=new Set(['queued','running','awaiting_input']),uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const digest=value=>createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const pick=(value,keys)=>Object.fromEntries(keys.filter(key=>value[key]!==undefined).map(key=>[key,value[key]]));
const editable=['name','cron','timezone','provider','model','reasoningMode','reasoningEffort','contextTier','serviceTier','prompt','misfire','autoRefreshSources','contextSelection','workspaceSources','executionPermissions','managedConnections','managedConnectionWorkspaceId','notifications'];
const pausedCreationFields=['name','cron','timezone','provider','model','reasoningMode','reasoningEffort','contextTier','serviceTier','prompt','misfire'];

// This tool owns schedule/test intents only. Native services and their takeover
// gates remain with their existing owners. No operation resolves tool approvals.
export class ScheduleControl {
 constructor(service){this.service=service;this.root=path.join(service.home,'schedule-tests');this.file=path.join(this.root,'operations.json');this.records=readJSON(this.file,{version:1,operations:[]});if(this.records.version!==1||!Array.isArray(this.records.operations))throw Error('Invalid schedule test receipts; original data preserved.');this.accessFile=path.join(this.root,'access.json');this.access=readJSON(this.accessFile,{version:1,grants:[]});if(this.access.version!==1||!Array.isArray(this.access.grants)||this.access.grants.some(grant=>!scheduleAccessScope(grant.scope)))throw Error('Invalid schedule access store; original preserved.');this.inflight=new Map();this.locks=new Set();}
 host(args){const host=this.service.chatControl.localId();if(args.hostId!==host)throw Error('Choose this owning computer from computers. Schedule control does not fall back to another host.');return host;}
 permitted(actor,hostId,action,id){
  if(actor==='operator')return true;
  const contextId=this.service.chatControl.context(actor);
  const granted=this.access.grants.some(grant=>grant.actor===actor&&grant.contextId===contextId&&grant.scope.hostId===hostId&&grant.scope.actions.includes(action)&&grant.scope.scheduleIds.includes(id));
  return granted||action==='schedule-read'&&this.records.operations.some(row=>row.action==='create-paused'&&row.acceptedAt&&row.actor===actor&&row.contextId===contextId&&row.hostId===hostId&&row.scheduleId===id);
 }
 check(actor,args,action,id=args.scheduleId){this.host(args);this.service.chatControl.assertCaller();if(!this.permitted(actor,args.hostId,action,id))throw Error('Schedule access is not authorized for this exact scope. Use request-access.');}
 async requestAccess(actor,args){
  if(actor==='operator')throw Error('The trusted owner already controls its schedules.');
  const scope=scheduleAccessScope({hostId:args.hostId,scheduleIds:args.scheduleIds,actions:args.actions});if(!scope)throw Error('Choose exact schedule IDs and supported actions.');
  const engine=this.service.engine,run=engine.getRun(actor),turn=engine.running.get(actor),contextId=this.service.chatControl.context(actor);if(!turn||turn.controller.signal.aborted)throw Error('Schedule access belongs to an active originating turn.');
  const details={kind:'schedule-access',toolName:'proteus_schedules',args:{scope},intention:`Allow ${scope.actions.join(', ')} for schedules ${scope.scheduleIds.join(', ')} on this owner? This does not approve their tools or enable native replacements.`};
  const answer=await engine.ask(run,{type:'permission',question:details.intention,details},turn.controller.signal);
  if(!['approve','approve-auto'].includes(answer))throw Error('Schedule access was denied.');
  if(engine.running.get(actor)!==turn||turn.controller.signal.aborted||this.service.chatControl.context(actor)!==contextId)throw Error('The originating context changed during schedule approval.');
  if(answer==='approve-auto'&&!engine.decidePermission(run,details).allowed)throw Error('Schedule scope approval changed.');
  this.service.chatControl.assertCaller();const grant={id:randomUUID(),actor,contextId,scope,createdAt:new Date().toISOString()};this.access.grants.push(grant);atomicJSON(this.accessFile,this.access);return {granted:true,grant};
 }
 current(args){const schedule=this.service.engine.schedules.get(args.scheduleId);if(!args.expectedRevision||revision(schedule)!==args.expectedRevision)throw Error('Schedule changed. Read the current revision before proceeding.');return schedule;}
 view(schedule){return {executionPermissions:schedule.executionPermissions||null,...pick(schedule,['id','name','enabled','cron','timezone','provider','model','reasoningMode','reasoningEffort','contextTier','serviceTier','prompt','misfire','autoRefreshSources','contextSelection','workspace','workspaceSources','executionPermissions','managedConnections','managedConnectionWorkspaceId','notifications','source','accessOverlay','ownerSelectionOverride','error']),prompt:String(schedule.prompt||'').slice(0,24000),promptTruncated:String(schedule.prompt||'').length>24000,revision:schedule.revision||revision(schedule),mcpServerNames:Object.keys(schedule.mcpServers||{}),capturedSources:(schedule.context?.entries||[]).map(entry=>pick(entry,['id','name','kind','hash'])),availableMcpServerNames:[...new Set([...Object.keys(this.service.settings.get().mcpServers||{}),...Object.keys(schedule.mcpServers||{})])]};}
 validateChanges(actor,args){
     if(!args.changes||typeof args.changes!=='object'||Array.isArray(args.changes)||Object.keys(args.changes).some(key=>![...editable,'mcpServerNames'].includes(key)))throw Error('Choose supported schedule settings.');
     if(args.changes.executionPermissions!==undefined||args.changes.workspaceSources?.some(ref=>ref.categories?.includes('permissions')))this.check(actor,args,'schedule-configure-permissions');
     const rules=args.changes.executionPermissions?.rules;
     if(rules!==undefined&&(!Array.isArray(rules)||rules.some(rule=>!rule||!['shell','mcp','custom-tool','url','chat-access'].includes(rule.kind)||rule.kind==='shell'&&(typeof rule.command!=='string'||Object.keys(rule).some(key=>!['kind','command'].includes(key))||/^(?:cat|python[\d.]*|node|bash|sh|zsh|pwsh|powershell)(?:\.exe)?$/i.test(rule.command.trim()))||['mcp','custom-tool'].includes(rule.kind)&&(!rule.tool||rule.tool==='*'||rule.action==='*'||rule.kind==='mcp'&&(!rule.server||rule.server==='*')))))throw Error('Use exact commands or constrained tool/action rules, not broad shell or tool approvals.');
     if(args.changes.executionPermissions?.mode==='autopilot')throw Error('This tool cannot introduce blanket automatic permissions. Use constrained tools/action rules.');
 }
 save(){atomicJSON(this.file,this.records);}
 async createPaused(actor,args,turn){
  const {engine,chatControl,context,settings,remote}=this.service;
  const {operationId,changes}=args;
  if(!uuid.test(operationId||'')||!changes||Array.isArray(changes)||typeof changes!=='object'||Object.keys(changes).some(key=>!pausedCreationFields.includes(key)))throw Error('Use a stable UUID operationId and supported paused schedule fields.');
  if(typeof changes.name!=='string'||!changes.name.trim()||changes.name.trim().length>200)throw Error('Choose a schedule name of 1–200 characters.');
  const run=actor==='operator'?null:engine.getRun(actor);
  if(run&&(run.trigger!=='chat'||run.delegation||run.archivedAt))throw Error('Creating a paused schedule requires an ordinary nondelegated chat on the owner.');
  const contextId=run?chatControl.context(actor):null;
  const key=actor+':'+operationId.toLowerCase(),signature=digest({hostId:args.hostId,contextId,changes});
  const draft=id=>{
   const defaults=settings.get(),workspace=context.scope(),provider=changes.provider??defaults.provider;
   if(provider==='local-process')throw Error('Native services keep their existing owner controls.');
   const schedule=validateSchedule({schemaVersion:1,id,enabled:false,cron:'0 9 * * 1-5',timezone:defaults.timezone,
    prompt:'Review this workspace and ask for feedback.',misfire:'skip',model:provider===defaults.provider?defaults.model:'',...pick(changes,pausedCreationFields),name:changes.name.trim(),provider,
    workspace:{cwd:workspace.cwd,additionalDirectories:workspace.additionalDirectories},mcpServers:{},executionPermissions:{mode:'ask'}});
   return {schedule,workspace};
  };
  const pending=this.inflight.get(key);
  if(pending){if(pending.signature!==signature)throw Error('operationId is in flight with different arguments.');return pending.promise;}
  const prior=this.records.operations.find(row=>row.key===key);
  if(prior){
   if(prior.action!=='create-paused'||prior.signature!==signature)throw Error('operationId belongs to a different request.');
   if(!prior.approvedAt)throw Error('The paused schedule creation did not reach an approved decision.');
   let schedule;
   try{schedule=engine.schedules.get(prior.scheduleId);}catch(error){
    if(error.code!=='ENOENT'||prior.acceptedAt)throw error;
    const proposed=draft(prior.scheduleId);
    if(revision(proposed.schedule)!==prior.resultRevision||revision(proposed.workspace)!==prior.workspaceRevision)throw Error('The approved paused schedule draft changed. Review a new creation request.');
    schedule=engine.schedules.save(proposed.schedule,null);
   }
   if(!prior.acceptedAt){
    if(revision(schedule)!==prior.resultRevision)throw Error('The paused schedule creation outcome is uncertain.');
    prior.acceptedAt=new Date().toISOString();this.save();engine.emit('change');
   }
   return {created:true,replayed:true,operationId,...this.view(schedule)};
  }
  const promise=(async()=>{
   const id='paused-'+randomUUID(),{schedule,workspace}=draft(id);
   const workspaceRevision=revision(workspace);
   if(run){
    const question=`Create the paused schedule “${schedule.name}” on ${remote.info().label} in “${workspace.name}”? This also lets this chat read that schedule.`;
    const proposed=pick(schedule,['id',...pausedCreationFields,'workspace']);
    const answer=await engine.ask(run,{type:'permission',question,details:{kind:'schedule-create',toolName:'proteus_schedules',managedApprovalRequired:true,intention:question,args:{action:'create-paused',operationId,...proposed}}},turn.controller.signal);
    if(answer!=='approve')throw Error('Paused schedule creation was denied.');
    chatControl.assertCaller();
    if(chatControl.context(actor)!==contextId||revision(context.scope())!==workspaceRevision)throw Error('The originating context or schedule workspace changed during approval.');
   }
   const receipt={key,signature,action:'create-paused',actor,contextId,hostId:args.hostId,scheduleId:id,workspaceRevision,resultRevision:revision(schedule),approvedAt:new Date().toISOString()};
   this.records.operations.push(receipt);this.save();
   const saved=engine.schedules.save(schedule,null);receipt.acceptedAt=new Date().toISOString();this.save();engine.emit('change');
   return {created:true,replayed:false,operationId,...this.view(saved)};
  })();
  this.inflight.set(key,{signature,promise});try{return await promise;}finally{this.inflight.delete(key);}
 }
 async resetAccess(actor,args,turn){
  const engine=this.service.engine;
  if(actor==='operator')throw Error('Reset saved access from the schedule editor or request it from an active chat on this owner.');
  const run=engine.getRun(actor);
  if(run.trigger!=='chat'||run.delegation||run.archivedAt)throw Error('A saved access reset requires an ordinary nondelegated chat on the owner.');
  if(args.settingsScope!=='future-runs'||!uuid.test(args.operationId||'')||!args.reviewDigest)throw Error('Use future-runs, the unchanged reviewDigest and a stable UUID operationId.');
  const key=actor+':'+args.operationId,signature=digest(args);
  const pending=this.inflight.get(key);
  if(pending){if(pending.signature!==signature)throw Error('operationId is in flight with different arguments.');return pending.promise;}
  const prior=this.records.operations.find(row=>row.key===key);
  if(prior){
   if(prior.signature!==signature)throw Error('operationId belongs to different saved access reset arguments.');
   if(prior.deniedAt)throw Error('The saved access reset was denied.');
   if(!prior.approvedAt)throw Error('This saved access reset did not reach a verified approval. Review anew before making another request.');
   if(!prior.acceptedAt&&revision(engine.schedules.get(args.scheduleId))!==prior.resultRevision)throw Error('The saved access reset outcome is uncertain. Review the current schedule before requesting another reset.');
   return {applied:true,replayed:true,operationId:args.operationId,scheduleId:args.scheduleId,revision:prior.resultRevision};
  }
  if(this.locks.has(args.scheduleId))throw Error('An operation is already in progress for this schedule.');
  const reviewCurrent=()=>{
   this.check(actor,args,'schedule-configure-permissions');
   const schedule=this.current(args);
   if(schedule.provider==='local-process')throw Error('Native services keep their existing owner controls.');
   if([...engine.runs.values()].some(run=>run.schedule.id===schedule.id&&active.has(run.status)))throw Error('This schedule already has an active run.');
   const review=futureScheduleAccessReview(this.service,schedule);
   if(review.digest!==args.reviewDigest)throw Error('The schedule or its resources changed. Open a fresh review.');
   return {schedule,review};
  };
  const promise=(async()=>{this.locks.add(args.scheduleId);try{
   const {schedule,review}=reviewCurrent();
   if(!schedule.accessOverlay)return {applied:false,operationId:args.operationId,scheduleId:schedule.id,revision:review.revision};
   const count=review.rows.length,pins=schedule.accessOverlay.managedBindings?.length||0;
   const question=`Reset saved permissions for ${schedule.name} (${schedule.id}) on ${this.service.remote.info().label}? This clears ${count} saved approval${count===1?'':'s'} and ${pins} saved managed connection binding${pins===1?'':'s'} for future runs. Configured permissions, schedule settings and run history stay in place.`;
   const details={kind:'schedule-access-reset',toolName:'proteus_schedules',managedApprovalRequired:true,intention:question,args:{action:'reset-access',scheduleId:schedule.id,expectedRevision:args.expectedRevision,reviewDigest:args.reviewDigest,operationId:args.operationId}};
   const receipt={key,signature,action:'reset-access',actor,scheduleId:schedule.id,preparedAt:new Date().toISOString()};
   this.records.operations.push(receipt);this.save();
   const answer=await engine.ask(run,{type:'permission',question,details},turn.controller.signal);
   if(answer!=='approve'){receipt.deniedAt=new Date().toISOString();this.save();throw Error('The saved access reset was denied.');}
   const current=reviewCurrent();
   const {accessOverlay,...next}=current.schedule;
   // Write the approved intent before the CAS. On a crash, replay checks the
   // expected result and never reapplies a reset to newly granted permissions.
   receipt.approvedAt=new Date().toISOString();receipt.resultRevision=revision(next);this.save();
   const saved=saveFutureScheduleAccess(engine,current.schedule,current.review,{action:'reset',reviewDigest:args.reviewDigest});
   receipt.acceptedAt=new Date().toISOString();this.save();
   return {applied:true,operationId:args.operationId,scheduleId:saved.id,revision:revision(saved)};
  }finally{this.locks.delete(args.scheduleId);}})();
  this.inflight.set(key,{signature,promise});try{return await promise;}finally{this.inflight.delete(key);}
 }
 runView(run,{results=true}={}){let budget=24000;const events=results?run.events.slice(-20).reverse().map(event=>{const text=String(event.text||'').slice(0,Math.max(0,Math.min(6000,budget)));budget-=text.length;return {role:event.role,at:event.at,text};}).reverse():undefined;return {runId:run.id,scheduleId:run.schedule.id,scheduleRevision:run.scheduleTest?.scheduleRevision||run.scheduleRevision,futureScheduleRevision:run.scheduleTest?.futureScheduleRevision||null,runRevision:revision(run.schedule),operationId:run.scheduleTest?.operationId||null,status:run.status,pending:run.pending?{id:run.pending.id,type:run.pending.type,question:String(run.pending.question||'').slice(0,2000),humanApprovalRequired:run.pending.type==='permission'}:null,createdAt:run.createdAt,updatedAt:run.updatedAt,capturedConfiguration:run.scheduleTest?.configuration||null,captured:pick(run.schedule,['provider','model','reasoningMode','reasoningEffort','contextTier','serviceTier']),...(results?{sourceHashes:(run.schedule.context?.entries||[]).slice(0,200).map(entry=>pick(entry,['id','hash','kind'])),usage:pick(run.usage||{},['inputTokens','outputTokens','cachedInputTokens','totalTokens','observed']),events}:{}),outcome:run.status==='completed'?'model-turn-completed':'not-completed',externalOutcomeVerified:false};}
 targetRun(args){const run=this.service.engine.getRun(args.runId);if(run.schedule.id!==args.scheduleId||!['manual','scheduled'].includes(run.trigger))throw Error('Choose an exact run of this schedule.');if(run.schedule.provider==='local-process')throw Error('Native service runs keep their existing control boundary.');return run;}
 async preflight(schedule,{captured=false}={}){
  let stage='configuration';
  try{
   if(schedule.provider==='local-process')throw Error('Native service replacements cannot be started by this tool. Observe/control their existing owner.');
   validateSchedule(schedule);
   stage='source-selection';
   const engine=this.service.engine,prepared=structuredClone(captured?schedule:engine.prepareSchedule(schedule,'manual'));if(prepared.context)prepared.context.followsWorkspace=false;
   stage='command-runtime';
   engine.beforeRun?.(prepared);
   stage='working-folders';
   for(const folder of [prepared.workspace.cwd,...prepared.workspace.additionalDirectories])if(!fs.statSync(folder).isDirectory())throw Error('A configured working directory is unavailable.');
   stage='source-selection';
   const selection=schedule.contextSelection?.selectedIds||[];
   for(const id of selection)if(!prepared.context?.entries?.some(entry=>entry.id===id))throw Error('A selected source is unavailable. Refresh sources before testing.');
   stage='command-runtime';
   if(prepared.executionPermissions?.sandboxedCommands&&prepared.provider!=='codex')await qualifyScopedCommandRuntime();
   stage='source-selection';
   if(prepared.context?.warnings?.some(warning=>/missing|unavailable|failed|not found/i.test(warning.message||'')))throw Error('Selected sources have loading errors. Review and refresh before testing.');
   stage='provider-model';
   if(prepared.provider!=='rehearsal'){
    const catalog=await this.service.catalogs[prepared.provider]?.get(true),model=catalog?.models?.find(item=>item.id===prepared.model);
    if(!catalog?.available||catalog.stale||catalog.error||!model)throw Error('Refresh an available owner provider/model before testing.');validateModelOptions(prepared,model);
   }
   stage='mcp-sources';
   const managed=prepared.context?this.service.context.providerMcpContext(prepared.context):{mcpServers:{}};
   if(Object.keys(prepared.mcpServers||{}).some(name=>managed.disabledLegacyMcp?.includes(name)))throw Error('A selected MCP source is disabled on this owner.');
   const definitions={...prepared.mcpServers,...managed.mcpServers};
   for(const definition of Object.values(definitions))if(!definition||typeof definition!=='object'||(!definition.command&&!definition.url))throw Error('A selected MCP tool definition is unavailable.');
   stage='managed-connections';
   const managedReadiness=[];
   if(prepared.managedConnections?.length){
    const workspaceId=managedWorkspace(prepared),owner=this.service.managedConnections,provider=engine.providers[prepared.provider];
    if(!owner||!provider?.supportsManagedConnections&&!provider?.metadata?.supportsManagedConnections)throw Error('The selected owner/provider does not support managed connections.');
    for(const requirement of prepared.managedConnections){
     try{const [binding]=owner.registry.capture({ownerId:owner.registry.ownerId,workspaceId,names:[requirement.name]}),definition=owner.manager.definition(binding);if(!requirement.capabilities.every(capability=>definition.capabilities.includes(capability)))throw Error();managedReadiness.push(owner.manager.status(binding));}
     catch{if(requirement.required)throw Error('A required managed connection has no matching configured workspace binding/capability.');managedReadiness.push({name:requirement.name,state:'configuration-mismatch',required:false});}
    }
   }
   stage='effective-permissions';
   const profile=engine.permissions.describe(prepared);
   return {prepared,summary:{managedReadiness,configuration:inspectSchedule(this.service,prepared,{prepared:true}),captured:pick(prepared,['provider','model','reasoningMode','reasoningEffort','contextTier','serviceTier']),sourceHashes:(prepared.context?.entries||[]).map(entry=>pick(entry,['id','hash','kind'])),mcpServerNames:Object.keys(definitions),toolConfigurationChecked:true,approvalMode:profile.mode,permissionsRequireHumanWhenNotPreauthorized:true}};
  }catch(error){throw Object.assign(new Error(error.message,{cause:error}),{code:error.code,scheduleStage:stage});}
 }
 async start(actor,args){
  this.check(actor,args,'schedule-test');if(!uuid.test(args.operationId||''))throw Error('Supply a stable UUID operationId.');
  const key=actor+':'+args.operationId,signature=digest(args),prior=this.records.operations.find(record=>record.key===key);
  if(prior){if(prior.signature!==signature)throw Error('operationId already belongs to different test arguments.');const run=[...this.service.engine.runs.values()].find(run=>run.scheduleTest?.receiptId===prior.receiptId);if(run)return {taskId:prior.receiptId,state:'accepted',...this.runView(run)};throw Error('Previous test start is uncertain; inspect the retained receipt before submitting another operation.');}
  if(this.inflight.has(key)){const pending=this.inflight.get(key);if(pending.signature!==signature)throw Error('operationId is in flight with different arguments.');return pending.promise;}
  if(this.locks.has(args.scheduleId))throw Error('A test preflight is already in progress for this schedule.');
  const promise=(async()=>{this.locks.add(args.scheduleId);try{
   let schedule=this.current(args),captured=false;
   if(args.action==='retry-test'){
    const previous=this.targetRun({...args,runId:args.retryOf});if(active.has(previous.status))throw Error('Stop or finish the previous test first.');
    if(!['future-runs','captured-run'].includes(args.settingsScope))throw Error('Choose future-runs or captured-run settings explicitly.');
    if(args.settingsScope==='captured-run'){if(args.expectedRunRevision!==revision(previous.schedule))throw Error('Captured run settings changed. Read its revision again.');schedule=structuredClone(previous.schedule);captured=true;}
   }else if(args.settingsScope!=='future-runs')throw Error('New tests use explicit future-runs settings.');
   if([...this.service.engine.runs.values()].some(run=>run.schedule.id===args.scheduleId&&active.has(run.status)))throw Error('This schedule already has an active run.');
   const {prepared,summary}=await this.preflight(schedule,{captured});this.check(actor,args,'schedule-test');this.current(args);
   const receipt={key,receiptId:randomUUID(),operationId:args.operationId,signature,actor,scheduleId:args.scheduleId,scheduleRevision:revision(prepared),futureScheduleRevision:args.expectedRevision,preparedAt:new Date().toISOString(),settingsScope:args.settingsScope,retryOf:args.retryOf||null};
   this.records.operations.push(receipt);this.save();
   // The receipt is durable before creation; the initial run write includes its
   // linkage before provider execution. A crash can reconcile either side.
   const run=this.service.engine.createRun(prepared,'manual',null,{prepared:true,scheduleTest:{receiptId:receipt.receiptId,operationId:args.operationId,scheduleRevision:revision(prepared),futureScheduleRevision:args.expectedRevision,settingsScope:args.settingsScope,retryOf:args.retryOf||null,configuration:summary.configuration}});
   receipt.runId=run.id;receipt.acceptedAt=new Date().toISOString();this.save();return {taskId:receipt.receiptId,state:'accepted',preflight:summary,...this.runView(run)};
  }finally{this.locks.delete(args.scheduleId);}})();
  this.inflight.set(key,{signature,promise});try{return await promise;}finally{this.inflight.delete(key);}
 }
 async handle(args={},actor='operator'){
  try{return await this.handleOperation(args,actor);}catch(error){
   if(['update','preview','preflight','reconcile','preview-reconcile'].includes(args.action)){
    try{this.host(args);if(this.permitted(actor,args.hostId,'schedule-read',args.scheduleId))this.service.activity.scheduleError({scheduleId:args.scheduleId,action:args.action==='update'?'save':args.action==='preview-reconcile'?'preview':args.action,code:error.code,correlationId:args.operationId});}catch{}
   }
   throw error;
  }
 }
 async handleOperation(args={},actor='operator'){
  const control=this.service.chatControl,turn=actor==='operator'?null:this.service.engine.running.get(actor);
  return control.callers.run({actor,turn},async()=>{
   control.assertCaller();if(this.closed)throw Error('Schedule controls are closing.');
   if(args.action==='computers')return {computers:[{hostId:control.localId(),label:this.service.remote.info().label,local:true}]};
   this.host(args);
   if(args.action==='request-access')return this.requestAccess(actor,args);
   if(args.action==='create-paused')return this.createPaused(actor,args,turn);
   if(args.action==='list'){
    const rows=this.service.engine.schedules.list().filter(schedule=>this.permitted(actor,args.hostId,'schedule-read',schedule.id)).map(schedule=>pick(this.view(schedule),['id','name','enabled','provider','model','reasoningEffort','cron','timezone','revision','error'])).sort((a,b)=>a.id.localeCompare(b.id)),snapshot=digest(rows);
    let offset=0;if(args.cursor){let cursor;try{cursor=JSON.parse(Buffer.from(args.cursor,'base64url').toString());}catch{throw Error('Invalid schedule cursor.');}if(cursor.snapshot!==snapshot||!Number.isSafeInteger(cursor.offset)||cursor.offset<0)throw Error('Schedule inventory changed. Restart paging.');offset=cursor.offset;}
    const limit=Math.max(1,Math.min(100,Math.floor(Number(args.limit)||50))),schedules=rows.slice(offset,offset+limit);return {schedules,total:rows.length,snapshot,nextCursor:offset+schedules.length<rows.length?Buffer.from(JSON.stringify({snapshot,offset:offset+schedules.length})).toString('base64url'):null};
   }
   const permission={read:'schedule-read','review-access':'schedule-read','reset-access':'schedule-configure-permissions',sources:'schedule-read',preview:'schedule-test','preview-reconcile':'schedule-test',reconcile:'schedule-update','refresh-catalog':'schedule-refresh',status:'schedule-read',update:'schedule-update',enable:'schedule-update',disable:'schedule-update',preflight:'schedule-test','start-test':'schedule-test','retry-test':'schedule-test','stop-test':'schedule-stop','refresh-sources':'schedule-refresh'}[args.action];if(!permission)throw Error('Unknown schedule action.');this.check(actor,args,permission);
   if(args.action==='review-access'){
    const schedule=this.current(args);
    if(schedule.provider==='local-process')throw Error('Native services keep their existing owner controls.');
    return {scheduleId:schedule.id,name:schedule.name,...futureScheduleAccessReview(this.service,schedule)};
   }
   if(args.action==='reset-access')return this.resetAccess(actor,args,turn);
   if(args.action==='read'){
    const schedule=this.service.engine.schedules.get(args.scheduleId),view=this.view(schedule);
    try{return {...view,resolved:inspectSchedule(this.service,schedule)};}catch{return {...view,resolved:null,resolutionError:'Configuration could not be resolved. Use preflight for diagnostics.'};}
   }
   if(args.action==='sources')return scheduleSources(this.service,this.service.engine.schedules.get(args.scheduleId),args);
   if(args.action==='status'){if(args.runId)return this.runView(this.targetRun(args));const rows=[...this.service.engine.runs.values()].filter(run=>run.schedule.id===args.scheduleId).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))||b.id.localeCompare(a.id)),snapshot=digest(rows.map(run=>[run.id,run.updatedAt,run.status]));
    let offset=0;if(args.cursor){let cursor;try{cursor=JSON.parse(Buffer.from(args.cursor,'base64url').toString());}catch{throw Error('Invalid run cursor.');}if(cursor.snapshot!==snapshot||!Number.isSafeInteger(cursor.offset)||cursor.offset<0)throw Error('Run history changed. Restart paging.');offset=cursor.offset;}
    const limit=Math.max(1,Math.min(100,Math.floor(Number(args.limit)||50))),runs=rows.slice(offset,offset+limit).map(run=>this.runView(run,{results:false}));
    return {runs,total:rows.length,snapshot,nextCursor:offset+runs.length<rows.length?Buffer.from(JSON.stringify({snapshot,offset:offset+runs.length})).toString('base64url'):null};}
   if(['start-test','retry-test'].includes(args.action))return this.start(actor,args);
   if(args.action==='stop-test'){
    if(!uuid.test(args.operationId||''))throw Error('Supply a stable stop operationId.');
    const run=this.targetRun(args);if(run.trigger==='scheduled'&&!run.scheduleTest)throw Error('Stop-test cannot cancel an ordinary recurring execution.');
    const key=actor+':'+args.operationId,signature=digest(args),prior=this.records.operations.find(record=>record.key===key);
    if(prior){if(prior.signature!==signature)throw Error('Stop operationId belongs to different arguments.');if(!prior.acceptedAt)throw Error('Previous stop is uncertain; inspect this exact run before acting.');return {taskId:prior.receiptId,state:'accepted',stopRequestedAt:prior.acceptedAt,...this.runView(run)};}
    if(args.expectedRunRevision!==revision(run.schedule))throw Error('Read the exact run revision before stopping this test.');
    const record={key,receiptId:randomUUID(),signature,action:'stop-test',actor,runId:run.id,scheduleId:args.scheduleId,preparedAt:new Date().toISOString()};this.records.operations.push(record);this.save();
    if(active.has(run.status))this.service.engine.cancel(run.id);record.acceptedAt=new Date().toISOString();this.save();return {taskId:record.receiptId,state:'accepted',stopRequestedAt:record.acceptedAt,...this.runView(run)};
   }
   if(args.action==='reconcile'){
    this.check(actor,args,'schedule-configure-permissions');
    const prior=this.records.operations.find(record=>record.key===actor+':'+args.operationId);
    if(prior){if(prior.signature!==digest(args))throw Error('operationId belongs to different reconciliation arguments.');
     const current=this.service.engine.schedules.get(args.scheduleId);
     if(prior.resultRevision!==revision(current))throw Error('Reconciliation outcome requires review; current schedule differs from its retained receipt.');
     return {applied:true,taskId:prior.receiptId,reconciled:true,...this.view(current)};}
   }
   const schedule=this.current(args);
   if(['preview-reconcile','reconcile'].includes(args.action)){
    if(args.settingsScope!=='future-runs')throw Error('Reconciliation requires future-runs scope.');
    this.check(actor,args,'schedule-configure-permissions');
    const plan=reconciliationPlan(schedule,args.sourceExport);
    this.validateChanges(actor,{...args,changes:pick(plan.next,editable)});
    const preflight=await this.preflight(plan.next);this.check(actor,args,permission);this.check(actor,args,'schedule-configure-permissions');this.current(args);
    if(reconciliationPlan(schedule,args.sourceExport).planDigest!==plan.planDigest)throw Error('Source evidence changed during validation.');
    if(args.action==='preview-reconcile')return {applied:false,planDigest:plan.planDigest,revision:args.expectedRevision,enabled:schedule.enabled,configuration:preflight.summary.configuration,source:plan.source,foreignManifestValidation:'workflow-owned'};
    if(!uuid.test(args.operationId||'')||args.planDigest!==plan.planDigest)throw Error('Supply a stable operationId and the unchanged preview planDigest.');
    const receipt={key:actor+':'+args.operationId,signature:digest(args),receiptId:randomUUID(),action:'reconcile',scheduleId:schedule.id,resultRevision:plan.resultRevision,source:plan.source,preparedAt:new Date().toISOString()};
    this.records.operations.push(receipt);this.save();
    const saved=this.service.engine.schedules.save(plan.next,args.expectedRevision);receipt.acceptedAt=new Date().toISOString();this.save();this.service.engine.emit('change');
    return {applied:true,taskId:receipt.receiptId,...this.view(saved)};
   }
   if(args.action==='refresh-catalog'){
    await refreshScheduleCatalog(this.service,schedule);
    this.check(actor,args,permission);this.current(args);
    return {refreshed:true,scheduleRevision:args.expectedRevision,...scheduleSources(this.service,schedule,args)};
   }
   if(args.action==='preflight'){const result=await this.preflight(schedule);this.check(actor,args,permission);this.current(args);return result.summary;}
   if(['enable','disable','update','preview'].includes(args.action)){
    if(args.settingsScope!=='future-runs')throw Error('Schedule changes require explicit future-runs scope. Captured runs remain unchanged.');
    if(schedule.source?.manifest&&!['disable','preview'].includes(args.action)&&!(args.action==='update'&&Object.keys(args.changes||{}).every(key=>['provider','model','reasoningMode','reasoningEffort','contextTier','serviceTier'].includes(key))))throw Error('Repository-owned schedules must be updated through their source workflow.');
    let next={...schedule};
    if(['update','preview'].includes(args.action)){
     this.validateChanges(actor,args);
     next={...next,...pick(args.changes,editable)};
     if(args.changes.provider&&args.changes.provider!==schedule.provider){if(!args.changes.model)throw Error('Choose a model from the destination provider catalog.');for(const key of ['reasoningMode','reasoningEffort','contextTier','serviceTier'])if(args.changes[key]===undefined)delete next[key];}
     next=ownerSelectionUpdate(schedule,next);
     if(args.changes.mcpServerNames!==undefined){const available={...this.service.settings.get().mcpServers,...schedule.mcpServers},names=args.changes.mcpServerNames;if(!Array.isArray(names)||names.length>100||names.some(name=>typeof name!=='string'||!Object.hasOwn(available,name)))throw Error('Select existing owner MCP server names.');next.mcpServers=Object.fromEntries(names.map(name=>[name,available[name]]));}
    }else next.enabled=args.action==='enable';
    if(next.provider==='local-process')throw Error('Native replacement schedule settings keep their existing owner controls.');
    if(args.action==='disable')validateSchedule(next);else {const preflight=await this.preflight(next);if((args.changes?.executionPermissions!==undefined||args.changes?.workspaceSources?.some(ref=>ref.categories?.includes('permissions')))&&preflight.summary.approvalMode==='autopilot')throw Error('Use constrained permissions instead of introducing blanket automatic approval.');if(args.action==='preview'){this.check(actor,args,permission);this.current(args);return {applied:false,revision:args.expectedRevision,sourceManaged:!!schedule.source?.manifest,configuration:preflight.summary.configuration,preflight:preflight.summary};}}this.check(actor,args,permission);this.current(args);const saved=this.service.engine.schedules.save(next,args.expectedRevision);this.service.engine.emit('change');return this.view(saved);
   }
   if(args.action==='refresh-sources'){
    if(schedule.provider==='local-process')throw Error('Native services keep their existing owner controls.');
    if(!['future-runs','existing-run'].includes(args.settingsScope))throw Error('Choose future-runs or existing-run source refresh.');
    if(args.settingsScope==='existing-run'){
     const run=this.targetRun(args);
     if(args.expectedRunRevision!==revision(run.schedule))throw Error('Captured run settings changed.');
     return refreshRunSources(this.service,run,{
      beforeApply:()=>{this.check(actor,args,permission);this.current(args);},
      apply:(snapshot,old)=>{
       run.initialSchedule??=structuredClone(run.schedule);run.contextHistory??=[];if(old)run.contextHistory.push(old);
       run.schedule={...run.schedule,context:snapshot,workspace:snapshot.workspace};
       this.service.engine.event(run,'system','Captured sources explicitly refreshed by the owner for a future turn; history and model settings are retained.');
       return this.runView(run);
      }
     });
    }
    await refreshScheduleCatalog(this.service,schedule);this.check(actor,args,permission);this.current(args);
    const selection=schedule.contextSelection||{selectedIds:schedule.context?.selectedIds||[],agentId:schedule.context?.agentId,includeDefaults:schedule.context?.includeDefaults??false};
    this.service.engine.prepareSchedule({...schedule,contextSelection:selection},'manual');
    const saved=this.service.engine.schedules.save({...schedule,contextSelection:selection},args.expectedRevision);this.service.engine.emit('change');return this.view(saved);
   }
  });
 }
 async close(){this.closed=true;await Promise.allSettled([...this.inflight.values()].map(item=>item.promise));}
}
