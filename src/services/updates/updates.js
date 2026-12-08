import {updateNavigationReview,controllerNavigationReview} from './navigation-review.js';
import {updateIdleBlockers,updateBlockerText} from './idle-blockers.js';
import {verifyRelease,extractRelease} from './desktop-releases.js';
import {DesktopReleaseFeed} from './desktop-release-feed.js';
import {initializeFreshRecovery} from './recovery-inventory.js';
import {captureNavigation,verifyNavigation,navigationComparison} from './navigation-preservation.js';
import {taskFeedbackDelivery} from '../chats/task-feedback-kind.js';
import {ensurePrivateHome} from '../../shared/private-paths.cjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {atomicJSON} from '../../shared/files.js';
import {packageOperation} from './update-package-worker.js';
import {ManagedUpdates} from './managed-updates.js';
const require=createRequire(import.meta.url);
const {inspectPackage,compatible,spaceBudget,readJob,writeJob,digest,recoveryPolicy}=require('../../../desktop/updates/update-package.cjs');
const {helperEnvironment}=require('../../../desktop/updates/helper-environment.cjs');
const terminal=new Set(['complete','cancelled','attention']);
const yieldToEventLoop=()=>new Promise(resolve=>setImmediate(resolve));
export async function hashEventsAsync(events,count=events.length,sliceMs=12){
 const hash=createHash('sha256');let slice=performance.now();
 hash.update('[');
 for(let index=0;index<count;index++){
  if(index)hash.update(',');
  hash.update(JSON.stringify(events[index])??'null');
  if(performance.now()-slice>sliceMs){await new Promise(resolve=>setImmediate(resolve));slice=performance.now();}
 }
 return hash.update(']').digest('hex');
}
function hashEvents(events,count=events.length){
 const hash=createHash('sha256');
 hash.update('[');
 for(let index=0;index<count;index++){
  if(index)hash.update(',');
  hash.update(JSON.stringify(events[index])??'null');
 }
 return hash.update(']').digest('hex');
}
export function pendingUpdate(home,installation){
 try{home=fs.realpathSync(home);installation=fs.realpathSync(installation);const root=path.join(path.dirname(home),'Proteus Updates',digest(home+'\0'+installation).slice(0,24)),reference=JSON.parse(fs.readFileSync(path.join(root,'current.json'),'utf8'));if(path.dirname(path.dirname(reference.file))!==path.join(root,'jobs'))throw Error('Invalid update owner.');const job=readJob(reference.file);return !terminal.has(job.phase)&&!['prepared','waiting-for-idle'].includes(job.phase)?reference.file:null;}catch(error){if(error.code==='ENOENT')return null;throw error;}
}
const processAlive=pid=>{if(!Number.isSafeInteger(pid)||pid<1)return false;try{process.kill(pid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}};
export class Updates {
 constructor(service,{installation,browserHome,packaged=false,freshHome=false,quit=()=>{},blockers=()=>[],endTerminals,inspect=inspectPackage,test,launchHelper,platform=process.platform}={}){
  Object.assign(this,{service,installation,browserHome,packaged,quit,blockers,endTerminals,inspect,test,launchHelper,platform});
  this.releaseClient=service.releaseClient||new DesktopReleaseFeed();
  this.ownerHome=fs.realpathSync(service.home);if(installation)this.installation=fs.realpathSync(installation);if(browserHome&&fs.existsSync(browserHome))this.browserHome=fs.realpathSync(browserHome);
  this.root=path.join(path.dirname(this.ownerHome),'Proteus Updates',digest(this.ownerHome+'\0'+(this.installation||'source')).slice(0,24));this.pointer=path.join(this.root,'current.json');this.policyFile=path.join(this.root,'recovery-policy.json');
  this.sessionId=randomUUID();this.busy=false;
  if(packaged)this.managed=new ManagedUpdates(this);
  if(freshHome&&packaged&&platform==='win32')try{
   require('../../../desktop/updates/windows-installation.cjs').verifyRegistration(this.installation,this.inspect(this.installation).version);
   initializeFreshRecovery(this.policyFile,{home:this.ownerHome,installation:this.installation});
  }catch(error){this.error=error.message;}
  service.engine.updateGuard=input=>this.newInput(input);
  const file=process.env.PROTEUS_UPDATE_JOB;
  if(file&&this.owns(file)){const job=readJob(file);if(!terminal.has(job.phase)){this.file=file;service.engine.updateBarrier=true;}}
  if(!this.file)try{const ref=JSON.parse(fs.readFileSync(this.pointer,'utf8'));if(this.owns(ref.file))this.file=ref.file;}catch(error){if(error.code!=='ENOENT')this.error='The saved update reference needs inspection; it was preserved.';}
  if(this.file){const job=this.job();if(!terminal.has(job.phase)&&!['prepared','waiting-for-idle'].includes(job.phase))service.engine.updateBarrier=true;}
  this.timer=setInterval(()=>void this.advance().catch(error=>{this.error=error.message;this.service.notify?.();}),1000);this.timer.unref?.();
 }
 owns(file){return typeof file==='string'&&path.isAbsolute(file)&&path.dirname(path.dirname(file))===path.join(this.root,'jobs')&&path.basename(file)==='job.json';}
 job(){return this.file?readJob(this.file):null;}
 packageWork(method,...args){
  if((this.packagePending||0)>=4)return Promise.reject(Error('Update inspection is busy. Wait for the current check to finish.'));
  this.packagePending=(this.packagePending||0)+1;
  const task=(this.packageQueue||Promise.resolve()).catch(()=>{}).then(async()=>{
   if(this.closed)throw Error('The updater is closing.');
   const operation=this.packageOperation={id:randomUUID(),method,startedAt:new Date().toISOString()};
   try{return await packageOperation(method,...args);}finally{if(this.packageOperation===operation)this.packageOperation=null;}
  }).finally(()=>{this.packagePending--;});this.packageQueue=task;return task;
 }
 maintenanceReceipt(id){
  if(!/^[a-f0-9-]{36}$/i.test(id||''))throw Error('Choose an exact maintenance operation ID.');
  const file=path.join(this.root,'inspections',id+'.json');
  const info=fs.lstatSync(file);if(!info.isFile()||info.isSymbolicLink()||info.size>64*1024*1024)throw Error('Maintenance receipt is not a bounded ordinary file.');
  const receipt=JSON.parse(fs.readFileSync(file,'utf8'));
  if(receipt.id!==id||receipt.kind!=='maintenance')throw Error('Maintenance receipt identity mismatch.');
  return {...receipt,...(receipt.state==='running'&&this.maintenanceOperation?.id!==id?{state:'interrupted',error:'The owner stopped before inspection completed. Start a new read-only inspection with a new operation ID.'}:{})};
 }
 startMaintenance(id){
  if(!this.packaged)throw Error('Maintenance requires an installed desktop app.');
  if(!/^[a-f0-9-]{36}$/i.test(id||''))throw Error('Use a stable maintenance operation ID.');
  const directory=path.join(this.root,'inspections'),file=path.join(directory,id+'.json');
  if(fs.existsSync(file))return this.maintenanceReceipt(id);
  if(this.busy||this.downloading)throw Error('Another update operation is running. Inspect status before starting maintenance.');
  ensurePrivateHome(directory);
  const receipt={schemaVersion:1,id,kind:'maintenance',state:'running',startedAt:new Date().toISOString()};atomicJSON(file,receipt);
  this.busy=true;this.maintenanceOperation=receipt;
  this.maintenanceTask=this.packageWork('maintenancePlan',this.root,{home:this.ownerHome,installation:this.installation,browserHome:this.browserHome,platform:this.platform})
   .then(result=>atomicJSON(file,{...receipt,state:'complete',completedAt:new Date().toISOString(),result}))
   .catch(error=>atomicJSON(file,{...receipt,state:'failed',completedAt:new Date().toISOString(),error:error.message}))
   .finally(()=>{this.busy=false;this.maintenanceOperation=null;this.service.notify?.();});
  this.maintenanceTask.catch(()=>{});return receipt;
 }
 inspectAsync(bundle){return this.inspect===inspectPackage?this.packageWork('inspectPackage',bundle,{platform:this.platform}):Promise.resolve().then(()=>this.inspect(bundle));}
 refreshIdentity(){if(this.runningIdentity)return Promise.resolve(this.runningIdentity);if(this.identityPending)return this.identityPending;this.identityPending=this.inspectAsync(this.installation).then(value=>{this.runningIdentity=value;this.service.notify?.();return value;}).catch(error=>{this.error=error.message;throw error;}).finally(()=>{this.identityPending=null;});return this.identityPending;}
 identity(){let packaged=this.runningIdentity;try{if(this.packaged&&!packaged){if(this.inspect!==inspectPackage)packaged=this.runningIdentity=this.inspect(this.installation);else if(!this.identityPending&&!this.closed&&!this.error)void this.refreshIdentity().catch(()=>{});}}catch(error){this.error=error.message;}return {protocol:1,sessionId:this.sessionId,platform:this.platform,arch:process.arch,pid:process.pid,packaged:this.packaged,installation:this.installation||null,home:this.ownerHome,buildRevision:packaged?.buildRevision||(this.packaged?'checking':'source'),sourceFingerprint:packaged?.sourceFingerprint||null,identityPending:!!this.identityPending,barrier:this.service.engine.updateBarrier===true,capabilities:{prepare:this.packaged&&['darwin','linux','win32'].includes(this.platform),compatibleRollback:!!packaged}};}
 navigationStatus(job){
  if(!job)return null;
  if(this.navigationVerificationJobId===job.id)return this.navigationVerification||null;
  const file=path.join(path.dirname(job.file),'navigation-verification.json');
  try{
   const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>16*1024*1024)return null;
   const row=JSON.parse(fs.readFileSync(file,'utf8'));
   if(row.schemaVersion!==1||row.jobId!==job.id||row.preservationHash!==job.preservationHash||!row.expectedInventory||!row.foundInventory)return null;
   this.navigationVerification=navigationComparison(row.expectedInventory,row.foundInventory);this.navigationVerificationJobId=job.id;
   return this.navigationVerification;
  }catch{return null;}
 }
 status(){
  let job,resolution,recoveryCleanup;try{job=this.job();if(job?.phase==='attention')resolution=require('../../../desktop/updates/attention-reconciliation.cjs').readAttentionResolution(job);if(job)recoveryCleanup=require('../../../desktop/updates/update-retirement.cjs').status(job);}catch(error){this.error=error.message;}
  const idle=job&&['prepared','waiting-for-idle'].includes(job.phase)?this.idleStatus(job):null;
  return {identity:this.identity(),navigationVerification:this.navigationStatus(job),operation:{busy:!!(this.busy||this.downloading||this.packagePending),inspection:this.packageOperation||null,queuedInspections:Math.max(0,(this.packagePending||0)-(this.packageOperation?1:0)),maintenance:this.maintenanceOperation||null,helperReadiness:this.helperReadiness||null},browserActivity:this.service.browserUpdateActivity?.()||[],error:this.error||null,download:this.download||null,job:job?{id:job.id,revision:job.revision,phase:job.phase,handoffReady:job.phase==='prepared'&&(!job.runId||!!job.checkpoint),verificationProgress:job.verificationProgress||null,runId:job.runId,version:job.candidate?.version,buildRevision:job.candidate?.buildRevision,outcome:job.outcome||null,error:job.error||job.preInstallFailure?.error||job.failureHistory?.at(-1)?.error||null,failureHistory:job.failureHistory||[],blocker:['complete','cancelled'].includes(job.phase)||resolution?null:job.phase==='waiting-for-idle'?(idle.blockers.map(updateBlockerText).join('; ')||'Waiting for the final idle check.'):job.blocker||null,idle,health:job.health?{verified:true,at:job.health.at}:null,recoveryCleanup:recoveryCleanup||null,ordinaryWorkResumedAt:job.ordinaryWorkResumedAt||null,attentionResolution:resolution?{at:resolution.at,receiptHash:resolution.receiptHash,originalError:resolution.originalError,continuationReplayed:false}:null,continuation:job.continuation||null,freeSpaceChange:job.freeSpaceAfter===undefined?null:job.freeSpaceAfter-job.freeSpaceBefore}:null};
 }
 readRecoveryPolicy(){try{return recoveryPolicy(this.policyFile,{home:this.ownerHome,installation:this.installation});}catch(error){if(error.code==='ENOENT')throw Error('The installer must inventory this installation’s existing recovery generations before supervised restart. See the Updates recovery setup instructions.');throw error;}}
 context(run){return digest(JSON.stringify({provider:run.schedule.provider,providerSessionId:run.providerSessionId,workspace:run.schedule.workspace,context:run.schedule.context,permissions:run.schedule.permissions,chatPermissionRevision:run.chatPermissionRevision,model:run.schedule.model,effort:run.schedule.reasoningEffort}));}
 claudeAuthentication(){
  const status=this.service.claudeSetupToken?.status();
  return status?.supported?{mode:status.mode}:undefined;
 }
 verifyClaudeAuthentication(saved){
  if(saved&&this.claudeAuthentication()?.mode!==saved.mode)throw Error('The saved Claude authentication mode changed during restart.');
 }
 preservation(){
  const runs=this.service.engine.listRuns().map(run=>{const events=run.events;return {id:run.id,eventCount:events.length,eventHash:hashEvents(events),contextHash:this.context(run)};});
  const navigation=captureNavigation(this.service);
  const receipt={schemaVersion:1,at:new Date().toISOString(),runs,claudeAuthentication:this.claudeAuthentication(),...(navigation?{navigation}:{})},file=path.join(path.dirname(this.file),'preservation.json');
  atomicJSON(file,receipt);return digest(fs.readFileSync(file));
 }
 preservationReceipt(job){
  const file=path.join(path.dirname(job.file),'preservation.json');
  if(!job.preservationHash||fs.statSync(file).size>16*1024*1024||digest(fs.readFileSync(file))!==job.preservationHash)throw Error('The pre-restart chat preservation receipt is unavailable or changed.');
  const info=fs.lstatSync(file);if(!info.isFile()||info.isSymbolicLink())throw Error('Preservation receipt must be an ordinary file.');
  const receipt=JSON.parse(fs.readFileSync(file,'utf8'));
  if(receipt.schemaVersion!==1||!Array.isArray(receipt.runs))throw Error('The pre-restart chat preservation receipt is invalid.');
  return receipt;
 }
 preservedRun(row){const run=this.service.engine.runs.get(row.id),events=run?.events;if(!events||events.length<row.eventCount||this.context(run)!==row.contextHash)throw Error('A pre-restart chat, event history or effective configuration changed. Preserve the recovery data for inspection.');return events;}
 preservedNavigation(job,receipt){
  const found=receipt.navigation?captureNavigation(this.service):null;
  if(receipt.navigation){
   const boot=job.outcome==='rollback'?'rollback':'candidate';
   const comparison=navigationComparison(receipt.navigation,found),identity=digest(JSON.stringify([job.id,boot,receipt.navigation,found]));
   if(this.navigationVerificationHash!==identity){
    const directory=path.dirname(job.file);
    const snapshot={schemaVersion:1,at:new Date().toISOString(),jobId:job.id,boot,sessionId:this.sessionId,preservationHash:job.preservationHash,comparison,expectedInventory:receipt.navigation,foundInventory:found};
    // The fallback boots against the same home. Keep the candidate's evidence
    // available even after the fallback writes its own comparison.
    atomicJSON(path.join(directory,`navigation-verification-${boot}.json`),snapshot);
    atomicJSON(path.join(directory,'navigation-verification.json'),snapshot);
    this.navigationVerificationHash=identity;
   }
   this.navigationVerification=comparison;this.navigationVerificationJobId=job.id;
  }
  return {runs:receipt.runs.length,events:receipt.runs.reduce((sum,row)=>sum+row.eventCount,0),...(receipt.navigation?{navigation:verifyNavigation(receipt.navigation,found)}:{})};
 }
 verifyPreservation(job){
  const receipt=this.preservationReceipt(job);
  this.verifyClaudeAuthentication(receipt.claudeAuthentication);
  for(const row of receipt.runs){const events=this.preservedRun(row);if(hashEvents(events,row.eventCount)!==row.eventHash)throw Error('A pre-restart chat, event history or effective configuration changed. Preserve the recovery data for inspection.');}
  return this.preservedNavigation(job,receipt);
 }
 // Recovery verification reads every chat history; after a restart most are paged out and
 // each read parses its whole file (gigabytes on a large owner). Check cheap navigation
 // first so a real mismatch fails fast, then load and hash one chat at a time, yielding
 // between slices so the desktop main thread keeps serving windows and pages. Concurrent
 // helper requests join one in-flight check; every new request still rehashes.
 async verifyPreservationAsync(job){
  const receipt=this.preservationReceipt(job),key=job.id+'\0'+job.preservationHash;
  const claudeAuthentication=receipt.claudeAuthentication;
  this.verifyClaudeAuthentication(claudeAuthentication);
  if(claudeAuthentication?.credentialPresent){
   const {credentialState}=await this.service.claudeSetupToken.credentialStatus();
   if(credentialState==='missing')throw Error('The saved Claude setup token item is missing from the login Keychain after restart.');
  }
  this.preservedNavigation(job,receipt);
  if(this.preservedHistoryCheck?.key!==key){
   const promise=(async()=>{for(const row of receipt.runs){await yieldToEventLoop();const events=this.preservedRun(row);if(await hashEventsAsync(events,row.eventCount)!==row.eventHash)throw Error('A pre-restart chat, event history or effective configuration changed. Preserve the recovery data for inspection.');}})();
   this.preservedHistoryCheck={key,promise};
   promise.catch(()=>{}).finally(()=>{if(this.preservedHistoryCheck?.promise===promise)this.preservedHistoryCheck=null;});
  }
  await this.preservedHistoryCheck.promise;
  return this.preservedNavigation(job,receipt);
 }
 // Same receipt as preservation(), built without blocking the main thread for minutes.
 // Navigation is captured last, immediately before the synchronous stopping write.
 async preservationAsync(){
  const runs=[];
  for(const run of this.service.engine.listRuns()){await yieldToEventLoop();const events=run.events;runs.push({id:run.id,eventCount:events.length,eventHash:await hashEventsAsync(events),contextHash:this.context(run)});}
  const claudeAuthentication=this.claudeAuthentication();
  if(claudeAuthentication?.mode==='setup-token'){
   const {credentialState}=await this.service.claudeSetupToken.credentialStatus();
   if(credentialState==='present')claudeAuthentication.credentialPresent=true;
  }
  const navigation=captureNavigation(this.service);
  const receipt={schemaVersion:1,at:new Date().toISOString(),runs,claudeAuthentication,...(navigation?{navigation}:{})},file=path.join(path.dirname(this.file),'preservation.json');
  atomicJSON(file,receipt);return digest(fs.readFileSync(file));
 }
 async handle(value={},runId){
  if(value.action?.startsWith('rollout-')){
   if(!this.managed)throw Error('Managed updates require an installed desktop.');
   return this.managed.controller(value,runId);
  }
  if(value.action==='status'||value.action==='identity'||!value.action)return this.status();
  if(['review-navigation','retry-navigation','decide-navigation'].includes(value.action)){
   if(value.hostId&&value.hostId!==this.service.remote?.identity().hostId)return controllerNavigationReview(this.service,value,runId);
   return updateNavigationReview(this,value,runId);
  }
  if(this.navigationBusy&&['cancel','handoff'].includes(value.action))throw Error('Wait for the current navigation decision before changing the staged update.');
  if(value.action==='maintenance-status')return this.maintenanceReceipt(value.id);
  if(value.action==='maintenance'&&value.operationId)return this.startMaintenance(value.operationId);
  if(value.action==='transfer-prepare-receive'){
   const remote=this.service.remote;
   if(!this.packaged||!remote?.releaseTransfers||!Array.isArray(remote.config?.devices))throw Error('Prepare receive tickets on the installed owning desktop.');
   const {prepareOwnerReceive}=await import('./release-transfer.js');
   return prepareOwnerReceive(remote.releaseTransfers(),remote.config.devices,value);
  }
  if(['transfer-start','transfer-status'].includes(value.action)){
   if(!this.service.peers||!this.service.remote?.releaseTransfers)throw Error('Use the controlling desktop with a prepared release ticket.');
   return this.service.remote.releaseTransfers().coordinate(this.service.peers,value);
  }
  if(value.action==='build-connection')return require('../../../desktop/updates/windows-builder.cjs').buildConnection(this.root,value);
  if(value.action==='build-status')return require('../../../desktop/updates/windows-builder.cjs').buildStatus(this.root);
  if(value.action==='cancel-build')return require('../../../desktop/updates/windows-builder.cjs').cancelBuild(this.root,value);
  if(value.action==='build-release'){
   const selected=await this.resolveRelease(value);if(selected.resolution==='published')return selected;
   if(!this.packaged||this.platform!=='win32')throw Error('Source builds require the designated installed Windows owner.');
   return require('../../../desktop/updates/windows-builder.cjs').startBuild(this.root,value);
  }
  if(value.action==='storage')return this.packageWork('inventoryStorage',this.root,{home:this.ownerHome,installation:this.installation});
  if(value.action==='restore-recovery-copy'){
   if(!this.packaged||this.busy||this.downloading)throw Error('Restore a recovery copy from an idle installed owner.');
   if(!/^[0-9a-f-]{36}$/i.test(value.operationId||''))throw Error('Use a stable recovery copy operation ID.');
   const row=this.readRecoveryPolicy().generations.find(generation=>generation.id===value.id);
   if(!row)throw Error('Choose an exact verified recovery generation from maintenance.');
   const root=path.join(this.root,'restored-recoveries');
   ensurePrivateHome(root);
   const destination=path.join(root,value.operationId),receiptFile=destination+'.json';
   if(fs.existsSync(receiptFile)){
    const receipt=JSON.parse(fs.readFileSync(receiptFile,'utf8'));
    if(receipt.recoveryId!==row.id)throw Error('This restoration operation belongs to another generation.');
    return receipt;
   }
   this.busy=true;
   try{
    const result=await this.packageWork('extractVerifiedRecovery',row,destination,{home:this.ownerHome,installation:this.installation,browserHome:this.browserHome,platform:this.platform,updates:this.root});
    const receipt={operationId:value.operationId,recoveryId:row.id,...result};
    atomicJSON(receiptFile,receipt);
    return receipt;
   }finally{this.busy=false;}
  }
  if(value.action==='reconciliation'||value.action==='reconcile'){
   if(!this.packaged||this.busy||this.downloading)throw Error('Reconciliation requires an idle installed updater.');
   if(!/^[-a-f0-9]{36}$/.test(value.id||''))throw Error('Choose one exact attention job.');
   const file=path.join(this.root,'jobs',value.id,'job.json'),job=readJob(file);
   if(!this.owns(file)||job.id!==value.id||job.home!==this.ownerHome||job.installation!==this.installation||job.revision!==value.expectedRevision)throw Error('The update changed. Refresh its status before reconciliation.');
   if(runId&&job.runId!==runId)throw Error('Reconcile this update from its original chat.');
   this.busy=true;
   try{return await this.packageWork(value.action==='reconciliation'?'attentionPlan':'reconcileAttention',this.root,{home:this.ownerHome,installation:this.installation,browserHome:this.browserHome,platform:this.platform,id:job.id,expectedRevision:job.revision,planDigest:value.planDigest});}
   finally{this.busy=false;}
  }
  if(value.action==='maintenance'||value.action==='maintain'){
   if(!this.packaged)throw Error('Maintenance requires an installed desktop app.');
   if(this.busy||this.downloading)throw Error('Another update operation is running.');
   this.busy=true;
   try{return await this.packageWork(value.action==='maintenance'?'maintenancePlan':'applyMaintenance',this.root,{home:this.ownerHome,installation:this.installation,browserHome:this.browserHome,platform:this.platform,planDigest:value.planDigest});}
   finally{this.busy=false;}
  }
  if(value.action==='inspect'){if(!this.packaged||!path.isAbsolute(value.candidate||''))throw Error('Choose a packaged candidate from the desktop app.');const candidate=await this.inspectAsync(value.candidate);return {candidate:{version:candidate.version,buildRevision:candidate.buildRevision,sourceFingerprint:candidate.sourceFingerprint,hash:candidate.hash,signing:candidate.signing}};}
  if(value.action==='releases')return this.releases(value.channel);
  if(value.action==='resolve-release')return this.resolveRelease(value);
  if(value.action==='stage-release'||value.action==='import-release')return this.stageRelease(value,runId);
  if(value.action==='prepare')return this.prepare(value,runId);
  const job=this.job();if(!job||job.id!==value.id||job.revision!==value.expectedRevision)throw Error('The update changed. Refresh its status before continuing.');
  if(value.action==='end-blocking-terminals'){
   if(runId||!this.endTerminals||!['prepared','waiting-for-idle'].includes(job.phase))throw Error('Review and end blocking shells from the local Updates screen or update chat.');
   const ended=await this.endTerminals(value.terminalIds);
   this.service.notify?.();
   return {ended,status:this.status()};
  }
  if(runId&&job.runId&&job.runId!==runId)throw Error('This update belongs to its original chat.');
  if(value.action==='resume-work'){
   if(runId||job.phase!=='attention')throw Error('Resume ordinary work from the desktop Updates recovery screen.');
   const current=await this.inspectAsync(this.installation);
   if(![job.previous.hash,job.candidate.hash].includes(current.hash)||(this.service.windowCount?.()||0)<1||this.service.updateUIHealth&&!await this.service.updateUIHealth())throw Error('The current app has not passed runtime/UI identity verification. Preserve the recovery journal for repair.');
   writeJob(this.file,{ordinaryWorkResumedAt:new Date().toISOString()});this.service.engine.updateBarrier=false;void this.service.engine.drain();return this.status();
  }
  if(value.action==='cancel'){
   if(this.busy)throw Error('Another update check is running. Wait for it to finish before cancellation.');
   if(!['prepared','waiting-for-idle'].includes(job.phase))throw Error('The update has passed its idle barrier. Inspect its recovery status.');
   this.busy=true;try{writeJob(this.file,{phase:'cancelled',blocker:null});this.service.engine.updateBarrier=false;void this.service.engine.drain();await this.packageWork('retireStaging',this.file);return this.status();}finally{this.busy=false;}
  }
  if(value.action==='handoff')this.readRecoveryPolicy();
  if(value.action!=='handoff'||job.phase!=='prepared')throw Error('Prepare and test a candidate before handing off.');
  const id=runId||value.runId||job.runId,run=id?this.service.engine.getRun(id):null;
  if(run&&(run.archivedAt||run.trigger!=='chat'||run.schedule.provider==='local-process'))throw Error('Choose an existing unarchived provider chat.');
  const checkpoint=value.checkpoint??(!runId?job.checkpoint:undefined);
  if(run&&(typeof checkpoint!=='string'||!checkpoint.trim()||checkpoint.length>12000))throw Error('Record completed work and remaining verification before restarting.');
  if(value.checkpoint!==undefined&&(typeof value.checkpoint!=='string'||value.checkpoint.length>12000))throw Error('The update checkpoint is too long or invalid.');
  writeJob(this.file,{phase:'waiting-for-idle',checkpointReviewRequired:false,runId:run?.id||null,provider:run?.schedule.provider||null,providerSessionId:run?.providerSessionId||null,contextHash:run?this.context(run):null,eventCount:run?.events.length||0,checkpoint:checkpoint?.trim()||'Operator-triggered Engine Room update.',authorization:{source:runId?'authorized updating chat':'desktop Updates handoff',at:new Date().toISOString()},blocker:'Waiting for all active work to finish.'});
  this.service.notify?.();return this.status();
 }
 releaseDirectories(){
  if(this.platform==='win32'){ensurePrivateHome(path.dirname(this.root));ensurePrivateHome(this.root);}
  const downloads=path.join(this.root,'downloads');fs.mkdirSync(downloads,{recursive:true,mode:0o700});
  // The owner lock serializes this data home. A prior process may have stopped
  // mid-download; these disposable copies never contain a recovery generation.
  for(const entry of fs.readdirSync(downloads,{withFileTypes:true})){
   if(!/^[-a-f0-9]{36}$/.test(entry.name)||!entry.isDirectory()||entry.isSymbolicLink())throw Error('An unexpected download staging entry needs inspection.');
   fs.rmSync(path.join(downloads,entry.name),{recursive:true,force:true});
  }
 }
 async releases(channel='stable'){
  if(!this.packaged)throw Error('Install the desktop app to check published releases.');
  const target={channel,platform:this.platform,arch:process.arch},catalog=this.releaseClient.catalog?await this.releaseClient.catalog(target):{releases:await this.releaseClient.releases(target)};
  const releases=catalog.releases.map(envelope=>{const release=verifyRelease(envelope,{channel,platform:this.platform});return {...release,manifestDigest:digest(JSON.stringify(envelope))};});
  if(catalog.publication&&(catalog.publication.availableVersion===null?releases.length!==0:releases.length!==1||releases[0].version!==catalog.publication.availableVersion||releases[0].version===catalog.publication.version))throw Error('The pending publication differs from its signed available package.');
  return {releases,...(catalog.publication?{publication:catalog.publication}:{})};
 }
 async resolveRelease(value){
  if(!/^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/.test(value.version||'')||value.sourceFingerprint!==undefined&&!/^[a-f0-9]{64}$/.test(value.sourceFingerprint)||value.sourceCommit!==undefined&&!/^[a-f0-9]{40,64}$/.test(value.sourceCommit))throw Error('Specify the requested version and, when known, exact source fingerprint or commit.');
  const {releases}=await this.releases(value.channel),matches=releases.filter(row=>row.version===value.version&&(!value.sourceFingerprint||row.sourceFingerprint===value.sourceFingerprint)&&(!value.sourceCommit||row.sourceCommit===value.sourceCommit));
  if(matches.length>1)throw Error('More than one release matches. Select an exact source fingerprint or release ID.');
  return {resolution:matches.length?'published':'build-required',platform:this.platform,arch:process.arch,requested:{version:value.version,sourceFingerprint:value.sourceFingerprint||null,sourceCommit:value.sourceCommit||null},release:matches[0]||null,note:matches.length?'Reuse the signed published release.':'Only the designated builder for this OS/architecture builds a missing release. Consumer machines wait for its signed publication on downloads.proteus.example. A failed catalog request is never treated as a missing release.'};
 }
 async stageRelease(value,runId,managed){
  const session=runId&&this.service.engine.getRun(runId).schedule.updateSession;
  if(session?.managedOperationId){
   const receipt=this.managed?.request(session.managedOperationId);
   if(!receipt||receipt.pin.releaseId!==value.releaseId||receipt.pin.manifestDigest!==value.manifestDigest)throw Error('This recovery chat is bound to its original signed release.');
   this.managed.grant(receipt.peerId);
   managed={operationId:receipt.operationId,peerId:receipt.peerId,approvalDigest:receipt.approvalDigest};
  }
  if(this.busy||this.downloading)throw Error('Another update check is running.');
  if(!this.packaged)throw Error('Install the desktop app before staging a published release.');
  if(this.job()&&!terminal.has(this.job().phase))throw Error('Finish or cancel the current update first.');
  this.downloading=true;let directory,prepared;
  try{
   const release=await this.selectedRelease(value);this.releaseDirectories();
   spaceBudget([{directory:this.root,bytes:release.artifact.bytes+release.artifact.unpackedBytes}]);
   directory=path.join(this.root,'downloads',randomUUID());fs.mkdirSync(directory,{mode:0o700});
   const archive=path.join(directory,'release.tar.gz');this.download={phase:'downloading',version:release.version,buildRevision:release.buildRevision};this.service.notify?.();
   if(value.action==='import-release')fs.copyFileSync(path.join(path.dirname(value.manifest),release.artifact.filename),archive,fs.constants.COPYFILE_EXCL);
   else await this.releaseClient.downloadRelease(release,archive);
   this.download={...this.download,phase:'verifying'};this.service.notify?.();
   const candidate=await extractRelease(archive,path.join(directory,'application'),release);
   this.downloading=false;this.download={...this.download,phase:'testing'};
   prepared=await this.prepare({candidate:candidate.bundle,sourceFingerprint:release.sourceFingerprint},runId,release,managed,directory);
   return prepared;
  }catch(error){this.error=error.message;throw error;}
  finally{this.downloading=false;this.download=null;if(directory)fs.rmSync(directory,{recursive:true,force:true});this.service.notify?.();}
 }
 async selectedRelease(value){
  const channel=value.channel||'stable';let envelope;
  if(value.action==='import-release'){
   if(!path.isAbsolute(value.manifest||''))throw Error('Choose an offline signed release manifest.');
   const stat=fs.lstatSync(value.manifest);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>128*1024)throw Error('The offline release manifest is invalid.');
   try{envelope=JSON.parse(fs.readFileSync(value.manifest,'utf8'));}
   catch{throw Error('The selected release manifest is not valid JSON. Choose the signed release.json file. No update was started.');}
  }else{
   const envelopes=await this.releaseClient.releases({channel,platform:this.platform,arch:process.arch});
   envelope=envelopes.find(item=>verifyRelease(item,{channel,platform:this.platform}).id===value.releaseId);
   if(!envelope||digest(JSON.stringify(envelope))!==value.manifestDigest)throw Error('The selected release changed. Check available releases again.');
  }
  return verifyRelease(envelope,{channel,platform:this.platform});
 }
 async prepare(value,runId,release=null,managed=null,downloadDirectory=null){
  if(this.busy||this.downloading)throw Error('Another update check is running.');
  if(!this.packaged||!['darwin','linux','win32'].includes(this.platform))throw Error('Supervised updates require a packaged desktop installation. Source checkouts keep their normal build workflow.');
  const previousJob=this.job();if(previousJob&&!terminal.has(previousJob.phase))throw Error('Finish or cancel the current update before preparing another.');
  if(typeof value.candidate!=='string'||!path.isAbsolute(value.candidate)||!/^[a-f0-9]{64}$/.test(value.sourceFingerprint||''))throw Error('Choose an exact packaged candidate and its tested source fingerprint.');
  this.busy=true;let preparing,persisted=false;
  try{
   await this.packageWork('inventoryStorage',this.root,{home:this.ownerHome,installation:this.installation,retire:true});
   const previous=await this.inspectAsync(this.installation),candidate=await this.inspectAsync(value.candidate);this.runningIdentity=previous;compatible(previous,candidate);if(candidate.sourceFingerprint!==value.sourceFingerprint)throw Error('The candidate differs from the requested source fingerprint.');
   if(this.platform==='win32'){if(!release||!previous.installer||!candidate.installer)throw Error('Choose a signed Windows release with its registered installer.');require('../../../desktop/updates/windows-installation.cjs').verifyRegistration(this.installation,previous.version);}
   if(candidate.bundle===previous.bundle||candidate.bundle.startsWith(previous.bundle+path.sep))throw Error('Stage the candidate outside the running installation.');
   if(this.platform==='win32'){ensurePrivateHome(path.dirname(this.root));ensurePrivateHome(this.root);}
   if(!downloadDirectory)spaceBudget([{directory:this.root,bytes:candidate.bytes}]);
   const id=randomUUID(),directory=path.join(this.root,'jobs',id),staged=path.join(directory,'candidate',path.basename(candidate.bundle));fs.mkdirSync(directory,{recursive:true,mode:0o700});preparing=directory;
   if(downloadDirectory){
    if(path.dirname(downloadDirectory)!==path.join(this.root,'downloads')||!candidate.bundle.startsWith(downloadDirectory+path.sep))throw Error('The signed application escaped its download directory.');
    fs.mkdirSync(path.dirname(staged),{mode:0o700});fs.renameSync(candidate.bundle,staged);
   }else await this.packageWork('copyTree',candidate.bundle,staged);
   const copy=await this.inspectAsync(staged);if(copy.hash!==candidate.hash||this.platform==='win32'&&copy.installationHash!==candidate.installationHash)throw Error('The private candidate copy changed.');
   const acceptance=await (this.test?this.test(copy):require('../../../desktop/updates/update-helper.cjs').smoke(copy));
   if(acceptance.passed!==true||acceptance.hash!==copy.hash)throw Error('The exact candidate has no passing isolated acceptance receipt.');
   const file=path.join(directory,'job.json'),job={schemaVersion:1,platform:this.platform,id,file,revision:1,phase:'prepared',createdAt:new Date().toISOString(),home:fs.realpathSync(this.service.home),browserHome:this.browserHome,installation:previous.bundle,previous,candidate:copy,acceptance,release,runId:runId||null,secret:randomBytes(32).toString('hex'),continuationId:'update_'+id.replaceAll('-',''),recoveryRoot:path.join(this.root,'recoveries'),recoveryPolicy:this.policyFile,recoveryCachePolicy:1};
   if(managed)job.managed=managed;
   atomicJSON(file,job);atomicJSON(this.pointer,{schemaVersion:1,file});this.file=file;persisted=true;this.error=null;this.service.notify?.();return this.status();
  }finally{if(preparing&&!persisted)await fs.promises.rm(preparing,{recursive:true,force:true});this.busy=false;}
 }
 newInput({runId,source}={}){
  if(this.delivering)return;
  const job=this.job();if(!job||terminal.has(job.phase)||job.phase==='prepared')return;
  // Status from another task is data rather than a new human instruction.
  // Its work still blocks idle through waiting(); input into the updating chat
  // itself continues to require a fresh checkpoint, regardless of provenance.
  if(source===taskFeedbackDelivery&&runId&&runId!==job.runId)return;
  if(job.phase==='waiting-for-idle'){
   if(job.managed&&!job.runId)return;
   writeJob(this.file,{phase:'prepared',checkpointReviewRequired:true,blocker:'New user input arrived. Review the checkpoint and hand off again.'});this.service.engine.updateBarrier=false;return;
  }
  // During verified restart, Engine persists queued input behind the barrier.
  // Recovery appends its single continuation after those messages.
 }
 idleStatus(job){
  if(!['prepared','waiting-for-idle'].includes(job.phase))return null;
  const checkpointReviewRequired=job.checkpointReviewRequired===true||job.phase==='prepared'&&job.blocker==='New user input arrived. Review the checkpoint and hand off again.';
  if(job.phase==='prepared'&&!checkpointReviewRequired)return null;
  const blockers=this.idleBlockers(job);
  return {checkedAt:new Date().toISOString(),checkpointReviewRequired,blockers,nextStep:checkpointReviewRequired?'New input reset the handoff to prepared. Review the saved checkpoint and hand off this same job again with its current revision. Ending a turn alone will not restart this prepared update.':blockers.length?'The update waits for every listed item. Existing work has not been cancelled.':'No active blockers. The supervisor will repeat its idle checks before restarting.'};
 }
 idleBlockers(job){
  const building=this.platform==='win32'?require('../../../desktop/updates/windows-builder.cjs').buildStatus(this.root):null;
  return updateIdleBlockers(this.service.engine,job,this.blockers(),building);
 }
 waiting(job){return this.idleBlockers(job).map(updateBlockerText);}
 async advance(){
  if(this.busy||!this.file)return;const job=this.job();
  if(job.managed&&!job.runId&&!job.managedHandoff&&job.phase==='prepared'){
   try{
    this.managed.grant(job.managed.peerId);
    await this.handle({action:'handoff',id:job.id,expectedRevision:job.revision,checkpoint:'Owner-managed signed update. Verify runtime, saved navigation and chat history before releasing the desktop.'});
   }catch(error){writeJob(this.file,{managedHandoff:'attention',blocker:error.message});this.service.notify?.();}
   return;
  }
  if(['complete','cancelled'].includes(job.phase)){
   if(job.phase==='complete'&&job.recovery&&!job.failedBeforeReplacement)require('../../../desktop/updates/update-helper.cjs').retainGeneration(job);
   if(this.retiredStagingId!==job.id){
    this.busy=true;try{const result=await this.packageWork('retireStaging',job.file);if(result.eligible)this.retiredStagingId=job.id;}finally{this.busy=false;}
   }
   if(job.managed&&job.phase==='complete'&&job.outcome==='updated'&&job.health?.verified&&!job.recoveryCompression){
    this.busy=true;
    try{
     const result=await this.packageWork('compressPreviousRecovery',this.job());
     writeJob(this.file,{recoveryCompression:result});
    }catch(error){writeJob(this.file,{recoveryCompression:{state:'attention',reason:error.message}});}
    finally{this.busy=false;this.service.notify?.();}
   }
   return;
  }
  if(['backing-up','installing','verifying','recovering','awaiting-chat-resume'].includes(job.phase)){if(!processAlive(job.helperPid)&&!this.restartedHelper){this.busy=true;try{await this.inspectAsync(job.candidate.bundle);this.restartedHelper=true;this.spawnHelper(job);}finally{this.busy=false;}}return;}
  if(job.phase!=='waiting-for-idle')return;
  if(job.managed&&!job.runId){
   try{this.managed.grant(job.managed.peerId);}
   catch(error){writeJob(this.file,{phase:'prepared',managedHandoff:'attention',blocker:error.message});this.service.notify?.();return;}
  }
  const blockers=this.waiting(job);if(blockers.length){const blocker=blockers.join('; ');if(job.blocker!==blocker)writeJob(this.file,{blocker});return;}
  const run=job.runId?this.service.engine.getRun(job.runId):null;if(run?.events.slice(job.eventCount).some(event=>event.role==='user'))return this.newInput();
  if(run&&(run.archivedAt||this.context(run)!==job.contextHash)){writeJob(this.file,{phase:'prepared',blocker:'The chat session or effective configuration changed. Review and hand off again.'});return;}
  this.busy=true;this.service.engine.updateBarrier=true;
  try{
   await this.service.engine.schedulerTick;
   if(this.job().phase!=='waiting-for-idle'||this.waiting(job).length){this.service.engine.updateBarrier=false;return;}
   // A renderer checkpoint can commit final tab descriptors and drafts. Finish
   // it before hashing preservation, then repeat the idle/revision checks. Quit
   // must never compare a pre-checkpoint inventory with post-checkpoint data.
   await this.service.prepareUpdateCheckpoint?.();
   if(this.job().phase!=='waiting-for-idle'||this.waiting(job).length){this.service.engine.updateBarrier=false;return;}
   // Build the preservation receipt behind the barrier before arming the helper, so the
   // helper waits only for arming and the stopping write, not for gigabytes of hashing.
   const preservationHash=await this.preservationAsync();
   if(this.job().phase!=='waiting-for-idle'||this.waiting(job).length){this.service.engine.updateBarrier=false;return;}
   // No await between the final idle check, durable handoff and graceful Quit.
   await this.spawnHelper(this.job(),true);
   if(this.job().phase!=='waiting-for-idle'||this.waiting(job).length){this.service.engine.updateBarrier=false;return;}
   // Preservation hashes every chat history and can take minutes on a large owner.
   // Never quit unless the armed helper is still waiting to install; otherwise the
   // application would close with nothing to replace or relaunch it.
   const armedHelper=this.job().helperPid;
   if(job.managed&&!job.runId)this.managed.grant(job.managed.peerId);
   if(armedHelper!==undefined&&!processAlive(armedHelper)){writeJob(this.file,{phase:'prepared',blocker:'The update helper stopped before shutdown. The installation is unchanged; hand off again.'});this.service.engine.updateBarrier=false;return;}
   writeJob(this.file,{phase:'stopping',ownerPid:process.pid,checkpointContext:run?this.context(run):null,stoppedEventCount:run?.events.length||0,preservationHash});this.quit();
  }catch(error){writeJob(this.file,{phase:'prepared',...(job.managed&&!job.runId?{managedHandoff:'attention'}:{}),blocker:error.message});this.service.engine.updateBarrier=false;throw error;}
  finally{this.busy=false;}
 }
 spawnHelper(job,arm=false){
  if(this.launchHelper)return this.launchHelper(job);
  const log=fs.openSync(path.join(path.dirname(job.file),'helper.log'),'a',0o600);
  const child=spawn(job.candidate.executable,[path.join(job.candidate.bundle,this.platform==='darwin'?'Contents/Resources/app':'resources/app','desktop/updates/update-helper.cjs'),arm?'arm':'supervise',job.file],{detached:true,cwd:path.dirname(job.file),stdio:['ignore',log,log,'ipc'],env:{...helperEnvironment(),...(arm?{PROTEUS_UPDATE_READINESS_PROGRESS:'1'}:{})}});fs.closeSync(log);child.unref();child.channel?.unref();
  if(!arm){child.on('error',error=>{this.error='The independent helper could not start: '+error.message;});return;}
  const started=Date.now(),budgetMs=15000;
  this.helperReadiness={jobId:job.id,state:'waiting',phase:'starting',startedAt:new Date(started).toISOString(),budgetMs,stages:[]};
  const report=(phase,state='waiting')=>{this.helperReadiness={...this.helperReadiness,phase,state,elapsedMs:Date.now()-started,observedAt:new Date().toISOString(),stages:[...this.helperReadiness.stages,{phase,elapsedMs:Date.now()-started}].slice(-8)};this.service.notify?.();};
  return new Promise((resolve,reject)=>{let settled=false;const timer=setTimeout(()=>{child.kill();finish(Error('The independent helper did not acknowledge readiness. Proteus stayed open.'),'timeout');},budgetMs);
   const finish=(error,phase=error?'failed':'ready')=>{if(settled)return;settled=true;clearTimeout(timer);child.removeListener('error',failed);child.removeListener('exit',exited);child.removeListener('message',ready);if(child.connected)child.disconnect();child.channel?.unref();report(phase,error?'failed':'ready');error?reject(error):resolve();};
   const failed=error=>finish(error),exited=()=>finish(Error('The independent helper exited before handoff. Proteus stayed open.'),'exited'),ready=message=>{
    if(message?.readiness?.jobId===job.id&&['journal-read','candidate-verification','candidate-verified'].includes(message.readiness.phase)){report(message.readiness.phase);return;}
    if(message?.ready===job.id)finish();else finish(Error('The helper acknowledged another job.'),'identity-mismatch');
   };child.once('error',failed);child.once('exit',exited);child.on('message',ready);
  });
 }

 async recovery(value){
  const job=this.job();if(!job||!this.owns(job.file)||job.id!==value.id||job.secret!==value.secret||job.home!==this.ownerHome||job.installation!==this.installation)throw Error('This recovery request does not match the bound installation.');
  if(!['verifying','awaiting-chat-resume'].includes(job.phase))throw Error('The update is not awaiting recovery verification.');
  if(value.action==='verify'){
   // Static phase names and elapsed times are safe in the bound startup log;
   // never log the recovery secret, owner response or preservation inventory.
   const started=Date.now(),mark=phase=>console.info('Proteus update recovery '+phase+' '+(Date.now()-started)+'ms');
   mark('identity-start');await this.refreshIdentity();const identity=this.identity();mark('identity-ready');
   if((this.service.windowCount?.()||0)<1||this.service.updateUIHealth&&!await this.service.updateUIHealth({requireSavedWindows:true}))throw Error('The restored app window is not ready.');
   mark('windows-ready');if(!identity.barrier)throw Error('Recovery dispatch is not behind its idle barrier.');
   const preservation=await this.verifyPreservationAsync(job);mark('preservation-ready');
   return {identity,preservation,at:new Date().toISOString(),windows:this.service.windowCount?.()||0};
  }
  if(value.action==='quit'){this.quit();return {stopping:true};}
  if(value.action!=='resume')throw Error('Unknown update recovery action.');
  if(!job.runId){
   const identity=this.identity(),expected=value.outcome==='rollback'?job.previous:job.candidate;
   if(identity.sourceFingerprint!==expected.sourceFingerprint||(this.service.windowCount?.()||0)<1||this.service.updateUIHealth&&!await this.service.updateUIHealth({requireSavedWindows:true}))throw Error('The installed desktop update has not passed runtime/UI identity verification.');
   await this.verifyPreservationAsync(job);this.service.engine.updateBarrier=false;void this.service.engine.drain();
   return {accepted:true,delivery:{id:job.continuationId,state:'accepted',kind:'desktop'}};
  }
  const run=this.service.engine.getRun(job.runId),delivery=run.events.find(event=>event.data?.delivery?.id===job.continuationId)?.data?.delivery;
  if(delivery){this.service.engine.updateBarrier=false;void this.service.engine.drain();return delivery.state==='failed'?{ambiguous:true,reason:'The original continuation has an unresolved delivery failure. Inspect its provider session; it will not be replayed.'}:{accepted:true,delivery};}
  if(run.archivedAt||this.context(run)!==(job.checkpointContext||job.contextHash))return {ambiguous:true,reason:'The original chat or effective permissions changed. Automatic continuation requires review.'};
  if(['running','awaiting_input'].includes(run.status))return {accepted:false,reason:'Waiting for the original chat turn to settle.'};
  const catalog=run.schedule.provider==='rehearsal'?{available:true}:await this.service.catalogs[run.schedule.provider]?.get();
  if(!catalog?.available||this.service.engine.providerAuthHold?.(run.schedule.provider))return {accepted:false,reason:'Waiting for the original provider to reconnect. Sign-in requirements remain unchanged.'};
  const identity=this.identity(),prompt=`Proteus supervised update recovery (${job.id}). Outcome: ${job.failedBeforeReplacement?'update failed before replacement; previous app restarted and independently verified':value.outcome==='rollback'?'compatible rollback after candidate failure':'updated and independently verified'}. Current runtime: ${identity.buildRevision}; source ${identity.sourceFingerprint}. This is the authorized continuation of this same chat. Preserve existing permissions and retry receipts; do not repeat previous external effects.\n\nCheckpoint and remaining work:\n${job.checkpoint}\n\nContinue remaining verification now and report the actual outcome.`;
  this.delivering=true;
  try{const resumed=await this.service.engine.send(run.id,prompt,'queue',job.continuationId);this.service.engine.updateBarrier=false;void this.service.engine.drain();this.service.onUpdateResumed?.(run.id);return {accepted:true,delivery:resumed.events.find(event=>event.data?.delivery?.id===job.continuationId)?.data.delivery};}
  finally{this.delivering=false;}
 }
 close(){this.closed=true;this.managed?.close();clearInterval(this.timer);return Promise.allSettled([this.packageQueue,this.maintenanceTask]);}
}
export function updateTools(controller,runId){return controller?[{name:'proteus_update',defer:'auto',description:'Inspect this running Proteus installation or supervise its own authorized update. Use restore-recovery-copy with an exact verified compressed generation ID and a stable operationId to verify and extract a private recovery copy for inspection. The live profile stays in use. Use maintenance with a stable operationId for a pollable inspection, then maintenance-status with its id; status names active/queued inspections. A returned running receipt is not completion. Maintenance inspects bound application/backup folders and full recovery receipts, then maintain with its unchanged planDigest to reconcile missing records and retire eligible staging/backups. Use transfer-prepare-receive with the pinned artifact and exact paired device name or ID to prepare an incoming ticket in managed storage. Use transfer-start with an owner-prepared transferId and paired hostId for release artifacts, then transfer-status to verify the receiver hash. Both ends need matching pins and the receiver of the connection must enable release access for this device. No arbitrary paths or elevated shell. Resolve the exact requested version through resolve-release before building; reuse matching signed releases. List published releases, then stage the selected release ID and manifest digest, or import an offline signed release manifest. The owner verifies publisher signature, target, archive hashes and isolated UI startup. Local developer candidates retain their explicit source-fingerprint flow on Mac/Linux. Handoff records completed/remaining work and returns before shutdown: finish this turn so the idle barrier can start the independent helper. It never cancels unrelated work. Compatible restart/rollback automatically continues this same chat with one durable delivery ID. Use review-navigation on the prepared job to recheck all owning windows. Submit one exact choice with decide-navigation and a stable operationId, then recheck convergence and hand off the same job. The operator can approve the choice in the paired update chat. Refresh status/revision before handoff/cancel; source mode is reported honestly.',parameters:{type:'object',properties:{action:{type:'string',enum:['status','identity','reconciliation','reconcile','build-release','build-connection','build-status','cancel-build','transfer-prepare-receive','transfer-start','transfer-status','storage','restore-recovery-copy','maintenance','maintenance-status','maintain','releases','resolve-release','stage-release','import-release','prepare','review-navigation','retry-navigation','decide-navigation','handoff','cancel']},channel:{type:'string',enum:['stable','preview']},operationId:{type:'string'},buildRequestHash:{type:'string'},hostId:{type:'string'},peerId:{type:'string'},peerName:{type:'string'},pin:{type:'object',properties:{transferId:{type:'string'},version:{type:'string'},sourceCommit:{type:'string'},kind:{type:'string'},bytes:{type:'integer'},sha256:{type:'string'}},required:['transferId','version','sourceCommit','kind','bytes','sha256'],additionalProperties:false},transferId:{type:'string'},version:{type:'string'},sourceCommit:{type:'string'},planDigest:{type:'string'},releaseId:{type:'string'},manifestDigest:{type:'string'},manifest:{type:'string'},candidate:{type:'string'},sourceFingerprint:{type:'string'},checkpoint:{type:'string'},windowId:{type:'string'},scope:{type:'string'},scopeId:{type:'string'},scopeRevision:{type:'integer'},reviewDigest:{type:'string'},decision:{type:'string',enum:['preserve-both','keep-saved','defer']},id:{type:'string'},expectedRevision:{type:'integer'}},required:['action'],additionalProperties:false},handler:async args=>JSON.stringify(await controller.handle(args,runId))}]:[];}
