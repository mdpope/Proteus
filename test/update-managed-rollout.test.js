import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {ManagedUpdates} from '../src/services/updates/managed-updates.js';
import packages from '../desktop/updates/update-package.cjs';
import archives from '../desktop/updates/recovery-archive.cjs';
import migrations from '../desktop/updates/data-migrations.cjs';

const {atomic,digest,tree,fileDigest}=packages;
function temp(t){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-managed-fixture-')));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 return root;
}
const pause=()=>new Promise(resolve=>setImmediate(resolve));

test('a controller approval binds a release to its selected owner and failures return to the originating chat',async t=>{
 const root=temp(t),controller=randomUUID(),hostId=randomUUID(),operationId=randomUUID(),sourceCommit='a'.repeat(40);
 const pin={releaseId:'0.2.51-release',manifestDigest:'b'.repeat(64),channel:'stable'};
 const run={id:randomUUID(),trigger:'chat',schedule:{provider:'fixture'},status:'completed',events:[]},turn={controller:new AbortController()};
 let approved=false,attempts=0,remote=null;
 const engine={getRun:()=>run,runs:new Map([[run.id,run]]),running:new Map([[run.id,turn]]),providers:{},
  ask:async(_run,request)=>{assert.equal(request.details.managedApprovalRequired,true);return approved?'approve':'deny';},
  event:(_run,role,text,data)=>run.events.push({role,text,data}),
  send:async(_id,text,_mode,id)=>run.events.push({role:'user',text,data:{delivery:{id,state:'accepted'}}})
 };
 const service={engine,remote:{identity:()=>({hostId:controller})},peers:{list:()=>[{hostId,label:'Test desktop'}],
  request:async(id,method,args)=>{
   assert.equal(id,hostId);assert.equal(method,'updates.managed');
   if(args.action==='preview')return {pin,sourceCommit};
   if(args.action==='status')return remote||{state:'not-found'};
   assert.equal(args.action,'start');assert.deepEqual(args.pin,pin);
   attempts++;return remote={state:'failed',detail:'Package verification failed before replacement.'};
  }}};
 const rollout=new ManagedUpdates({root,service});
 t.after(()=>rollout.close());
 const preview=await rollout.controller({action:'rollout-preview',operationId,version:'0.2.51',sourceCommit,hostIds:[hostId]},run.id);
 const start={action:'rollout-start',operationId,planDigest:preview.planDigest};
 assert.equal((await rollout.controller(start,run.id)).state,'denied');assert.equal(attempts,0);
 approved=true;await rollout.controller(start,run.id);
 while(rollout.running)await pause();
 assert.equal(attempts,1);
 await rollout.refresh();
 assert.equal(run.events.filter(row=>row.data.managedUpdateFeedback).length,1);
 assert.match(run.events.find(row=>row.role==='user').text,/verification failed before replacement/);
 assert.equal((await rollout.controller({action:'rollout-status',operationId},run.id)).state,'closed');
 await assert.rejects(rollout.controller({...start,planDigest:'c'.repeat(64)},run.id),/plan digest/);
});

test('an older recovery compresses only after a verified restore and can be extracted without touching live data',async t=>{
 const root=temp(t),home=path.join(root,'live-data'),installation=path.join(root,'live-app');
 fs.mkdirSync(home);fs.mkdirSync(installation);
 const policyFile=path.join(root,'policy.json'),generations=[];
 const inspect=bundle=>({bundle,...tree(bundle),sourceFingerprint:'a'.repeat(64),signing:{kind:'fixture'}});
 for(const day of [1,2]){
  const directory=path.join(root,'recovery-'+day),app=path.join(directory,'Proteus'),data=path.join(directory,'data-0');
  fs.mkdirSync(app,{recursive:true});fs.mkdirSync(data);
  fs.writeFileSync(path.join(app,'renderer'),'Old application');
  fs.writeFileSync(path.join(data,'history.json'),JSON.stringify('protected browser history '.repeat(4000)),{mode:0o640});
  const receiptFile=path.join(directory,'recovery.json'),at='2026-12-0'+day+'T00:00:00Z';
  atomic(receiptFile,{schemaVersion:1,verified:true,at,previous:{...inspect(app),bundle:installation},app:'Proteus',roots:[{root:home,...tree(data)}]});
  generations.push({id:randomUUID(),directory,receiptFile,receiptHash:fileDigest(receiptFile),at,eligible:true,verified:true});
 }
 atomic(policyFile,{schemaVersion:1,home,installation,generations,auditedAt:'2026-12-03T00:00:00Z'});
 const latest=generations[1],job={home,installation,recoveryPolicy:policyFile,recovery:latest.directory,phase:'complete',outcome:'updated',health:{verified:true}};
 const compressed=await archives.compressPreviousRecovery(job,{inspect});
 assert.equal(compressed.state,'complete');
 assert.ok(compressed.compressedBytes<compressed.sourceBytes/10);
 assert.equal(fs.existsSync(path.join(generations[0].directory,'data-0')),false);
 assert.equal(fs.existsSync(path.join(latest.directory,'data-0')),true);
 const restore=path.join(root,'disposable-restore');
 assert.equal((await archives.extractVerifiedRecovery(generations[0],restore,job,{inspect})).verified,true);
 assert.deepEqual(tree(path.join(restore,'data-0')),tree(path.join(latest.directory,'data-0')));
 assert.deepEqual(fs.readdirSync(home),[]);
 fs.appendFileSync(path.join(generations[0].directory,'recovery-data.tar.gz'),'changed');
 await assert.rejects(archives.extractVerifiedRecovery(generations[0],path.join(root,'reject'),job,{inspect}),/verification receipt/);
});

test('release data migration can resume and reverse only its recorded file changes',t=>{
 const root=temp(t),home=path.join(root,'owner');
 fs.mkdirSync(home);
 const settings=path.join(home,'settings.json'),other=path.join(home,'tabs.json');
 fs.writeFileSync(settings,'{"old":"value"}',{mode:0o600});fs.writeFileSync(other,'{"tabs":[3]}');
 const job={id:randomUUID(),home,file:path.join(root,'job.json'),previous:{hash:digest('before'),version:'0.2.50'},candidate:{hash:digest('after'),version:'0.2.51'}};
 const registry=[{id:'settings-renamed',version:'0.2.51',files:{'settings.json':value=>({new:value.old})}}];
 assert.equal(migrations.applyDataMigrations(job,registry).state,'applied');
 assert.equal(JSON.parse(fs.readFileSync(settings)).new,'value');
 assert.equal(migrations.applyDataMigrations(job,registry).files,1);
 assert.equal(migrations.rollbackDataMigrations(job).state,'rolled-back');
 assert.equal(fs.readFileSync(settings,'utf8'),'{"old":"value"}');
 assert.equal(fs.readFileSync(other,'utf8'),'{"tabs":[3]}');
 migrations.applyDataMigrations(job,registry);
 fs.writeFileSync(settings,'{"user":"changed"}');
 assert.throws(()=>migrations.rollbackDataMigrations(job),/requires review/);
 assert.equal(fs.readFileSync(settings,'utf8'),'{"user":"changed"}');
});
