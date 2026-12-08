import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import packages from '../desktop/updates/update-package.cjs';
import maintenance from '../desktop/updates/update-maintenance.cjs';
import helper from '../desktop/updates/update-helper.cjs';
import attention from '../desktop/updates/attention-reconciliation.cjs';
import {Updates} from '../src/services/updates/updates.js';
import {revalidateOwner} from '../scripts/update-maintenance.mjs';
const {atomic,digest,tree,fileDigest}=packages;
function fixture(t){
 const temp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-maintenance-')));t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const home=path.join(temp,'data'),installation=path.join(temp,'app'),browserHome=path.join(temp,'browser');
 for(const root of [home,installation,browserHome])fs.mkdirSync(root);
 const root=path.join(temp,'Proteus Updates',digest(home+'\0'+installation).slice(0,24)),policyFile=path.join(root,'recovery-policy.json');
 const options={home,installation,browserHome,platform:'win32'},policy={schemaVersion:1,home,installation,auditedAt:'2026-10-20T00:00:00Z',generations:[]};atomic(policyFile,policy);
 const inspect=bundle=>({bundle,...tree(bundle),sourceFingerprint:'a'.repeat(64),signing:{kind:'synthetic'}}),dependencies={inspect,inUse:()=>false};
 const generation=(day,{registered=true}={})=>{
  const id=randomUUID(),directory=path.join(root,'recoveries',id),app=path.join(directory,'Proteus'),file=path.join(root,'jobs',id,'job.json');fs.mkdirSync(app,{recursive:true});fs.writeFileSync(path.join(app,'runtime'),'synthetic '+day);
  const previous={...inspect(app),bundle:installation},roots=[home,browserHome].map((source,index)=>{const target=path.join(directory,'data-'+index);fs.mkdirSync(target);fs.writeFileSync(path.join(target,'private'),'SYNTHETIC ONLY');return {root:source,...tree(target)};});
  const receiptFile=path.join(directory,'recovery.json');atomic(receiptFile,{schemaVersion:1,verified:true,at:`2026-10-${day}T00:00:00Z`,app:'Proteus',previous,roots});
  const row={id,directory,at:`2026-10-${day}T00:00:00Z`,receiptFile,receiptHash:fileDigest(receiptFile),verified:true,eligible:true};
  atomic(file,{schemaVersion:1,id,file,revision:1,phase:'complete',createdAt:row.at,home,installation,previous,candidate:{bundle:path.join(path.dirname(file),'candidate','Proteus'),hash:'b'.repeat(64)},recovery:directory,recoveryRoot:path.join(root,'recoveries'),recoveryPolicy:policyFile,secret:'synthetic',continuationId:'synthetic'});
  if(registered){policy.generations.push(row);atomic(policyFile,policy);}return {...row,file};
 };
 return {temp,root,options,policy,policyFile,generation,dependencies};
}
function attentionFixture(t){
 const f=fixture(t),old=f.generation(21),middle=f.generation(22),latest=f.generation(23),pid=424242;
 const previous=packages.readJob(latest.file),preservation=path.join(path.dirname(latest.file),'preservation.json');
 atomic(preservation,{schemaVersion:1,runs:[]});
 const candidate={...f.dependencies.inspect(f.options.installation),bundle:previous.candidate.bundle,buildRevision:'synthetic-candidate'};
 packages.writeJob(latest.file,{phase:'attention',outcome:'updated',error:'Recovery data differs from its receipt.',ordinaryWorkResumedAt:'2026-10-23T01:00:00Z',candidate,preservationHash:fileDigest(preservation),health:{at:'2026-10-23T00:00:00Z',preservation:{runs:0,events:0},identity:{packaged:true,pid,home:f.options.home,installation:f.options.installation,sourceFingerprint:candidate.sourceFingerprint,buildRevision:candidate.buildRevision}}});
 atomic(path.join(f.options.home,'connection.json'),{pid});fs.writeFileSync(path.join(f.options.home,'runner.lock'),String(pid));
 f.dependencies.alive=value=>value===pid;
 const options={...f.options,id:latest.id,expectedRevision:packages.readJob(latest.file).revision};
 return {...f,old,middle,latest,options,preservation,pid};
}
function supersededFixture(t){
 const f=attentionFixture(t);
 packages.writeJob(f.latest.file,{phase:'complete',error:null});
 packages.writeJob(f.old.file,{phase:'attention',outcome:'rollback',error:'Synthetic failed startup'});
 f.policy.generations=f.policy.generations.filter(row=>row.id!==f.old.id);atomic(f.policyFile,f.policy);
 f.options={...f.options,id:f.old.id,expectedRevision:packages.readJob(f.old.file).revision};
 return f;
}
test('operator can retire exact older rollback copies without changing the journals or current and registered backups',t=>{
 const f=fixture(t),old=f.generation(21,{registered:false}),middle=f.generation(22),recent=f.generation(23),current=f.generation(24,{registered:false}),pid=424242;
 packages.writeJob(old.file,{phase:'attention',outcome:'rollback'});
 packages.writeJob(current.file,{phase:'attention',outcome:'rollback',ordinaryWorkResumedAt:'2026-10-24T01:00:00Z'});
 atomic(path.join(f.root,'current.json'),{file:current.file});
 fs.writeFileSync(path.join(f.options.installation,'runtime'),'synthetic 24');
 fs.writeFileSync(path.join(f.options.home,'runner.lock'),String(pid));
 atomic(path.join(f.options.home,'connection.json'),{pid});
 f.dependencies.alive=value=>value===pid;
 const installed=f.dependencies.inspect(f.options.installation);
 f.dependencies.revalidatedOwner={jobId:current.id,jobRevision:packages.readJob(current.file).revision,
  identity:{pid,sessionId:'synthetic',packaged:true,home:f.options.home,installation:f.options.installation,sourceFingerprint:installed.sourceFingerprint}};
 const options={...f.options,abandonedRecoveries:[old.id]};
 for(const protectedGeneration of [current,middle,recent])assert.throws(()=>maintenance.abandonedRecoveryPlan(f.root,{...options,abandonedRecoveries:[protectedGeneration.id]},f.dependencies),/older unregistered/);
 assert.throws(()=>maintenance.abandonedRecoveryPlan(f.root,options,{...f.dependencies,inUse:()=>true}),/may be in use/);
 packages.writeJob(old.file,{outcome:'updated',error:'Timed out: failed candidate stopped before rollback',health:{at:old.at}});
 assert.throws(()=>maintenance.abandonedRecoveryPlan(f.root,options,f.dependencies),/older unregistered/);
 packages.writeJob(old.file,{health:null});
 const plan=maintenance.abandonedRecoveryPlan(f.root,options,f.dependencies),policy=fileDigest(f.policyFile),journal=fileDigest(old.file);
 assert.deepEqual(plan.retained.map(row=>row.id),[middle.id,recent.id,current.id]);
 const changed=path.join(old.directory,'changed');fs.writeFileSync(changed,'too new');
 const apply={...options,planDigest:plan.planDigest};
 assert.throws(()=>maintenance.retireAbandonedRecoveries(f.root,apply,f.dependencies),/changed/);
 fs.unlinkSync(changed);
 const receipt=maintenance.retireAbandonedRecoveries(f.root,apply,f.dependencies);
 assert.deepEqual(receipt.retired,[old.id]);
 assert.equal(fs.existsSync(old.directory),false);
 assert.equal(fileDigest(f.policyFile),policy);
 assert.equal(fileDigest(old.file),journal);
 for(const row of [current,middle,recent])assert.equal(fs.existsSync(row.directory),true);
 assert.deepEqual(maintenance.retireAbandonedRecoveries(f.root,apply,f.dependencies),receipt);
});
test('superseded rollback keeps two verified generations and compact evidence while retiring obsolete payloads',t=>{
 const f=supersededFixture(t),before=fs.readFileSync(f.old.file);
 const staging=path.join(path.dirname(f.old.file),'candidate');fs.mkdirSync(staging);fs.writeFileSync(path.join(staging,'runtime'),'unused');
 const plan=attention.attentionPlan(f.root,f.options,f.dependencies);
 assert.equal(plan.kind,'superseded-failed-update');assert.equal(plan.successId,f.latest.id);
 attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies);
 assert.deepEqual(fs.readFileSync(f.old.file),before);
 const pending=maintenance.maintenancePlan(f.root,f.options,f.dependencies);
 assert.equal(pending.canApply,true,JSON.stringify(pending.issues));assert.equal(pending.obsolete.length,1);
 const receipt=maintenance.applyMaintenance(f.root,{...f.options,planDigest:pending.planDigest},f.dependencies);
 assert.deepEqual(receipt.obsolete,[f.old.id]);assert.equal(receipt.retained.length,2);
 assert.equal(fs.existsSync(f.old.directory),false);assert.equal(fs.existsSync(staging),false);
 assert.deepEqual(fs.readFileSync(f.old.file),before);
 assert.ok(fs.existsSync(path.join(path.dirname(f.old.file),'obsolete-recovery-retirement.json')));
 assert.equal(maintenance.maintenancePlan(f.root,f.options,f.dependencies).canApply,true);
 assert.equal(attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies).alreadyApplied,true);
});
test('superseded attempts fail closed without matching live health and two intact backups',t=>{
 const cases=[
  f=>packages.writeJob(f.latest.file,{phase:'attention'}),
  f=>packages.writeJob(f.latest.file,{health:null}),
  f=>packages.writeJob(f.latest.file,{createdAt:'2026-10-01T00:00:00Z'}),
  f=>{const job=packages.readJob(f.latest.file);packages.writeJob(f.latest.file,{health:{...job.health,identity:{...job.health.identity,home:'/another-home'}}});},
  f=>fs.writeFileSync(path.join(f.options.installation,'changed'),'different installed app'),
  f=>fs.writeFileSync(path.join(f.middle.directory,'data-0','private'),'corrupted backup'),
  f=>fs.writeFileSync(path.join(f.options.home,'runner.lock'),'123'),
  f=>fs.writeFileSync(f.old.file+'.helper-lock','123'),
 ];
 for(const change of cases){const f=supersededFixture(t);change(f);assert.throws(()=>attention.attentionPlan(f.root,f.options,f.dependencies));assert.ok(fs.existsSync(f.old.directory));}
});
test('partial pre-install attempts can be reconciled but changed payloads cannot be deleted',t=>{
 const f=supersededFixture(t);
 packages.writeJob(f.old.file,{failedBeforeReplacement:true,incompleteRecovery:f.old.directory,recovery:null});
 fs.unlinkSync(path.join(f.old.directory,'recovery.json'));
 f.options.expectedRevision=packages.readJob(f.old.file).revision;
 const plan=attention.attentionPlan(f.root,f.options,f.dependencies);
 attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies);
 fs.writeFileSync(path.join(f.old.directory,'new-evidence'),'preserve');
 assert.equal(maintenance.maintenancePlan(f.root,f.options,f.dependencies).canApply,false);
 assert.ok(fs.existsSync(f.old.directory));
});
test('legacy pre-replacement failures without outcome fields have the same supersession gates',t=>{
 const f=supersededFixture(t);packages.writeJob(f.old.file,{outcome:null,health:null,replacement:null});
 f.options.expectedRevision=packages.readJob(f.old.file).revision;
 assert.equal(attention.attentionPlan(f.root,f.options,f.dependencies).kind,'superseded-failed-update');
});
test('explicit fresh owner reconciliation accepts a normal restart without waiving package or recovery checks',t=>{
 const f=supersededFixture(t),before=fs.readFileSync(f.old.file),success=packages.readJob(f.latest.file);
 const inspect=f.dependencies.inspect;f.dependencies.inspect=bundle=>({...inspect(bundle),buildRevision:success.candidate.buildRevision});
 const pid=f.pid+1;f.dependencies.alive=value=>value===pid;
 atomic(path.join(f.options.home,'connection.json'),{pid});fs.writeFileSync(path.join(f.options.home,'runner.lock'),String(pid));
 assert.throws(()=>attention.attentionPlan(f.root,f.options,f.dependencies),/owner changed/);
 f.dependencies.revalidatedOwner={identity:{pid,sessionId:'fresh-owner-session',packaged:true,home:f.options.home,installation:f.options.installation,sourceFingerprint:success.candidate.sourceFingerprint,buildRevision:success.candidate.buildRevision},jobId:success.id,jobRevision:success.revision};
 const plan=attention.attentionPlan(f.root,f.options,f.dependencies);
 assert.equal(plan.ownerRevalidation.identity.pid,pid);
 // Existing installed/candidate readers use this fixed witness. They must
 // accept the new receipt before their own binaries have been upgraded.
 const legacyFields=['schemaVersion','kind','jobId','home','installation','jobHash','originalError','successId','successHash','candidateHash','ownerPid','maintenanceDigest','recoveries','obsoleteRecovery'];
 assert.equal(plan.planDigest,digest(JSON.stringify(Object.fromEntries(legacyFields.map(key=>[key,plan[key]])))));
 assert.equal(plan.maintenanceDigest,digest(JSON.stringify(plan.ownerRevalidation)));
 f.dependencies.revalidatedOwner.identity.sessionId='different-session';
 assert.throws(()=>attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies),/state changed/);
 assert.deepEqual(fs.readFileSync(f.old.file),before);
 f.dependencies.revalidatedOwner.identity.sessionId='fresh-owner-session';
 attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies);
 assert.deepEqual(fs.readFileSync(f.old.file),before);
 assert.equal(attention.readAttentionResolution(packages.readJob(f.old.file),f.options).ownerRevalidation.identity.pid,pid);
 const receipt=path.join(path.dirname(f.old.file),'attention-resolution.json'),changed=JSON.parse(fs.readFileSync(receipt));
 changed.ownerRevalidation.identity.sessionId='tampered';fs.writeFileSync(receipt,JSON.stringify(changed));
 assert.throws(()=>attention.readAttentionResolution(packages.readJob(f.old.file),f.options),/evidence changed/);
});
test('fresh owner observations cannot substitute another process, installation, completed job or package',t=>{
 for(const field of ['pid','home','installation','sourceFingerprint','buildRevision','jobId','jobRevision','package','recovery']){
  const f=supersededFixture(t),success=packages.readJob(f.latest.file),inspect=f.dependencies.inspect;
  f.dependencies.inspect=bundle=>({...inspect(bundle),buildRevision:success.candidate.buildRevision});
  const fresh={identity:{pid:f.pid,sessionId:'fresh',packaged:true,home:f.options.home,installation:f.options.installation,sourceFingerprint:success.candidate.sourceFingerprint,buildRevision:success.candidate.buildRevision},jobId:success.id,jobRevision:success.revision};
  if(field==='package')fs.writeFileSync(path.join(f.options.installation,'modified'),'changed');
  else if(field==='recovery')fs.writeFileSync(path.join(f.middle.directory,'data-0','private'),'changed');
  else if(field.startsWith('job'))fresh[field]='wrong';
  else fresh.identity[field]='wrong';
  f.dependencies.revalidatedOwner=fresh;
  assert.throws(()=>attention.attentionPlan(f.root,f.options,f.dependencies));
 }
});
test('authenticated owner revalidation rejects busy, pending, failed or unhealthy owners and bounds returned fields',async()=>{
 const status={identity:{pid:42,sessionId:'session',packaged:true,home:'/home',installation:'/app',sourceFingerprint:'a',buildRevision:'b',token:'never export'},job:{id:'job',revision:3,phase:'complete',outcome:'updated',health:{verified:true}},operation:{busy:false}};
 const routes=[];
 const result=await revalidateOwner('/home',async(job,route)=>{assert.deepEqual(job,{home:'/home'});routes.push(route);return route==='/api/home'?{buildRevision:'b'}:status;});
 assert.deepEqual(routes,['/api/updates','/api/home','/api/updates']);
 assert.equal(result.identity.token,undefined);assert.equal(result.jobRevision,3);
 for(const change of [s=>s.operation.busy=true,s=>s.identity.barrier=true,s=>s.identity.identityPending=true,s=>s.identity.packaged=false,s=>s.job.phase='attention',s=>s.job.health.verified=false,s=>s.error='failure',s=>s.download={}]){
  const changed=structuredClone(status);change(changed);
  await assert.rejects(revalidateOwner('/home',async()=>changed));
 }
 await assert.rejects(revalidateOwner('/home',async(job,route)=>route==='/api/home'?{buildRevision:'wrong'}:status),/owner changed/);
 let reads=0;
 await assert.rejects(revalidateOwner('/home',async(job,route)=>route==='/api/home'?{buildRevision:'b'}:++reads===1?status:{...status,identity:{...status.identity,sessionId:'restarted'}}),/owner changed/);
});
test('the first successful update keeps its only verified recovery without requiring a second',t=>{
 const f=fixture(t),latest=f.generation(23);
 packages.writeJob(latest.file,{health:{at:'2026-10-23T00:00:00Z'}});
 const result=helper.retire(f.policyFile,{...packages.readJob(latest.file),browserHome:f.options.browserHome},f.dependencies);
 assert.deepEqual(result.generations.map(row=>row.id),[latest.id]);
 assert.ok(fs.existsSync(latest.directory));
});
test('update rotation retains two intact copies instead of a damaged historical data copy',t=>{
 const f=attentionFixture(t);
 packages.writeJob(f.latest.file,{phase:'complete'});
 fs.writeFileSync(path.join(f.middle.directory,'data-0','private'),'damaged historical data');
 const result=helper.retire(f.policyFile,{...packages.readJob(f.latest.file),browserHome:f.options.browserHome},f.dependencies);
 assert.deepEqual(result.generations.map(row=>row.id),[f.old.id,f.latest.id]);
 assert.equal(fs.existsSync(f.middle.directory),false);
 const intent=JSON.parse(fs.readFileSync(path.join(path.dirname(f.latest.file),'recovery-retirement-intent.json')));
 assert.equal(intent.damaged[0].id,f.middle.id);assert.match(intent.damaged[0].actualTree.hash,/^[a-f0-9]{64}$/);
});
test('Windows retirement defers a sharing violation and maintenance resumes the exact intent', t=>{
 for (const partial of [false,true]) {
  const f=attentionFixture(t);
  const job=packages.writeJob(f.latest.file,{platform:'win32',browserHome:f.options.browserHome,phase:'verifying',error:null});
  const result=helper.retire(f.policyFile,job,{...f.dependencies,removeDirectory:directory=>{
   assert.equal(directory,f.old.directory);
   if(partial)fs.unlinkSync(path.join(directory,'data-0','private'));
   throw Object.assign(Error('Synthetic deletion blocked'),{code:'EPERM'});
  }});
  assert.equal(result.pendingRetirement.code,'EPERM');
  assert.equal(result.pendingRetirement.partial,partial);
  assert.equal(result.generations.length,3);
  packages.writeJob(job.file,{phase:'complete'});
  const plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);
  assert.equal(plan.canApply,true,JSON.stringify(plan.issues));
  assert.equal(plan.pendingUpdateRetirements[0].targets[0].partial,partial);
  fs.writeFileSync(path.join(f.old.directory,'unverified'),'different bytes');
  assert.equal(maintenance.maintenancePlan(f.root,f.options,f.dependencies).canApply,false);
  fs.unlinkSync(path.join(f.old.directory,'unverified'));
  const done=maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies);
  assert.deepEqual(done.retired,[f.old.id]);
  assert.equal(done.pendingRetirement,null);
  assert.equal(fs.existsSync(f.old.directory),false);
  assert.ok(fs.existsSync(f.middle.directory) && fs.existsSync(f.latest.directory));
 }
});
test('post-install reconciliation preserves the original journal, policy and recoveries, then permits verified two-generation maintenance',t=>{
 const f=attentionFixture(t),jobBefore=fs.readFileSync(f.latest.file),policyBefore=fs.readFileSync(f.policyFile),dataBefore=tree(f.options.home);
 const staging=path.join(path.dirname(f.latest.file),'candidate');fs.mkdirSync(staging);fs.writeFileSync(path.join(staging,'synthetic-unused-candidate'),'SYNTHETIC ONLY');
 assert.equal(maintenance.maintenancePlan(f.root,f.options,f.dependencies).canApply,false);
 const plan=attention.attentionPlan(f.root,f.options,f.dependencies);
 assert.equal(plan.canApply,true);assert.equal(plan.uiResponsivenessVerified,false);
 const receipt=attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies);
 assert.equal(receipt.continuationReplayed,false);assert.equal(receipt.originalError,'Recovery data differs from its receipt.');
 assert.deepEqual(fs.readFileSync(f.latest.file),jobBefore);assert.deepEqual(fs.readFileSync(f.policyFile),policyBefore);assert.equal(tree(f.options.home).hash,dataBefore.hash);
 assert.ok([f.old,f.middle,f.latest].every(row=>fs.existsSync(row.directory)));
 assert.equal(attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies).alreadyApplied,true);
 assert.throws(()=>attention.reconcileAttention(f.root,{...f.options,expectedRevision:0,planDigest:plan.planDigest},f.dependencies),/changed/);
 const maintenancePlan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);
 assert.equal(maintenancePlan.canApply,true,JSON.stringify(maintenancePlan.issues));assert.deepEqual(maintenancePlan.retire,[f.old.id]);
 const result=maintenance.applyMaintenance(f.root,{...f.options,planDigest:maintenancePlan.planDigest},f.dependencies);
 assert.deepEqual(result.retired,[f.old.id]);assert.deepEqual(new Set(result.retained),new Set([f.middle.id,f.latest.id]));
 assert.equal(fs.existsSync(staging),false);const stagingReceipt=JSON.parse(fs.readFileSync(path.join(path.dirname(f.latest.file),'attention-staging-retirement.json')));assert.equal(stagingReceipt.jobHash,digest(jobBefore));
 assert.deepEqual(fs.readFileSync(f.latest.file),jobBefore);assert.equal(tree(f.options.home).hash,dataBefore.hash);
});
test('reconciliation cannot bless pre-install failure, unreviewed attention, stale health, changed app, active helper or missing owner',t=>{
 const cases=[
  f=>packages.writeJob(f.latest.file,{failedBeforeReplacement:true}),
  f=>packages.writeJob(f.latest.file,{health:null}),
  f=>packages.writeJob(f.latest.file,{ordinaryWorkResumedAt:null}),
  f=>packages.writeJob(f.latest.file,{outcome:'rollback'}),
  f=>packages.writeJob(f.latest.file,{phase:'prepared'}),
  f=>packages.writeJob(f.latest.file,{error:'Ambiguous provider continuation'}),
  f=>packages.writeJob(f.latest.file,{helperPid:f.pid}),
  f=>fs.writeFileSync(f.latest.file+'.helper-lock','123'),
  f=>fs.writeFileSync(path.join(f.options.installation,'changed-runtime'),'changed'),
  f=>atomic(path.join(f.options.home,'connection.json'),{pid:f.pid+1}),
  f=>fs.writeFileSync(path.join(f.options.home,'runner.lock'),String(f.pid+1)),
  f=>{f.dependencies.alive=()=>false;},
  f=>fs.writeFileSync(f.preservation,'changed'),
  f=>fs.writeFileSync(path.join(f.old.directory,'data-0','new-sidecar'),'changed'),
  f=>packages.writeJob(f.middle.file,{phase:'prepared'})
 ];
 for(const change of cases){const f=attentionFixture(t);change(f);const before=fs.readFileSync(f.latest.file),policy=fs.readFileSync(f.policyFile);const options={...f.options,expectedRevision:packages.readJob(f.latest.file).revision};assert.throws(()=>attention.attentionPlan(f.root,options,f.dependencies));assert.equal(fs.existsSync(path.join(path.dirname(f.latest.file),'attention-resolution.json')),false);assert.deepEqual(fs.readFileSync(f.latest.file),before);assert.deepEqual(fs.readFileSync(f.policyFile),policy);}
});
test('reconciliation API retains original-chat authorization and rejects stale revisions before worker dispatch',async t=>{
 const f=attentionFixture(t),job=packages.readJob(f.latest.file);packages.writeJob(f.latest.file,{runId:'original-update'});
 const calls=[],owner={root:f.root,ownerHome:f.options.home,installation:f.options.installation,browserHome:f.options.browserHome,platform:'win32',packaged:true,owns:Updates.prototype.owns,packageWork:async(...args)=>{calls.push(args);return {canApply:true};}};
 const request={action:'reconciliation',id:job.id,expectedRevision:packages.readJob(f.latest.file).revision};
 await assert.rejects(Updates.prototype.handle.call(owner,request,'another-chat'),/original chat/);assert.equal(calls.length,0);
 await assert.rejects(Updates.prototype.handle.call(owner,{...request,expectedRevision:0},'original-update'),/changed/);assert.equal(calls.length,0);
 await assert.rejects(Updates.prototype.handle.call(owner,{...request,id:'../../escape'},'original-update'),/exact attention/);assert.equal(calls.length,0);
 await Updates.prototype.handle.call(owner,request,'original-update');assert.equal(calls[0][0],'attentionPlan');assert.equal(calls[0][1],f.root);assert.equal(calls[0][2].home,f.options.home);assert.equal(owner.busy,false);
});
test('changed reconciliation inputs and linked receipts stop before an effect, while a corrupt receipt keeps maintenance blocked',t=>{
 const f=attentionFixture(t),plan=attention.attentionPlan(f.root,f.options,f.dependencies);
 fs.writeFileSync(path.join(f.latest.directory,'data-1','changed'),'changed');
 assert.throws(()=>attention.reconcileAttention(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies));
 assert.equal(fs.existsSync(path.join(path.dirname(f.latest.file),'attention-resolution.json')),false);
 const g=attentionFixture(t),target=path.join(path.dirname(g.latest.file),'attention-resolution.json');
 fs.symlinkSync(path.join(g.temp,'missing'),target);
 assert.throws(()=>attention.attentionPlan(g.root,g.options,g.dependencies),/symbolic/);
 fs.unlinkSync(target);atomic(target,{schemaVersion:1,kind:'forged'});
 assert.equal(maintenance.maintenancePlan(g.root,g.options,g.dependencies).canApply,false);
});
test('maintenance reconciles missing history and a fully verified unregistered generation without touching live data',t=>{
 const f=fixture(t),old=f.generation(21),survivor=f.generation(22,{registered:false});fs.rmSync(old.directory,{recursive:true});
 fs.writeFileSync(path.join(f.options.home,'today'),'KEEP CURRENT');const original=fs.readFileSync(f.policyFile),before=tree(f.options.home);
 const plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.equal(plan.canApply,true,JSON.stringify(plan.issues));assert.equal(plan.missing.length,1);assert.deepEqual(plan.discovered,[survivor.id]);assert.equal(fs.readFileSync(f.policyFile).equals(original),true);
 const result=maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies),policy=JSON.parse(fs.readFileSync(f.policyFile));
 assert.deepEqual(result.retained,[survivor.id]);assert.equal(typeof result.freeSpaceChange,'number');assert.equal(policy.unavailableGenerations[0].verified,false);assert.equal(policy.unavailableGenerations[0].receiptHash,old.receiptHash);assert.equal(policy.generations[0].receiptHash,survivor.receiptHash);assert.equal(tree(f.options.home).hash,before.hash);assert.equal(fs.existsSync(old.directory),false);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(path.dirname(result.receiptFile),'policy-before.json'))),JSON.parse(original));
 assert.deepEqual(helper.retainGeneration(packages.readJob(old.file)),{retained:false,unavailable:true,recordedByMaintenance:true});
 assert.throws(()=>maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies),/changed/);
});
test('maintenance preserves changed receipts and incomplete or unowned recovery trees',t=>{
 const f=fixture(t),row=f.generation(21);fs.writeFileSync(path.join(row.directory,'data-1','private'),'CHANGED');
 const before=fs.readFileSync(f.policyFile),plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.equal(plan.canApply,false);assert.match(plan.issues[0].error,/data differs/);
 assert.throws(()=>maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies),/inspection/);assert.deepEqual(fs.readFileSync(f.policyFile),before);
});
test('lost recovery without a verified survivor cannot be normalized into success',t=>{
 const f=fixture(t),row=f.generation(21);fs.rmSync(row.directory,{recursive:true});const plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.equal(plan.canApply,false);assert.ok(plan.issues.some(row=>row.kind==='missing-recovery'));
});
test('stale plans and active updates block writes; completed maintenance keeps the newest two generations',t=>{
 const f=fixture(t),old=f.generation(21),second=f.generation(22),newest=f.generation(23);let plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.deepEqual(plan.retire,[old.id]);
 const job=packages.readJob(newest.file);packages.writeJob(newest.file,{phase:'prepared'});assert.throws(()=>maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies),/changed/);plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.equal(plan.canApply,false);
 packages.writeJob(newest.file,{phase:'complete'});plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);const applied=maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies);assert.deepEqual(applied.retired,[old.id]);assert.deepEqual(applied.retained.sort(),[second.id,newest.id].sort());assert.equal(fs.existsSync(old.directory),false);assert.equal(packages.readJob(newest.file).id,job.id);
});
test('maintenance archives complete retired receipts and a bound intent before removing a generation',t=>{
 const f=fixture(t),old=f.generation(21),second=f.generation(22),newest=f.generation(23),originalPolicy=fs.readFileSync(f.policyFile,'utf8'),originalReceipt=fs.readFileSync(old.receiptFile,'utf8');
 const plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies),result=maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies);
 const operation=path.dirname(result.receiptFile),intentFile=path.join(operation,'recovery-retirement-intent.json'),intent=JSON.parse(fs.readFileSync(intentFile,'utf8'));
 assert.deepEqual(intent.policyBefore,JSON.parse(originalPolicy));assert.equal(intent.planDigest,plan.planDigest);
 assert.equal(intent.retiredReceipts[0].raw,originalReceipt);assert.deepEqual(intent.retiredReceipts[0].receipt,JSON.parse(originalReceipt));assert.equal(intent.retiredReceipts[0].receiptHash,digest(originalReceipt));
 const completion=JSON.parse(fs.readFileSync(path.join(operation,'recovery-retirement.json'),'utf8'));assert.equal(completion.intentHash,fileDigest(intentFile));assert.deepEqual(completion.retired,[old.id]);assert.deepEqual(completion.retained.sort(),[second.id,newest.id].sort());
 assert.equal(fs.existsSync(old.directory),false);assert.equal(maintenance.maintenancePlan(f.root,f.options,f.dependencies).canApply,true);
});
test('interruption after recovery deletion cannot become absent history or silently replay',t=>{
 const f=fixture(t),old=f.generation(21),second=f.generation(22),newest=f.generation(23),originalReceipt=fs.readFileSync(old.receiptFile,'utf8');
 const survivors=[second,newest].map(row=>({directory:row.directory,hash:tree(row.directory).hash}));
 const remove=fs.rmSync;t.mock.method(fs,'rmSync',(directory,...args)=>{const result=remove(directory,...args);if(directory===old.directory)throw Error('synthetic interruption after removal, before policy save');return result;});
 const plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);
 assert.throws(()=>maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies),/synthetic interruption/);
 assert.equal(fs.existsSync(old.directory),false);const interruptedPolicy=fs.readFileSync(f.policyFile);assert.ok(JSON.parse(interruptedPolicy).generations.some(row=>row.id===old.id));
 const next=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.equal(next.canApply,false);assert.ok(next.issues.some(row=>row.kind==='interrupted-retirement'));assert.equal(next.missing.some(row=>row.id===old.id),false);
 const intentFile=path.join(f.root,'maintenance',plan.planDigest,'recovery-retirement-intent.json'),intent=JSON.parse(fs.readFileSync(intentFile,'utf8'));assert.equal(intent.retiredReceipts[0].raw,originalReceipt);
 assert.equal(fs.existsSync(path.join(path.dirname(intentFile),'recovery-retirement.json')),false);
 assert.throws(()=>maintenance.applyMaintenance(f.root,{...f.options,planDigest:next.planDigest},f.dependencies),/inspection/);
 assert.deepEqual(fs.readFileSync(f.policyFile),interruptedPolicy);assert.deepEqual(JSON.parse(interruptedPolicy).unavailableGenerations,[]);
 for(const survivor of survivors)assert.equal(tree(survivor.directory).hash,survivor.hash);
});
test('an interrupted retirement remains explicit after policy commit but before completion receipt',t=>{
 const f=fixture(t),old=f.generation(21);f.generation(22);f.generation(23);
 const rename=fs.renameSync;t.mock.method(fs,'renameSync',(source,target,...args)=>{if(path.basename(target)==='recovery-retirement.json')throw Error('synthetic completion receipt failure');return rename(source,target,...args);});
 const plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);
 assert.throws(()=>maintenance.applyMaintenance(f.root,{...f.options,planDigest:plan.planDigest},f.dependencies),/synthetic completion/);
 const policy=fs.readFileSync(f.policyFile);assert.equal(JSON.parse(policy).generations.some(row=>row.id===old.id),false);
 const next=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.equal(next.canApply,false);assert.equal(next.missing.length,0);assert.ok(next.issues.some(row=>row.kind==='interrupted-retirement'));
 assert.throws(()=>maintenance.applyMaintenance(f.root,{...f.options,planDigest:next.planDigest},f.dependencies),/inspection/);assert.deepEqual(fs.readFileSync(f.policyFile),policy);
});
test('maintenance rejects live-folder overlaps, wrong owner roots and linked metadata',t=>{
 const f=fixture(t);assert.throws(()=>maintenance.maintenancePlan(f.temp,f.options,f.dependencies),/bound/);
 assert.throws(()=>maintenance.maintenancePlan(f.root,{...f.options,recoveryRoots:[f.options.home]},f.dependencies),/overlaps/);
 const row=f.generation(21);const policy=JSON.parse(fs.readFileSync(f.policyFile));policy.generations[0].directory=f.options.home;policy.generations[0].receiptFile=path.join(f.options.home,'recovery.json');atomic(f.policyFile,policy);
 const plan=maintenance.maintenancePlan(f.root,f.options,f.dependencies);assert.equal(plan.canApply,false);assert.ok(plan.issues.length);
 assert.equal(fs.existsSync(row.directory),true);
});
