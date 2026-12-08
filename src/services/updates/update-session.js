import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {writeJob}=createRequire(import.meta.url)('../../../desktop/updates/update-package.cjs');
const starting=new WeakMap();
/** One durable new chat per user update operation; a retry never adopts an old chat. */
export async function startUpdateSession(service,request,{controllerDeviceId,managedOperationId}={}){
 const {engine,updates}=service;
 if(!updates?.packaged)throw Error('Install the desktop app before starting an update.');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request.operationId||''))throw Error('A stable update operation ID is required.');
 const selection={action:request.manifest?'import-release':'stage-release',channel:request.channel||'stable',...(request.manifest?{manifest:request.manifest}:{releaseId:request.releaseId,manifestDigest:request.manifestDigest})};
 const instructions=request.instructions||'';
 if(typeof instructions!=='string'||instructions.length>12000)throw Error('Update instructions must be text no longer than 12000 characters.');
 const signature=createHash('sha256').update(JSON.stringify(instructions?{...selection,instructions}:selection)).digest('hex');
 const existing=()=>{const run=engine.listRuns().find(run=>run.schedule.updateSession?.operationId===request.operationId);if(run&&(run.schedule.updateSession.signature!==signature||controllerDeviceId&&run.schedule.updateSession.controllerDeviceId&&run.schedule.updateSession.controllerDeviceId!==controllerDeviceId))throw Error('This update operation already selected a different release.');return run;};
 const prior=existing();if(prior)return prior;
 // Serialize different starts as well as retries while provider metadata loads.
 while(starting.has(engine)){
  await starting.get(engine);const run=existing();if(run)return run;
 }
 const operation=(async()=>{
  const job=updates.job();if(job&&!['complete','cancelled','attention'].includes(job.phase))throw Error('Finish or cancel the current update first.');
  if(engine.listRuns().some(run=>run.schedule.purpose==='update'&&['queued','running','awaiting_input'].includes(run.status)))throw Error('An update chat is already active. Finish it before starting another update.');
  const release=await updates.selectedRelease(selection);
  const schedule=await service.buildChatSchedule({purpose:'update',name:`Proteus ${release.version} update`,prompt:`Install the exact selected release ${release.version} (${release.buildRevision}).\nRelease ID: ${release.id}\nSource fingerprint: ${release.sourceFingerprint}\nStart with proteus_update ${selection.action} using these exact arguments: ${JSON.stringify(selection)}. Prepare and verify this release, record all completed and remaining work, then hand off from THIS new chat and verify installation after restart. Do not reuse a previous update chat or change provider defaults.${instructions?'\n\nAdditional authorized checks and migration instructions:\n'+instructions:''}`});
  schedule.updateSession={...(controllerDeviceId?{controllerDeviceId}:{}),...(managedOperationId?{managedOperationId}:{}),operationId:request.operationId,signature,releaseId:release.id,version:release.version,manifestDigest:selection.manifestDigest};
  return engine.createRun(schedule,'chat');
 })();
 starting.set(engine,operation);
 try{return await operation;}finally{if(starting.get(engine)===operation)starting.delete(engine);}
}

/** An exception chat takes over the existing journal or the still-uninstalled pinned release. */
export async function startManagedFallback(service,request,{authorize=()=>{}}={}){
 const {engine,updates}=service;
 const find=()=>engine.listRuns().find(run=>run.schedule.updateSession?.managedOperationId===request.operationId);
 const recover=run=>{
  authorize();
  if(run.deferredStart){
   const job=updates.job();
   if(!job||job.managed?.operationId!==request.operationId)throw Error('The managed update changed before fallback could start.');
   if(!job.runId)writeJob(job.file,{runId:run.id});
   else if(job.runId!==run.id)throw Error('Another coordinator owns this update.');
   engine.startDeferredRun(run.id);
  }
  return {runId:run.id,status:run.status};
 };
 if(find())return recover(find());
 while(starting.has(engine)){await starting.get(engine);if(find())return recover(find());}
 const job=updates.job();
 if(!job||job.managed?.operationId!==request.operationId){
  if(!['accepted','failed'].includes(request.state))throw Error('The original managed update journal is unavailable.');
  authorize();
  const run=await startUpdateSession(service,{...request.pin,operationId:request.operationId,
   instructions:'This is recovery for a managed rollout that stopped before saving a prepared job. Review the prior failure and signed selection. Verify the requested package and report an actionable result to the initiating controller.'},
   {controllerDeviceId:request.peerId,managedOperationId:request.operationId});
  return {runId:run.id,status:run.status};
 }
 if(!['prepared','attention','complete'].includes(job.phase)||job.runId||job.outcome==='updated'&&job.phase==='complete')throw Error('The managed update is still running or has already completed successfully.');
 const work=(async()=>{
  const schedule=await service.buildChatSchedule({purpose:'update',name:`Proteus ${job.candidate.version} update recovery`,
   prompt:`Review managed update job ${job.id} for signed release ${request.pin.releaseId}. Use proteus_update status and the existing job, checkpoints, and recovery receipts. Report the failed stage, exact evidence, current running build, preservation and rollback state, and any operator decision required to the initiating controller. For a defective package, identify the source commit and platform for a corrected native build. Reuse the authorized release exchange. A different package requires a new approved rollout. Finish or recover this job without touching unrelated work.`});
  authorize();
  const current=updates.job();
  if(current.id!==job.id||current.revision!==job.revision)throw Error('The managed update changed before fallback could start.');
  schedule.updateSession={managedOperationId:request.operationId,controllerDeviceId:request.peerId,releaseId:request.pin.releaseId,
   version:job.candidate.version,manifestDigest:request.pin.manifestDigest};
  const run=engine.createRun(schedule,'chat',null,{deferStart:true});
  return recover(run);
 })();
 starting.set(engine,work);
 try{return await work;}finally{starting.delete(engine);}
}
