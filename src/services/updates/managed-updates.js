import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {atomicJSON} from '../../shared/files.js';
import {ensurePrivateHome} from '../../shared/private-paths.cjs';
import {sendTaskFeedback} from '../chats/task-feedback.js';
const {readJob}=createRequire(import.meta.url)('../../../desktop/updates/update-package.cjs');

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const digest=row=>createHash('sha256').update(JSON.stringify(row)).digest('hex');
const final=new Set(['installed','rolled-back','failed','cancelled']);
const failure=new Set(['rolled-back','failed','attention','needs-review','interrupted']);
const checkedPin=({releaseId,manifestDigest,channel='stable'}={})=>{
 if(typeof releaseId!=='string'||!/^[a-z0-9][a-z0-9._-]{0,159}$/i.test(releaseId)||!/^[a-f0-9]{64}$/.test(manifestDigest||'')||!['stable','preview'].includes(channel))
  throw Error('Choose an exact published release and manifest digest.');
 return {releaseId,manifestDigest,channel};
};
const fileFor=(directory,id)=>{
 if(!uuid.test(id||''))throw Error('Use the original managed update operation ID.');
 return path.join(directory,id+'.json');
};
function readRecord(file){
 try{
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.size>1024*1024)throw Error('Invalid managed update receipt.');
  return JSON.parse(fs.readFileSync(file,'utf8'));
 }catch(error){if(error.code!=='ENOENT')throw error;return null;}
}
function writeRecord(file,row){ensurePrivateHome(path.dirname(file));atomicJSON(file,row);}
const short=value=>String(value||'').replace(/[\u0000-\u001f]/g,' ').slice(0,500);

export function managedUpdateTools(controller,runId){
 return controller?[{name:'proteus_managed_updates',defer:'auto',
  description:'Preview a managed rollout for an exact published source commit and explicitly selected paired desktops. Start presents one human approval for the pinned packages and targets. Use the same operation ID to observe owner progress. The initiating chat receives failures and verified outcomes. Use rollout-fallback for a blocked owner job.',
  parameters:{type:'object',properties:{
   action:{type:'string',enum:['rollout-preview','rollout-start','rollout-status','rollout-fallback']},
   operationId:{type:'string'},hostIds:{type:'array',items:{type:'string'},minItems:1,maxItems:12},
   hostId:{type:'string'},version:{type:'string'},sourceCommit:{type:'string'},planDigest:{type:'string'},
   channel:{type:'string',enum:['stable','preview']}
  },required:['action','operationId'],additionalProperties:false},
  handler:async args=>JSON.stringify(await controller.handle(args,runId))
 }]:[];
}

export class ManagedUpdates {
 constructor(updates){
  this.updates=updates;this.service=updates.service;
  this.requests=path.join(updates.root,'managed-requests');
  this.rollouts=path.join(updates.root,'managed-rollouts');
  this.timer=setInterval(()=>void this.refresh().catch(()=>{}),5000);this.timer.unref?.();
 }
 save(row,directory=this.rollouts){writeRecord(fileFor(directory,row.operationId),row);}
 request(id){return readRecord(fileFor(this.requests,id));}
 grant(peerId){
  if(peerId&&!this.service.remote?.config.devices.some(device=>device.id===peerId&&!device.scope&&device.managedUpdateAccess===true))
   throw Error('Enable managed updates for this controller in Connections on the owning desktop.');
 }
 async owner(action,args,peerId=null){
  this.grant(peerId);
  if(!this.updates.packaged)throw Error('Managed updates require the installed desktop app.');
  if(action==='preview'){
   if(!/^[a-f0-9]{40,64}$/.test(args.sourceCommit||''))throw Error('Choose a frozen source commit for the rollout.');
   const match=await this.updates.resolveRelease({version:args.version,sourceCommit:args.sourceCommit,channel:args.channel});
   this.grant(peerId);
   const release=match.release;
   if(!release)throw Error('The compatible signed package is not published for this computer.');
   return {pin:checkedPin({releaseId:release.id,manifestDigest:release.manifestDigest,channel:release.channel}),
     version:release.version,buildRevision:release.buildRevision,sourceCommit:release.sourceCommit,
     platform:release.platform,arch:release.arch};
  }
  const id=args.operationId,receipt=this.request(id);
  if(receipt&&receipt.peerId!==peerId)throw Error('This managed update belongs to its original controller.');
  if(action==='status')return this.ownerStatus(receipt);
  if(action==='adopt'){
   if(!receipt)throw Error('Choose an existing managed update.');
   const {startManagedFallback}=await import('./update-session.js');
   return startManagedFallback(this.service,receipt,{authorize:()=>this.grant(peerId)});
  }
  if(action!=='start')throw Error('Unknown managed update command.');
  const pin=checkedPin(args.pin),approvalDigest=args.approvalDigest;
  if(!/^[a-f0-9]{64}$/.test(approvalDigest||''))throw Error('Confirm the pinned rollout on the controller first.');
  if(receipt){
   if(receipt.approvalDigest!==approvalDigest||digest(receipt.pin)!==digest(pin))throw Error('This operation already selected another release.');
   return this.ownerStatus(receipt);
  }
  if(this.currentRequest||this.updates.busy||this.updates.downloading||
     this.updates.job()&&!['complete','cancelled','attention'].includes(this.updates.job().phase))throw Error('The owner has an update in progress.');
  const next={schemaVersion:1,operationId:id,peerId,pin,approvalDigest,state:'accepted',acceptedAt:new Date().toISOString()};
  this.save(next,this.requests);this.currentRequest=id;
  // Long-running staging belongs to the owner. The paired transport returns the durable receipt immediately.
  this.staging=(async()=>{
   try{
    this.grant(peerId);
    const staged=await this.updates.stageRelease({action:'stage-release',...pin},null,{operationId:id,peerId,approvalDigest});
    this.save({...next,state:'prepared',jobId:staged.job.id},this.requests);
   }catch(error){
    this.save({...next,state:'failed',error:short(error.message)},this.requests);
   }finally{this.currentRequest=null;this.service.notify?.();}
  })();
  this.staging.catch(()=>{});
  return this.ownerStatus(next);
 }
 ownerStatus(receipt){
  if(!receipt)return {state:'not-found'};
  const activeJob=this.updates.job();
  const job=activeJob?.managed?.operationId===receipt.operationId?activeJob:receipt.jobId&&uuid.test(receipt.jobId)
   ?readJob(path.join(this.updates.root,'jobs',receipt.jobId,'job.json')):null;
  const fallback=this.service.engine.listRuns().find(run=>run.schedule.updateSession?.managedOperationId===receipt.operationId);
  const chat=fallback?{chatId:fallback.id,chatStatus:fallback.status,...(fallback.pending?.id?{pending:{id:fallback.pending.id,type:fallback.pending.type}}:{})}:{};
  if(job?.managed?.operationId===receipt.operationId){
   const state=job.phase==='complete'?(job.outcome==='updated'?(job.recoveryCompression?'installed':'post-install'):'rolled-back'):
    job.phase==='prepared'&&job.managedHandoff==='attention'?'needs-review':job.phase;
   const navigation=job===activeJob?this.updates.navigationStatus(job):null;
   return {state,jobId:job.id,revision:job.revision,releaseId:receipt.pin.releaseId,phase:job.phase,
    deviceBuild:job.outcome==='rollback'?job.previous.buildRevision:job.candidate.buildRevision,
    ...chat,...(job.error||job.blocker?{detail:job.phase==='waiting-for-idle'?'The owner is waiting for active work to finish.':short(job.error||job.blocker)}:{}),
    healthVerified:job.health?.verified===true,navigationVerified:navigation?.verified??job.health?.preservation?.verified??null,
    ...(job.recoveryCompression?{recoveryCompression:job.recoveryCompression}:{}),outcome:job.outcome??null};
  }
  return {state:receipt.state==='accepted'&&this.currentRequest!==receipt.operationId?'interrupted':receipt.state,
    releaseId:receipt.pin.releaseId,...chat,...(receipt.error?{detail:receipt.error}:{})};
 }
 async call(hostId,action,args){
  if(hostId===this.service.remote.identity().hostId)return this.owner(action,args);
  if(!this.service.peers)throw Error('Managed rollout requires paired desktop connections.');
  return this.service.peers.request(hostId,'updates.managed',{action,...args},{timeoutMs:15000});
 }
 async controller(value,runId){
  const id=value.operationId,file=fileFor(this.rollouts,id),engine=this.service.engine,run=runId&&engine.getRun(runId);
  const record=readRecord(file);
  if(record&&record.runId!==(runId||null))throw Error('Open this rollout from its originating chat.');
  if(value.action==='rollout-status'){
   if(!record)return {operationId:id,state:'not-found'};
   return record;
  }
  if(value.action==='rollout-preview'){
   const {version,sourceCommit,hostIds}=value,channel=value.channel||'stable';
   const peers=this.service.peers?.list()||[],local=this.service.remote.identity();
   const boxes=new Map([{...local,hostId:local.hostId},...peers].map(host=>[host.hostId,host]));
   if(!Array.isArray(hostIds)||hostIds.length<1||hostIds.length>12||new Set(hostIds).size!==hostIds.length||
     hostIds.some(hostId=>!boxes.has(hostId)))throw Error('Select an explicit set of paired desktop targets.');
   const selection={version,sourceCommit,channel,hostIds:[...hostIds].sort()};
   if(record){
    if(digest(selection)!==digest(record.selection))throw Error('This operation ID already belongs to another rollout.');
    return record;
   }
   const targets=await Promise.all(selection.hostIds.map(async hostId=>({hostId,label:boxes.get(hostId).label||boxes.get(hostId).name||'Local computer',
     ...await this.call(hostId,'preview',{version,sourceCommit,channel})})));
   const next={schemaVersion:1,operationId:id,runId:runId||null,selection,targets,planDigest:digest([id,runId||null,selection,targets]),state:'preview'};
   this.save(next);return next;
  }
  if(!record||record.planDigest!==value.planDigest)throw Error('Review the current exact rollout and pass its plan digest.');
  if(value.action==='rollout-start'){
   if(record.state!=='preview')return record;
   const turn=runId&&engine.running.get(runId);
   if(!run||!turn||run.archivedAt||run.delegation||run.trigger!=='chat'||run.schedule.purpose==='update')throw Error('Approve this rollout in its active controller chat.');
   const question=`Install Proteus ${record.selection.version} from source ${record.selection.sourceCommit.slice(0,12)} on ${record.targets.map(row=>row.label).join(', ')} when each owner is idle? This approves the exact signed build selected for each computer.`;
   const decision=await engine.ask(run,{type:'permission',question,details:{kind:'managed-update-rollout',toolName:'proteus_managed_updates',
    intention:question,managedApprovalRequired:true,args:{operationId:id,planDigest:record.planDigest,targets:record.targets}}},turn.controller.signal);
   if(decision!=='approve')return {operationId:id,state:'denied'};
   if(engine.running.get(runId)!==turn||turn.controller.signal.aborted)throw Error('The approving controller turn ended.');
   const approved=readRecord(file);
   if(approved.planDigest!==record.planDigest)throw Error('The reviewed rollout changed.');
   if(approved.state!=='preview')return approved;
   approved.state='authorized';approved.approvedAt=new Date().toISOString();approved.deliveries=[];
   this.save(approved);
   void this.refresh().catch(()=>{});
   return approved;
  }
  if(value.action==='rollout-fallback'){
   const target=record.targets.find(row=>row.hostId===value.hostId);
   if(!target||record.state==='preview'||!failure.has(target.receipt?.state))throw Error('Choose a blocked computer from the approved rollout.');
   const result=await this.call(target.hostId,'adopt',{operationId:id});
   const current=readRecord(file);
   const next=current.targets.find(row=>row.hostId===target.hostId);
   next.fallbackRunId=result.runId;
   current.state='authorized';
   this.save(current);
   return result;
  }
  throw Error('Unknown managed rollout operation.');
 }
 async refresh(){
  if(this.running||this.closed)return;
  this.running=true;
  try{
   const files=fs.existsSync(this.rollouts)?fs.readdirSync(this.rollouts).filter(name=>name.endsWith('.json')):[];
   for(const file of files){
    if(this.closed)break;
    const row=readRecord(path.join(this.rollouts,file));
    if(!row||row.state==='preview'||row.state==='closed'&&row.deliveries.every(delivery=>delivery.deliveredAt))continue;
    await Promise.all(row.targets.map(async target=>{
     if(final.has(target.receipt?.state)&&(!target.fallbackRunId||target.fallbackSettled))return;
     try{
      let status=await this.call(target.hostId,'status',{operationId:row.operationId});
      if(status.state==='not-found')status=await this.call(target.hostId,'start',{operationId:row.operationId,pin:target.pin,approvalDigest:row.planDigest});
      const fallbackChanged=status.chatStatus!==target.receipt?.chatStatus||status.pending?.id!==target.receipt?.pending?.id;
      if(status.state!==target.receipt?.state||status.detail!==target.receipt?.detail||fallbackChanged){
       if(final.has(status.state)||failure.has(status.state)||fallbackChanged){
        row.deliveries.push({id:randomUUID(),label:target.label,hostId:target.hostId,pin:target.pin,receipt:status});
       }
       target.receipt=status;
      }
      if(target.fallbackRunId&&['completed','failed','cancelled','interrupted'].includes(status.chatStatus))target.fallbackSettled=true;
      delete target.connectionIssue;
     }catch(error){
      const detail=short(error.message);
      if(!target.connectionIssue)row.deliveries.push({id:randomUUID(),label:target.label,hostId:target.hostId,pin:target.pin,receipt:{state:'unreachable',detail}});
      target.connectionIssue=detail;
     }
    }));
    if(row.targets.every(target=>final.has(target.receipt?.state)&&(!target.fallbackRunId||target.fallbackSettled)))row.state='closed';
    this.save(row);
    for(const delivery of row.deliveries.filter(item=>!item.deliveredAt&&!item.held)){
     const engine=this.service.engine,run=engine.runs.get(row.runId);
     if(!run)continue;
     const text=`Managed Proteus update on ${delivery.label}: ${delivery.receipt.state}.\n\nSigned release: ${delivery.pin.releaseId}\nOwner receipt: ${JSON.stringify(delivery.receipt)}`;
     if(!run.events.some(event=>event.data?.managedUpdateFeedback===delivery.id))
      engine.event(run,'system',text,{managedUpdateFeedback:delivery.id});
     try{
      await sendTaskFeedback(engine,run,'Owner update evidence. Use the receipt to diagnose this update. Any corrected build comes from the designated builder and must be independently verified and authorized.\n\n'+text,delivery);
      delivery.deliveredAt=new Date().toISOString();
     }catch(error){delivery.held=short(error.message);}
     this.save(row);
    }
   }
  }finally{this.running=false;}
 }
 close(){this.closed=true;clearInterval(this.timer);}
}
