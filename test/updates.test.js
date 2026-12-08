import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import {sendTaskFeedback} from '../src/services/chats/task-feedback.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {spawn,spawnSync} from 'node:child_process';
import net from 'node:net';
import {Engine} from '../src/engine.js';
import {Updates} from '../src/services/updates/updates.js';
import {TerminalStore} from '../src/services/tools/terminals.js';
const {tree,atomic,digest,readJob,writeJob,spaceBudget,packagePaths}=createRequire(import.meta.url)('../desktop/updates/update-package.cjs');
const {supervise}=createRequire(import.meta.url)('../desktop/updates/update-helper.cjs');
test('helper readiness releases IPC before handoff while the independent helper stays alive',async t=>{
 const root=privateTemporaryDirectory(path.join(fs.realpathSync(os.tmpdir()),'proteus-helper-ipc-')),home=path.join(root,'data'),bundle=path.join(root,'candidate'),helper=path.join(bundle,'resources/app/desktop/updates/update-helper.cjs'),job=path.join(root,'job.json');
 fs.mkdirSync(home);fs.mkdirSync(path.dirname(helper),{recursive:true});
 fs.writeFileSync(helper,`const fs=require('node:fs');const file=process.argv[3];fs.writeFileSync(file+'.pid',String(process.pid));fs.writeFileSync(file+'.environment',JSON.stringify({cwd:process.cwd(),pipes:Object.keys(process.env).filter(key=>/crashpad/i.test(key)),provider:process.env.CODEX_HOME,node:process.env.ELECTRON_RUN_AS_NODE}));process.on('disconnect',()=>fs.writeFileSync(file+'.detached','yes'));if(process.env.PROTEUS_UPDATE_READINESS_PROGRESS==='1')process.send({readiness:{jobId:'synthetic-helper',phase:'candidate-verification'}});process.send({ready:'synthetic-helper'});setInterval(()=>{},1000);`);
 let helperPid,parent,parentClosed=Promise.resolve();
 t.after(async()=>{
  if(parent&&parent.exitCode===null&&parent.signalCode===null)parent.kill('SIGKILL');
  await parentClosed;
  if(!helperPid&&fs.existsSync(job+'.pid'))helperPid=Number(fs.readFileSync(job+'.pid','utf8'));
  if(helperPid){
   try{process.kill(helperPid,'SIGTERM');}catch(error){if(error.code!=='ESRCH')throw error;}
   const deadline=Date.now()+5000;
   while(true){
    try{process.kill(helperPid,0);}catch(error){if(error.code==='ESRCH')break;throw error;}
    assert.ok(Date.now()<deadline,'the owned helper must exit before its fixture is removed');
    await new Promise(resolve=>setTimeout(resolve,25));
   }
  }
  fs.rmSync(root,{recursive:true,force:true,maxRetries:10,retryDelay:50});
 });
 const script=`import {Updates} from ${JSON.stringify(new URL('../src/services/updates/updates.js',import.meta.url).href)};const u=new Updates({home:${JSON.stringify(home)},engine:{}},{platform:'linux'});await u.spawnHelper({id:'synthetic-helper',file:${JSON.stringify(job)},candidate:{bundle:${JSON.stringify(bundle)},executable:process.execPath}},true);await new Promise(r=>setTimeout(r,200));console.log(JSON.stringify(u.helperReadiness));u.close();`;
 parent=spawn(process.execPath,['--input-type=module','-e',script],{stdio:['ignore','pipe','pipe'],env:{...process.env,CHROME_CRASHPAD_PIPE_NAME:'synthetic-pipe',ELECTRON_CRASHPAD_PIPE_NAME:'synthetic-pipe',CODEX_HOME:'/synthetic/preserved-codex'}});parentClosed=new Promise(resolve=>parent.once('close',resolve));let errors='',diagnostics='';parent.stderr.on('data',chunk=>errors+=chunk);parent.stdout.on('data',chunk=>diagnostics+=chunk);
 const code=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Helper IPC kept the parent alive')),4000);parent.once('error',reject);parent.once('exit',code=>{clearTimeout(timer);resolve(code);});});
 helperPid=Number(fs.readFileSync(job+'.pid','utf8'));assert.equal(code,0,errors);const readiness=JSON.parse(diagnostics);assert.equal(readiness.state,'ready');assert.equal(readiness.budgetMs,15000);assert.ok(readiness.stages.some(row=>row.phase==='candidate-verification'));assert.doesNotMatch(diagnostics,/synthetic-pipe|preserved-codex/);assert.equal(fs.readFileSync(job+'.detached','utf8'),'yes');assert.deepEqual(JSON.parse(fs.readFileSync(job+'.environment','utf8')),{cwd:root,pipes:[],provider:'/synthetic/preserved-codex',node:'1'});assert.doesNotThrow(()=>process.kill(helperPid,0),'helper remains independent after the host closes');
});
function fixture(t){
 const root=privateTemporaryDirectory(path.join(fs.realpathSync(os.tmpdir()),'proteus-updates-')),home=path.join(root,'data'),installation=path.join(root,'installed'),candidate=path.join(root,'candidate');
 for(const dir of [home,installation,candidate])fs.mkdirSync(dir);fs.writeFileSync(path.join(installation,'identity'),'old');fs.writeFileSync(path.join(candidate,'identity'),'new');
 const inspect=bundle=>{const old=fs.readFileSync(path.join(bundle,'identity'),'utf8')==='old';return {bundle,executable:path.join(bundle,'Proteus'),sourceFingerprint:(old?'a':'b').repeat(64),buildRevision:old?'baseline':'candidate',version:'synthetic',signing:{kind:'synthetic'},...tree(bundle)};};
 const engine=new Engine(home),service={home,engine,catalogs:{},notify(){},windowCount:()=>1},calls=[];
 const controller=new Updates(service,{installation,browserHome:home,packaged:true,platform:'linux',inspect,test:async candidate=>({passed:true,hash:candidate.hash}),launchHelper:job=>calls.push(job),quit:()=>calls.push('quit')});
 t.after(async()=>{await controller.close();await engine.close();fs.rmSync(root,{recursive:true,force:true,maxRetries:10});});
 atomic(controller.policyFile,{schemaVersion:1,home:controller.ownerHome,installation:controller.installation,auditedAt:new Date().toISOString(),generations:[]});
 const run=engine.createRun({schemaVersion:1,id:'update-chat',name:'Synthetic update',enabled:false,cron:'0 9 * * *',timezone:'UTC',provider:'rehearsal',model:'',workspace:{cwd:home,additionalDirectories:[]},misfire:'skip',prompt:'Synthetic; no model called.'},'chat',null,{deferStart:true});run.status='completed';delete run.deferredStart;engine.persist(run);
 return {root,home,installation,candidate,inspect,engine,service,controller,calls,run};
}
async function prepare(f){return (await f.controller.handle({action:'prepare',candidate:f.candidate,sourceFingerprint:'b'.repeat(64)},f.run.id)).job;}
async function handoff(f,job){return f.controller.handle({action:'handoff',id:job.id,expectedRevision:job.revision,checkpoint:'Completed synthetic checks. Verify the restored app and remaining work.'},f.run.id);}
function existingRecoveries(f){
 const policy=JSON.parse(fs.readFileSync(f.controller.policyFile,'utf8'));
 const rows=[1,2].map(index=>{
  const id=`00000000-0000-4000-8000-00000000000${index}`,directory=path.join(path.dirname(f.controller.policyFile),'recoveries',id),at=`2026-01-0${index}T00:00:00Z`;
  fs.mkdirSync(directory,{recursive:true});fs.cpSync(f.installation,path.join(directory,'Proteus.app'),{recursive:true});fs.cpSync(f.home,path.join(directory,'data-0'),{recursive:true});
  const receiptFile=path.join(directory,'recovery.json');atomic(receiptFile,{schemaVersion:1,verified:true,at,previous:f.inspect(f.installation),app:'Proteus.app',roots:[{root:f.home,...tree(path.join(directory,'data-0'))}]});
  return {id,directory,at,receiptFile,receiptHash:digest(fs.readFileSync(receiptFile)),verified:true,eligible:true};
 });atomic(f.controller.policyFile,{...policy,generations:rows});return rows;
}

test('update handoff waits for terminal startup, then the attached child, before graceful quit',async t=>{
 const f=fixture(t);let supply,exit;
 const terminals=new TerminalStore(f.home,{workspaceFiles:{roots:()=>({roots:[{id:'test',path:f.home,available:true}]}),resolve:()=>({root:{id:'test'},resolved:f.home,relative:''})},spawnPty:()=>new Promise(resolve=>{supply=resolve;})});
 t.after(()=>terminals.dispose());
 f.controller.blockers=()=>terminals.updateBlockers({details:true});
 f.controller.endTerminals=ids=>terminals.endUpdateTerminals(ids);
 const job=await prepare(f);await handoff(f,job);
 const opening=terminals.create();
 await f.controller.advance();assert.equal(f.calls.length,0);assert.match(f.controller.status().job.blocker,/still opening/);
 supply({ownsProcessTree:true,onData:()=>({dispose(){}}),onExit(fn){exit=fn;return {dispose(){}};},close:async()=>exit({exitCode:0})});
 const session=await opening;
 await f.controller.advance();assert.equal(f.calls.length,0);assert.match(f.controller.status().job.blocker,/still attached/);
 const current=f.controller.status().job;
 const block=current.idle.blockers.find(item=>item.kind==='terminal');
 assert.equal(block.terminalId,session.id);
 assert.equal(block.title,'Default shell');
 assert.equal(block.directory,f.home);
 const request={action:'end-blocking-terminals',id:job.id,expectedRevision:current.revision,terminalIds:[session.id]};
 await assert.rejects(f.controller.handle(request,f.run.id),/Review and end blocking shells/);
 await assert.rejects(f.controller.handle({...request,terminalIds:['stale']}),/blocking terminals changed/);
 assert.equal(terminals.blockingSessions().length,1);
 const ended=await f.controller.handle(request);
 assert.equal(ended.ended[0].ended,true);
 assert.equal(ended.status.job.id,job.id);
 await f.controller.advance();assert.ok(f.calls.includes('quit'));
});

test('completed updater card clears an old idle blocker while preserving real failure evidence',async t=>{
 const f=fixture(t);await prepare(f);writeJob(f.controller.file,{phase:'waiting-for-idle',blocker:'A model turn is active.'});assert.match(f.controller.status().job.blocker,/final idle check/);
 writeJob(f.controller.file,{phase:'complete',outcome:'updated',error:'Retained diagnostic',blocker:'A model turn is active.'});const status=f.controller.status();assert.equal(status.job.blocker,null);assert.equal(status.job.error,'Retained diagnostic');assert.equal(status.job.outcome,'updated');
 writeJob(f.controller.file,{phase:'attention',blocker:'Inspect uncertain continuation before retrying.'});assert.match(f.controller.status().job.blocker,/uncertain continuation/);
});

test('installed baseline helper path still arms the organized helper and acknowledges readiness',async t=>{
 const f=fixture(t);await prepare(f);const job=readJob(f.controller.file);
 writeJob(job.file,{phase:'waiting-for-idle'});
 // The compatibility launcher is real; this fixture has no signed Electron
 // bundle, so only its synthetic package inspector is injected by the test.
 const preload=path.join(f.root,'synthetic-inspector.cjs');
 fs.writeFileSync(preload,`const p=require(${JSON.stringify(fileURLToPath(new URL('../desktop/updates/update-package.cjs',import.meta.url)))});p.inspectPackage=bundle=>({...p.tree(bundle,{entries:true}),installationHash:p.tree(bundle).hash});`);
 const child=spawn(process.execPath,['--require',preload,fileURLToPath(new URL('../desktop/update-helper.cjs',import.meta.url)),'arm',job.file],{stdio:['ignore','ignore','pipe','ipc']});
 t.after(()=>{try{child.kill('SIGKILL');}catch{}});
 let errors='';child.stderr.on('data',chunk=>errors+=chunk);
 const exited=new Promise(resolve=>child.once('exit',resolve));
 const ready=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Legacy helper launcher did not acknowledge readiness: '+errors)),4000);
  child.once('message',message=>{clearTimeout(timer);resolve(message);});
  child.once('error',error=>{clearTimeout(timer);reject(error);});
  child.once('exit',code=>{clearTimeout(timer);reject(Error('Legacy helper exited early: '+code+' '+errors));});
 });
 assert.equal(ready.ready,job.id);
 assert.equal(readJob(job.file).helperPid,child.pid);
 writeJob(job.file,{phase:'cancelled'});
 const code=await Promise.race([exited,new Promise(resolve=>{const timer=setTimeout(()=>resolve('timeout'),4000);timer.unref();})]);
 assert.equal(code,1,errors);assert.match(errors,/cancelled before shutdown/);
});

test('Engine Room can update without a model chat and still waits for unrelated active work',async t=>{
 const f=fixture(t),job=(await f.controller.handle({action:'prepare',candidate:f.candidate,sourceFingerprint:'b'.repeat(64)})).job;
 await f.controller.handle({action:'handoff',id:job.id,expectedRevision:job.revision});assert.equal(f.controller.job().runId,null);
 f.run.status='running';await f.controller.advance();assert.equal(f.calls.length,0);
 f.run.status='completed';await f.controller.advance();assert.ok(f.calls.includes('quit'));
 const saved=writeJob(f.controller.file,{phase:'verifying'}),before=JSON.stringify(f.run.events);
 // A successful compatible rollback uses the original installed identity.
 const result=await f.controller.recovery({action:'resume',id:saved.id,secret:saved.secret,outcome:'rollback'});
 assert.equal(result.accepted,true);assert.equal(result.delivery.kind,'desktop');assert.equal(f.engine.updateBarrier,false);assert.equal(JSON.stringify(f.run.events),before);
});
test('handoff waits for a settled turn, records authorization and never quits inside the tool call',async t=>{
 const f=fixture(t),job=await prepare(f);f.run.status='running';f.engine.persist(f.run);await handoff(f,job);assert.equal(f.calls.length,0);await f.controller.advance();assert.equal(f.calls.length,0);assert.match(f.controller.status().job.blocker,/running/);
 f.run.status='completed';f.engine.persist(f.run);await f.controller.advance();assert.equal(f.calls.length,2);assert.equal(f.calls[0].phase,'waiting-for-idle');assert.equal(readJob(f.controller.file).phase,'stopping');assert.equal(f.calls[1],'quit');assert.equal(f.engine.updateBarrier,true);assert.ok(readJob(f.controller.file).authorization.at);
});
test('new input before handoff cancels the checkpoint; durable recovery input stays queued behind the barrier',async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));f.controller.newInput();assert.equal(f.controller.status().job.phase,'prepared');assert.equal(f.engine.updateBarrier,false);
 const job=f.controller.status().job;await handoff(f,job);await f.controller.advance();writeJob(f.controller.file,{phase:'verifying'});
 await f.engine.send(f.run.id,'User message arriving during verified restart','queue','synthetic-user');assert.equal(f.run.status,'queued');assert.equal(f.engine.running.size,0);assert.equal(f.run.events.at(-1).text,'User message arriving during verified restart');
});
test('owner keeps running when the armed helper stopped during preservation',async t=>{
 const f=fixture(t);const quits=[];f.controller.quit=()=>quits.push('quit');
 const dead=spawnSync(process.execPath,['-e','process.stdout.write(String(process.pid))'],{encoding:'utf8'});const deadPid=Number(dead.stdout);
 f.controller.launchHelper=job=>{writeJob(job.file,{helperPid:deadPid});};
 await handoff(f,await prepare(f));await f.controller.advance();
 const job=readJob(f.controller.file);
 assert.equal(job.phase,'prepared');assert.match(job.blocker,/helper stopped before shutdown/);
 assert.deepEqual(quits,[]);assert.equal(f.engine.updateBarrier,false);
});
test('recovery history hashing yields to the event loop and matches the synchronous digest',async()=>{
 const {hashEventsAsync}=await import('../src/services/updates/updates.js');
 let serialized=0,observed;
 const events=Array.from({length:50},(_,index)=>({role:'assistant',get text(){serialized++;return 'event '+index;}}));
 // Use the same event-loop phase as the hash loop and force a yield after each record.
 const checkpoint=setImmediate(()=>{observed=serialized;});
 let sliced;
 try{sliced=await hashEventsAsync(events,events.length,-1);}finally{clearImmediate(checkpoint);}
 assert.ok(observed>0&&observed<events.length,'other work runs between hashing slices');
 assert.equal(sliced,digest(JSON.stringify(events)));
 assert.notEqual(await hashEventsAsync(events,49,1e9),sliced);
});
test('recovery preservation check matches the sync check, shares concurrent requests and rehashes later requests',async t=>{
 const f=fixture(t);
 for(let index=0;index<400;index++)f.run.events.push({role:'assistant',text:'synthetic history '+index+' '+'x'.repeat(4000),at:new Date(0).toISOString()});
 f.engine.persist(f.run);
 await handoff(f,await prepare(f));await f.controller.advance();
 const job=readJob(f.controller.file);assert.equal(job.phase,'stopping');
 const expected=f.controller.verifyPreservation(job);
 const [first,second]=await Promise.all([f.controller.verifyPreservationAsync(job),f.controller.verifyPreservationAsync(job)]);
 assert.deepEqual(first,expected);assert.deepEqual(second,expected);
 assert.equal(f.controller.preservedHistoryCheck,null,'completed checks are not reused');
 // Every later request rehashes and rejects altered pre-restart history.
 f.run.events[3]={...f.run.events[3],text:'altered'};
 await assert.rejects(f.controller.verifyPreservationAsync(job),/event history or effective configuration changed/);
 assert.equal(f.controller.preservedHistoryCheck,null,'a failed check is not reused by later retries');
});
test('updating preserves the saved Claude setup-token mode and checks Keychain metadata',async t=>{
 const f=fixture(t);
 let mode='setup-token',credentialState='present',inspections=0;
 f.service.claudeSetupToken={
  status:()=>({supported:true,mode}),
  async credentialStatus(){inspections++;return {credentialState};},
  read(){assert.fail('Update verification must not read a credential');},
 };
 await handoff(f,await prepare(f));await f.controller.advance();
 const job=readJob(f.controller.file);
 assert.equal(job.phase,'stopping');
 assert.deepEqual(f.controller.preservationReceipt(job).claudeAuthentication,{mode:'setup-token',credentialPresent:true});
 await f.controller.verifyPreservationAsync(job);
 mode='claude-code';
 await assert.rejects(f.controller.verifyPreservationAsync(job),/Claude authentication mode changed/);
 mode='setup-token';
 credentialState='missing';
 await assert.rejects(f.controller.verifyPreservationAsync(job),/setup token item is missing/);
 assert.equal(inspections,3);
});
test('updating a Mac using ordinary Claude sign-in does not inspect Keychain',async t=>{
 const f=fixture(t);
 f.service.claudeSetupToken={
  status:()=>({supported:true,mode:'claude-code'}),
  credentialStatus:()=>assert.fail('Ordinary Claude sign-in needs no setup-token metadata'),
 };
 await handoff(f,await prepare(f));await f.controller.advance();
 const job=readJob(f.controller.file);
 assert.deepEqual(f.controller.preservationReceipt(job).claudeAuthentication,{mode:'claude-code'});
 await f.controller.verifyPreservationAsync(job);
});
test('preservation records the completed renderer checkpoint before helper handoff',async t=>{
 const f=fixture(t);let descriptor={id:'document:'+('d'.repeat(64)),type:'document',documentId:'d'.repeat(64),chatId:'chat-a'};
 f.service.context={config:()=>({workspaces:[]})};f.service.workspaceProjects={read:()=>({projects:[]})};
 f.service.contentTabs={read:()=>({scopes:{'chat:chat-a':{tabs:[descriptor]}}})};
 let checkpointed=false;
 f.service.prepareUpdateCheckpoint=async()=>{await Promise.resolve();descriptor={...descriptor,hidden:true};checkpointed=true;};
 const launch=f.controller.launchHelper;f.controller.launchHelper=job=>{assert.equal(checkpointed,true);return launch(job);};
 await handoff(f,await prepare(f));await f.controller.advance();
 assert.equal(readJob(f.controller.file).phase,'stopping');
 assert.equal(f.controller.verifyPreservation(readJob(f.controller.file)).navigation.tabs,1);
 descriptor={...descriptor,chatId:'other-chat'};
 assert.throws(()=>f.controller.verifyPreservation(readJob(f.controller.file)),/Saved tab membership/,'a real association change must still fail preservation');
 const failed=f.controller.status().navigationVerification;assert.ok(failed.totalDifferences>0);
 delete f.controller.navigationVerificationJobId;delete f.controller.navigationVerification;
 assert.deepEqual(f.controller.status().navigationVerification,failed,'restart can recover the bounded comparison from its job receipt');
 assert.equal(f.controller.navigationStatus({...readJob(f.controller.file),id:'other-job'}),null,'another job cannot inherit the comparison');
});
test('a failed final renderer checkpoint leaves the app open and releases the barrier',async t=>{
 const f=fixture(t);f.service.prepareUpdateCheckpoint=async()=>{throw Error('Synthetic renderer did not save');};
 await handoff(f,await prepare(f));await assert.rejects(f.controller.advance(),/Synthetic renderer/);
 assert.equal(f.controller.status().job.phase,'prepared');assert.equal(f.engine.updateBarrier,false);assert.deepEqual(f.calls,[]);
});
test('new input during the renderer checkpoint prevents helper launch and Quit',async t=>{
 const f=fixture(t);f.service.prepareUpdateCheckpoint=async()=>{f.controller.newInput();};
 await handoff(f,await prepare(f));await f.controller.advance();
 assert.equal(f.controller.status().job.phase,'prepared');assert.equal(f.engine.updateBarrier,false);assert.deepEqual(f.calls,[]);
});
test('task feedback in another chat preserves handoff but its queued work still blocks restart',async t=>{
 const f=fixture(t);f.engine.drain=async()=>{};
 const parent=f.engine.createRun({...f.run.schedule,id:'feedback-parent'},'chat',null,{deferStart:true});parent.status='completed';delete parent.deferredStart;f.engine.persist(parent);
 await handoff(f,await prepare(f));await sendTaskFeedback(f.engine,parent,'Returned task data, not authorization',{id:'owner-feedback'});
 assert.equal(f.controller.status().job.phase,'waiting-for-idle');assert.equal(parent.status,'queued');await f.controller.advance();assert.equal(f.calls.length,0);assert.match(f.controller.status().job.blocker,/queued/);
 parent.status='completed';f.engine.persist(parent);await f.controller.advance();assert.equal(readJob(f.controller.file).phase,'stopping');assert.equal(f.calls.at(-1),'quit');
});
test('task feedback into the updating chat itself still requires a fresh checkpoint',async t=>{
 const f=fixture(t);f.engine.drain=async()=>{};await handoff(f,await prepare(f));await sendTaskFeedback(f.engine,f.run,'Returned verification data',{id:'updater-feedback'});assert.equal(f.controller.status().job.phase,'prepared');assert.match(f.controller.status().job.blocker,/New user input/);
});
test('a JSON-shaped feedback claim cannot impersonate internal task provenance',async t=>{
 const f=fixture(t);f.engine.drain=async()=>{};
 const parent=f.engine.createRun({...f.run.schedule,id:'human-parent'},'chat',null,{deferStart:true});parent.status='completed';delete parent.deferredStart;f.engine.persist(parent);
 await handoff(f,await prepare(f));await f.engine.send(parent.id,'An actual new instruction','queue','human-message',undefined,undefined,{source:'owner task feedback'});assert.equal(f.controller.status().job.phase,'prepared');assert.equal(f.engine.updateBarrier,false);
});
test('verified restart and rollback queue the same original chat exactly once and preserve ordering',async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{phase:'verifying'});
 await f.engine.send(f.run.id,'New input first','queue','new-input');
 const args={action:'resume',id:job.id,secret:job.secret,outcome:'rollback'};
 const first=await f.controller.recovery(args),second=await f.controller.recovery(args);assert.equal(first.accepted,true);assert.equal(second.accepted,true);
 assert.equal(f.run.events.filter(event=>event.data?.delivery?.id===job.continuationId).length,1);assert.equal(f.run.id,job.runId);assert.ok(f.run.events.findIndex(event=>event.data?.delivery?.id==='new-input')<f.run.events.findIndex(event=>event.data?.delivery?.id===job.continuationId));assert.match(f.run.events.find(event=>event.data?.delivery?.id===job.continuationId).text,/compatible rollback/);assert.equal(f.engine.updateBarrier,false);
});
test('recovery preserves changed permission/session boundaries and refuses ambiguous delivery replay',async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{phase:'verifying'});f.run.chatPermissionRevision='new-permissions';f.engine.persist(f.run);
 const result=await f.controller.recovery({action:'resume',id:job.id,secret:job.secret});assert.equal(result.ambiguous,true);assert.equal(f.run.events.length,1);assert.equal(f.engine.updateBarrier,true);
});
test('independent supervisor verifies recovery data, rolls back once and resumes without restoring old data over new state',async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{ownerPid:99999999});let verifications=0,resumed;
 await supervise(job.file,{inspect:f.inspect,request:async()=>{},launchApp:()=>({}),verify:async(job,identity)=>{verifications++;fs.writeFileSync(path.join(f.home,'new-record'),'retained across compatible rollback');if(identity.buildRevision==='candidate')throw Error('Synthetic failed health');return {at:new Date().toISOString()};},resumeChat:async(job,outcome)=>{resumed={job,outcome};return writeJob(job.file,{phase:'complete',outcome,error:null});}});
 assert.equal(verifications,2);assert.equal(resumed.outcome,'rollback');assert.equal(fs.readFileSync(path.join(f.installation,'identity'),'utf8'),'old');assert.equal(fs.readFileSync(path.join(f.home,'new-record'),'utf8'),'retained across compatible rollback');
 const generation=path.join(job.recoveryRoot,job.id),receipt=JSON.parse(fs.readFileSync(path.join(generation,'recovery.json'),'utf8'));assert.equal(receipt.verified,true);assert.equal(fs.readdirSync(job.recoveryRoot).length,1);assert.equal(readJob(job.file).phase,'complete');
 const saved=readJob(job.file);assert.equal(saved.error,null);assert.equal(saved.failureHistory.length,1);assert.equal(saved.failureHistory[0].phase,'verifying');assert.equal(JSON.parse(fs.readFileSync(saved.failureHistory[0].receiptFile)).error,'Synthetic failed health');assert.match(saved.checkpoint,/Supervisor failure during verifying: Synthetic failed health/);assert.equal(f.controller.status().job.error,'Synthetic failed health');
});

test('both existing recoveries survive a new pre-replacement capture failure',async t=>{
 const f=fixture(t),old=existingRecoveries(f),policy=fs.readFileSync(f.controller.policyFile);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{ownerPid:99999999});
 await supervise(job.file,{inspect:bundle=>{if(bundle===f.installation+'.next-'+job.id)throw Error('Synthetic replacement-stage failure');return f.inspect(bundle);},launchApp:()=>({}),verify:async()=>({at:new Date().toISOString()}),resumeChat:async job=>writeJob(job.file,{phase:'complete',outcome:'rollback'})});
 assert.equal(readJob(job.file).failedBeforeReplacement,true);assert.deepEqual(fs.readFileSync(f.controller.policyFile),policy);
 for(const row of old)assert.equal(digest(fs.readFileSync(row.receiptFile)),row.receiptHash);
});

test('new recovery verification failure preserves both existing recovery generations',async t=>{
 const f=fixture(t),old=existingRecoveries(f),policy=fs.readFileSync(f.controller.policyFile);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{ownerPid:99999999});
 await assert.rejects(supervise(job.file,{inspect:f.inspect,launchApp:()=>({}),verify:async job=>{fs.writeFileSync(path.join(job.recovery,'data-0','unexpected'),'Synthetic snapshot corruption');return {at:new Date().toISOString()};},resumeChat:async()=>{throw Error('Unverified recovery must not complete');}}),/Recovery data differs/);
 assert.deepEqual(fs.readFileSync(f.controller.policyFile),policy);for(const row of old)assert.equal(digest(fs.readFileSync(row.receiptFile)),row.receiptHash);
 assert.equal(readJob(job.file).phase,'attention');
});

test('retirement follows verified new recovery and live health, retaining exactly the newest two',async t=>{
 const f=fixture(t),old=existingRecoveries(f);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{ownerPid:99999999});
 await supervise(job.file,{inspect:f.inspect,launchApp:()=>({}),verify:async job=>{for(const row of old)assert.equal(digest(fs.readFileSync(row.receiptFile)),row.receiptHash);assert.equal(fs.readdirSync(job.recoveryRoot).length,3);return {at:new Date().toISOString()};},resumeChat:async job=>writeJob(job.file,{phase:'complete',outcome:'updated'})});
 const policy=JSON.parse(fs.readFileSync(f.controller.policyFile,'utf8'));assert.deepEqual(policy.generations.map(row=>row.id).sort(),[old[1].id,job.id].sort());assert.equal(fs.existsSync(old[0].directory),false);assert.equal(fs.readdirSync(job.recoveryRoot).length,2);
 const receipt=JSON.parse(fs.readFileSync(path.join(path.dirname(job.file),'recovery-retirement.json'),'utf8'));assert.deepEqual(receipt.retired,[old[0].id]);assert.equal(receipt.retained.length,2);assert.equal(typeof receipt.freeSpaceChange,'number');
 const intent=JSON.parse(fs.readFileSync(path.join(path.dirname(job.file),'recovery-retirement-intent.json'),'utf8'));assert.equal(intent.retiredReceipts[0].receipt.previous.hash,job.previous.hash);
});

test('a restarted supervisor reconciles an interrupted atomic app replacement without another data snapshot',async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));await f.controller.advance();let job=readJob(f.controller.file);
 const recovery=path.join(job.recoveryRoot,job.id),replacement=f.installation+'.next-'+job.id;fs.mkdirSync(recovery,{recursive:true});fs.renameSync(f.installation,path.join(recovery,'Proteus.app'));fs.cpSync(job.candidate.bundle,replacement,{recursive:true});
 fs.cpSync(f.home,path.join(recovery,'data-0'),{recursive:true});
 job=writeJob(job.file,{phase:'installing',recovery,replacement,ownerPid:99999999,recoveryData:[{root:f.home,...tree(f.home)}],freeSpaceBefore:0});let launches=0;
 await supervise(job.file,{inspect:f.inspect,launchApp:()=>{launches++;return {};},verify:async()=>({at:new Date().toISOString()}),resumeChat:async job=>writeJob(job.file,{phase:'complete'})});
 assert.equal(launches,1);assert.equal(fs.readFileSync(path.join(f.installation,'identity'),'utf8'),'new');assert.equal(fs.readdirSync(recovery).filter(name=>name.startsWith('data')).length,1);assert.equal(readJob(job.file).phase,'complete');
 await supervise(job.file,{inspect:()=>{throw Error('A completed replacement must not run again.');}});
});

test('snapshot failure restarts the unchanged baseline and reports failure through the original continuation',{skip:process.platform==='win32'},async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{ownerPid:99999999});
 const server=net.createServer();await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(path.join(f.home,'unknown.sock'),resolve);});t.after(()=>new Promise(resolve=>server.close(resolve)));
 let launches=0,verified=0,resumes=0;
 await supervise(job.file,{inspect:bundle=>{if(bundle===f.installation)fs.writeFileSync(path.join(f.home,'runner.lock'),'99999999');return f.inspect(bundle);},launchApp:()=>{launches++;assert.equal(fs.readFileSync(path.join(f.installation,'identity'),'utf8'),'old');return {};},verify:async(j,identity)=>{verified++;assert.equal(identity.hash,job.previous.hash);assert.equal(j.failedBeforeReplacement,true);return {at:new Date().toISOString()};},resumeChat:async(j,outcome)=>{
  resumes++;assert.equal(outcome,'rollback');assert.match(j.checkpoint,/failed before application replacement.*unknown.sock/);
  const args={action:'resume',id:j.id,secret:j.secret,outcome};await f.controller.recovery(args);await f.controller.recovery(args);
  return writeJob(j.file,{phase:'complete',outcome});
 }});
 assert.equal(launches,1);assert.equal(verified,1);assert.equal(resumes,1);
 const saved=readJob(job.file);assert.equal(saved.failedBeforeReplacement,true);assert.match(saved.preInstallFailure.error,/unknown.sock/);assert.equal(saved.recovery,null);
 assert.match(f.controller.status().job.error,/unknown.sock/);
 const messages=f.run.events.filter(e=>e.data?.delivery?.id===job.continuationId);assert.equal(messages.length,1);assert.match(messages[0].text,/update failed before replacement; previous app restarted/);
 await supervise(job.file,{inspect:()=>{throw Error('Completed failed-preflight recovery must not run again.');}});
});
test('helper readiness failure leaves the host running and releases the final barrier',async t=>{
 const f=fixture(t);f.controller.launchHelper=()=>{throw Error('Synthetic runtime cannot launch.');};await handoff(f,await prepare(f));await assert.rejects(f.controller.advance(),/cannot launch/);assert.equal(f.controller.status().job.phase,'prepared');assert.equal(f.engine.updateBarrier,false);assert.equal(f.calls.length,0);
});
test('recovery barrier retains queued user input across process restart and dispatches only after release',async t=>{
 const f=fixture(t);f.engine.updateBarrier=true;await f.engine.send(f.run.id,'Retain this exact input','queue','retained-before-restart');await f.engine.close();
 const next=new Engine(f.home,{rehearsal:{run:async({emit})=>emit('assistant','Synthetic immediate provider; no model called.'),close(){}}},undefined,{recoveryBarrier:true});t.after(()=>next.close());const restored=next.getRun(f.run.id);assert.equal(restored.status,'queued');await next.drain();assert.equal(next.running.size,0);assert.equal(restored.nextPrompt,'Retain this exact input');next.updateBarrier=false;await next.drain();await Promise.all([...next.executions]);assert.equal(restored.status,'completed');assert.equal(restored.events.filter(event=>event.data?.delivery?.id==='retained-before-restart').length,1);
});
test('recovery health verifies every prior chat prefix while permitting new queued events',async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{phase:'verifying'});
 await f.engine.send(f.run.id,'New queued input','queue','preservation-new-input');
 const healthy=await f.controller.recovery({action:'verify',id:job.id,secret:job.secret});assert.deepEqual(healthy.preservation,{runs:1,events:1});
 f.run.events[0].text='Synthetic corruption of original event';f.engine.persist(f.run);
 await assert.rejects(f.controller.recovery({action:'verify',id:job.id,secret:job.secret}),/event history/);assert.equal(f.engine.updateBarrier,true);
});
test('recovery health independently rejects canonical project/tab loss before releasing the barrier',async t=>{
 const f=fixture(t),state={workspaces:[{id:'w',name:'Synthetic'}],projects:[{id:'p',workspaceId:'w',name:'Synthetic'}],scopes:{'project:p':{revision:1,tabs:[{id:'browser',type:'browser',url:'https://example.test'}]}}};
 Object.assign(f.controller.service,{context:{config:()=>state},workspaceProjects:{read:()=>state},contentTabs:{read:()=>state}});
 await handoff(f,await prepare(f));await f.controller.advance();const job=writeJob(f.controller.file,{phase:'verifying'});
 const healthy=await f.controller.recovery({action:'verify',id:job.id,secret:job.secret});assert.equal(healthy.preservation.navigation.tabs,1);assert.equal(healthy.preservation.navigation.projects,1);
 state.scopes['project:p'].tabs=[];
 await assert.rejects(f.controller.recovery({action:'verify',id:job.id,secret:job.secret}),/tab membership/);assert.equal(f.engine.updateBarrier,true);
});
test('update budgets sum copies on one volume and independently reject a full recovery volume',()=>{
 const options={exists:()=>true,stat:file=>({dev:file.startsWith('/recovery')?2:1}),statfs:file=>({bavail:file.startsWith('/recovery')?50:100,bsize:1}),reserve:10};
 const same=spaceBudget([{directory:'/install',bytes:30},{directory:'/stage',bytes:40}],options);assert.equal(same.length,1);assert.equal(same[0].needed,80);
 assert.throws(()=>spaceBudget([{directory:'/install',bytes:1},{directory:'/recovery',bytes:41}],options),/not enough space/);
});
test('attention recovery can release ordinary work only from a verified desktop app without replay',async t=>{
 const f=fixture(t);await handoff(f,await prepare(f));await f.controller.advance();let job=writeJob(f.controller.file,{phase:'attention',error:'Synthetic ambiguous continuation'});
 f.service.updateUIHealth=async()=>false;await assert.rejects(f.controller.handle({action:'resume-work',id:job.id,expectedRevision:job.revision}),/verification/);assert.equal(f.engine.updateBarrier,true);
 f.service.updateUIHealth=async()=>true;await f.controller.handle({action:'resume-work',id:job.id,expectedRevision:job.revision});assert.equal(f.engine.updateBarrier,false);job=readJob(f.controller.file);assert.equal(job.phase,'attention');assert.ok(job.ordinaryWorkResumedAt);assert.equal(f.run.events.length,1);
});
test('Linux supervised packaging uses the actual lowercase executable',t=>{
 const root=privateTemporaryDirectory(path.join(fs.realpathSync(os.tmpdir()),'proteus-update-paths-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.mkdirSync(path.join(root,'resources/app'),{recursive:true});fs.writeFileSync(path.join(root,'resources/app/package.json'),'{}');assert.equal(packagePaths(root,'linux').executable,path.join(root,'proteus'));
});
test('cancelled update staging retires before another preparation while receipts remain available',async t=>{
 const f=fixture(t),job=await prepare(f),file=f.controller.file,bundle=readJob(file).candidate.bundle;
 const cancelled=await f.controller.handle({action:'cancel',id:job.id,expectedRevision:job.revision});
 assert.equal(cancelled.job.phase,'cancelled');assert.equal(fs.existsSync(bundle),false);assert.equal(fs.existsSync(file),true);assert.ok(readJob(file).stagingRetirement.at);
 const next=await prepare(f);assert.notEqual(next.id,job.id);assert.equal(readJob(file).phase,'cancelled');
 const inventory=await f.controller.handle({action:'storage'});assert.equal(inventory.dryRun,true);assert.equal(inventory.jobs.length,2);assert.equal(inventory.jobs.filter(row=>row.files>0).length,1);
});
test('cancellation does not race an in-flight helper readiness check',async t=>{
 const f=fixture(t),job=await prepare(f);f.controller.busy=true;
 await assert.rejects(f.controller.handle({action:'cancel',id:job.id,expectedRevision:job.revision}),/check is running/);
 assert.equal(readJob(f.controller.file).phase,'prepared');assert.equal(fs.existsSync(readJob(f.controller.file).candidate.bundle),true);f.controller.busy=false;
});
test('package workers are bounded and shutdown waits for queued work without starting more',async t=>{
 const f=fixture(t);f.controller.packageQueue=new Promise(resolve=>setTimeout(resolve,20));
 const pending=Array.from({length:4},()=>f.controller.packageWork('inventoryStorage',f.controller.root,{home:f.home,installation:f.installation}).catch(error=>error.message));
 await assert.rejects(f.controller.packageWork('inventoryStorage',f.controller.root),/busy/);
 await f.controller.close();assert.deepEqual(await Promise.all(pending),Array(4).fill('The updater is closing.'));assert.equal(f.controller.packagePending,0);
});

test('live idle diagnostics follow statuses and lane-owned work without losing checkpoint reset semantics',async t=>{
 const f=fixture(t);const job=await prepare(f);f.run.status='running';f.engine.persist(f.run);await handoff(f,job);
 let live=f.controller.status().job;assert.equal(live.idle.blockers[0].chatId,f.run.id);assert.equal(live.idle.blockers[0].coordinator,true);
 f.run.status='completed';f.engine.persist(f.run);f.engine.backgroundRuns.set('synthetic-lane',{id:f.run.id});
 live=f.controller.status().job;assert.equal(live.idle.blockers[0].reasons[0].code,'background');await f.controller.advance();assert.equal(f.calls.length,0);
 f.engine.backgroundRuns.clear();f.run.capacityRetry={nextAttemptAt:'2026-11-04T00:00:00Z'};live=f.controller.status().job;assert.equal(live.idle.blockers[0].reasons[0].code,'capacity-retry');
 delete f.run.capacityRetry;f.controller.newInput();live=f.controller.status().job;assert.equal(live.phase,'prepared');assert.equal(live.idle.checkpointReviewRequired,true);assert.match(live.idle.nextStep,/Ending a turn alone/);assert.equal(f.calls.length,0);
 await handoff(f,live);live=f.controller.status().job;assert.equal(live.idle.checkpointReviewRequired,false);assert.deepEqual(live.idle.blockers,[]);await f.controller.advance();assert.ok(f.calls.includes('quit'));
});

test('maintenance operation receipts coalesce retries and expose busy state without blocking status',async t=>{
 const f=fixture(t),id='751ca392-cc14-4f17-8ab3-ed70ed0d4841';let complete,calls=0;
 f.controller.packageWork=async()=>{calls++;return new Promise(resolve=>{complete=resolve;});};
 const first=await f.controller.handle({action:'maintenance',operationId:id});assert.equal(first.state,'running');
 assert.equal(f.controller.status().operation.busy,true);assert.equal(f.controller.status().operation.maintenance.id,id);
 assert.deepEqual(await f.controller.handle({action:'maintenance',operationId:id}),first);assert.equal(calls,1);
 assert.equal((await f.controller.handle({action:'maintenance-status',id})).state,'running');
 complete({planDigest:'synthetic-plan',canApply:false});await f.controller.maintenanceTask;
 const done=await f.controller.handle({action:'maintenance-status',id});assert.equal(done.state,'complete');assert.equal(done.result.planDigest,'synthetic-plan');
 assert.equal(f.controller.status().operation.busy,false);assert.equal((await f.controller.handle({action:'maintenance',operationId:id})).state,'complete');assert.equal(calls,1);
});

test('a terminal pre-install attention failure permits a fresh supervised candidate without editing its evidence',async t=>{
 const f=fixture(t),first=await prepare(f);const failed=writeJob(f.controller.file,{phase:'attention',error:'Recovery verification failed; source and partial snapshot were preserved.',recovery:path.join(f.controller.root,'recoveries',first.id),helperPid:null});fs.mkdirSync(failed.recovery,{recursive:true});fs.writeFileSync(path.join(failed.recovery,'copy-0.json'),'preserved failure metadata');const original=fs.readFileSync(failed.file);
 const next=await prepare(f);assert.notEqual(next.id,failed.id);assert.equal(next.phase,'prepared');assert.deepEqual(fs.readFileSync(failed.file),original);assert.equal(fs.readFileSync(path.join(failed.recovery,'copy-0.json'),'utf8'),'preserved failure metadata');assert.equal(fs.readFileSync(path.join(f.installation,'identity'),'utf8'),'old');
});
