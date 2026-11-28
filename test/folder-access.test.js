import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {randomUUID} from 'node:crypto';
import {Engine} from '../src/engine.js';import {requestFolderAccess,folderAccessTools} from '../src/services/chats/folder-access.js';import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import {ContextStore} from '../src/services/workspaces/context.js';
import {SettingsStore} from '../src/services/settings/settings.js';
import {ChatAttachmentStore} from '../src/services/chats/chat-attachments.js';
import {ChatAttachmentConsents} from '../src/services/chats/chat-attachment-consent.js';
import {createHash} from 'node:crypto';
const until=async predicate=>{for(let i=0;i<200;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,5));}throw Error('Folder approval did not settle.');};
function fixture(t,work){const home=fs.realpathSync(privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-folder-access-'))),cwd=path.join(home,'work'),extra=path.join(home,'extra');fs.mkdirSync(cwd);fs.mkdirSync(extra);let result,error;const engine=new Engine(path.join(home,'app'),{rehearsal:{acceptedMediaTypes:['image/png'],run:async({run,attachments,prompt})=>{try{result=await work({engine,run,extra,attachments,prompt});}catch(e){error=e;}}}},undefined,{permissionControls:true});t.after(async()=>{await engine.close();fs.rmSync(home,{recursive:true,force:true});});const schedule={schemaVersion:1,id:'folder-fixture',name:'Folder fixture',enabled:false,cron:'0 0 * * *',timezone:'UTC',provider:'rehearsal',model:'fixture',workspace:{cwd,additionalDirectories:[]},prompt:'Folder access fixture',misfire:'skip'};return {engine,schedule,extra,home,result:()=>result,error:()=>error};}
test('even Auto-approve requires explicit human approval, persists only the exact chat grant, and coalesces retry',async t=>{
 const operationId=randomUUID();let f=fixture(t,async({engine,run,extra})=>{const args={action:'request',operationId,folder:extra,access:'read-write',reason:'Inspect the native source'};const [a,b]=await Promise.all([requestFolderAccess(engine,run.id,args),requestFolderAccess(engine,run.id,args)]);assert.deepEqual(a,b);return a;});f.engine.permissions.setMode(f.schedule,'autopilot');const before=fs.readFileSync(f.engine.permissions.file);const run=f.engine.createRun(f.schedule,'chat');await until(()=>run.pending?.type==='permission');assert.equal(run.pending.details.kind,'folder-access');assert.deepEqual(run.pending.permissionChoices,[]);assert.equal(f.engine.describePermissions(run).chatFolders.length,0);f.engine.reply(run.id,'approve',run.pending.id);await until(()=>run.status==='completed');assert.equal(f.error(),undefined);assert.equal(f.result().granted,true);assert.deepEqual(f.engine.describePermissions(run).chatFolders,[{path:f.extra,access:'read-write'}]);assert.deepEqual(fs.readFileSync(f.engine.permissions.file),before);const saved=JSON.parse(fs.readFileSync(path.join(f.engine.home,'runs',run.id+'.json')));assert.equal(saved.folderAccessRequests[operationId].status,'granted');assert.deepEqual(saved.chatPermission.folders,[{path:f.extra,access:'read-write'}]);
});
test('denial saves no folder and operation reuse cannot change its scope',async t=>{const operationId=randomUUID();const f=fixture(t,async({engine,run,extra})=>{const args={action:'request',operationId,folder:extra,access:'read',reason:'Read required source'};const result=await requestFolderAccess(engine,run.id,args);assert.equal((await requestFolderAccess(engine,run.id,args)).status,'denied');await assert.rejects(requestFolderAccess(engine,run.id,{...args,access:'read-write'}),/different folder request/);return result;});const run=f.engine.createRun(f.schedule,'chat');await until(()=>run.pending);f.engine.reply(run.id,'deny',run.pending.id);await until(()=>run.status==='completed');assert.equal(f.result().granted,false);assert.deepEqual(f.engine.describePermissions(run).chatFolders,[]);});
test('scope changes while a human reviews invalidate the grant',async t=>{const f=fixture(t,({engine,run,extra})=>requestFolderAccess(engine,run.id,{action:'request',operationId:randomUUID(),folder:extra,access:'read',reason:'Read source'}));const run=f.engine.createRun(f.schedule,'chat');await until(()=>run.pending);run.chatPermissionRevision=randomUUID();f.engine.reply(run.id,'approve',run.pending.id);await until(()=>run.status==='completed');assert.match(f.error().message,/approval changed/);assert.equal(f.engine.describePermissions(run).chatFolders.length,0);});
test('an ended tool cannot request access or inspect another turn',async t=>{let tool;const f=fixture(t,({engine,run})=>{tool=folderAccessTools(engine,run.id)[0];return true;});f.engine.createRun(f.schedule,'chat');await until(()=>tool&&!f.engine.running.size);await assert.rejects(tool.handler({action:'status',operationId:randomUUID()}),/active turn/);});

test('managed Codex preserves an approved additive folder for the next turn while reductions still stop',async t=>{
 const {codexSandbox,codexSandboxPreservesAccess}=await import('../src/providers/codex.js');
 const f=fixture(t,()=>{}),work=f.schedule.workspace.cwd;
 const profile={mode:'custom',workingFolders:[{path:work,access:'read-write'}],folders:[]};
 const before=codexSandbox(f.schedule,profile,{permissionControls:true});
 const addition=codexSandbox(f.schedule,{...profile,folders:[{path:f.extra,access:'read-write'}]},{permissionControls:true});assert.equal(codexSandboxPreservesAccess(before,addition),true);
 const nested=path.join(work,'nested');fs.mkdirSync(nested);
 const reduction=codexSandbox(f.schedule,{...profile,folders:[{path:nested,access:'read'}]},{permissionControls:true});assert.equal(codexSandboxPreservesAccess(before,reduction),false);
 const network=structuredClone(addition);network.policy.networkAccess=true;assert.equal(codexSandboxPreservesAccess(before,network),false);
});

test('approved folders continue exactly once after the current provider exits, including status retries',async t=>{
 let turns=0,release;const checkpoint=new Promise(resolve=>release=resolve),operationId=randomUUID();
 const f=fixture(t,async({engine,run,extra})=>{
  turns++;
  if(turns===2){assert.equal(engine.describePermissions(run).chatFolders[0].path,extra);return;}
  assert.equal(turns,1);
  const args={action:'request',operationId,folder:extra,access:'read',reason:'Read authorized integration details'};
  const receipt=await requestFolderAccess(engine,run.id,args);
  assert.equal(receipt.continuation.state,'pending');
  await requestFolderAccess(engine,run.id,{action:'status',operationId});await requestFolderAccess(engine,run.id,args);
  await checkpoint;
 });
 const run=f.engine.createRun(f.schedule,'chat');await until(()=>run.pending);f.engine.reply(run.id,'approve',run.pending.id);
 await until(()=>run.folderAccessRequests[operationId].granted);assert.equal(turns,1);assert.equal(run.queuedMessages?.length||0,0);
 release();await until(()=>turns===2&&!f.engine.running.size);assert.equal(f.error(),undefined);
 assert.equal(run.events.filter(event=>event.data?.inputOrigin==='folder-access-continuation').length,1);
 assert.equal(run.folderAccessRequests[operationId].continuation.state,'queued');
});

test('already queued user input activates the grant without an extra automatic turn',async t=>{
 let turns=0;const operationId=randomUUID();const f=fixture(t,async({engine,run,extra})=>{
  if(++turns>1)return;
  await requestFolderAccess(engine,run.id,{action:'request',operationId,folder:extra,access:'read',reason:'Read source'});
  await engine.send(run.id,'Continue with the new requirement','queue','user-followup');
 });const run=f.engine.createRun(f.schedule,'chat');await until(()=>run.pending);f.engine.reply(run.id,'approve',run.pending.id);
 await until(()=>turns===2&&!f.engine.running.size);assert.equal(f.error(),undefined);
 assert.equal(run.folderAccessRequests[operationId].continuation.state,'covered-by-queued-input');
 assert.equal(run.events.filter(event=>event.data?.inputOrigin==='folder-access-continuation').length,0);
});

test('folder approval carries the original photo into automatic and queued text continuations',async t=>{
 for(const userQueued of [false,true])await t.test(userQueued?'queued follow-up':'automatic follow-up',async t=>{
  let turns=0;
  const operationId=randomUUID(),image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLytQAAAABJRU5ErkJggg==','base64'),sha256=createHash('sha256').update(image).digest('hex');
  const f=fixture(t,async({engine,run,extra,attachments,prompt})=>{
   turns++;
   const files=engine.turnAttachments.get(run.id);
   assert.equal(files.length,1);assert.deepEqual(files[0].bytes,image);
   assert.equal(attachments[0].mediaType,'image/png');assert.deepEqual(attachments[0].bytes,image);
   if(turns===2){assert.equal(engine.describePermissions(run).chatFolders[0].path,extra);assert.equal(store.records.has(file.attachmentId),false);assert.match(prompt,/verified attachments from before the folder approval/);return;}
   assert.equal(turns,1);
   await requestFolderAccess(engine,run.id,{action:'request',operationId,folder:extra,access:'read-write',reason:'File the attached photo'});
   if(userQueued)await engine.send(run.id,'Continue with the attached photo','queue','queue-photos');
  });
  const store=new ChatAttachmentStore(f.engine.home);
  f.engine.providers.codex=f.engine.providers.rehearsal;f.schedule.provider='codex';
  f.engine.attachmentConsents=new ChatAttachmentConsents(store);
  const run=f.engine.createRun(f.schedule,'chat',null,{deferStart:true});
  const owner={chatId:run.id,messageId:randomUUID(),providerId:'codex',deviceId:'synthetic-phone'};
  const staged=await store.begin({...owner,name:'Receipt.png',mediaType:'image/png',size:image.length,sha256});
  await store.chunk({uploadId:staged.uploadId,deviceId:owner.deviceId,index:0,dataBase64:image.toString('base64')});
  const file=await store.finish({uploadId:staged.uploadId,deviceId:owner.deviceId});
  const grant=await f.engine.attachmentConsents.authorize({...owner,attachments:[file],acceptedMediaTypes:['image/png']});
  const dispatch={...owner,consentId:grant.consentId,attachmentIds:[file.attachmentId]};
  const {proofId}=await f.engine.attachmentConsents.prepareSend(dispatch);
  f.engine.startDeferredRun(run.id,{messageId:owner.messageId,proofId,attachmentIds:dispatch.attachmentIds});
  await until(()=>run.pending?.type==='permission');f.engine.reply(run.id,'approve',run.pending.id);
  await until(()=>turns===2&&!f.engine.running.size);
  assert.equal(f.error(),undefined);assert.equal(run.status,'completed');
  assert.equal(run.events.filter(event=>event.data?.attachments?.length).length,1,'keep one user attachment event');
 });
});

test('stopping an approved turn never causes an automatic restart',async t=>{
 let turns=0,release;const checkpoint=new Promise(resolve=>release=resolve),operationId=randomUUID();
 const f=fixture(t,async({engine,run,extra})=>{turns++;await requestFolderAccess(engine,run.id,{action:'request',operationId,folder:extra,access:'read',reason:'Read source'});await checkpoint;});
 const run=f.engine.createRun(f.schedule,'chat');await until(()=>run.pending);f.engine.reply(run.id,'approve',run.pending.id);await until(()=>run.folderAccessRequests[operationId].granted);
 f.engine.cancel(run.id);release();await until(()=>!f.engine.running.size);assert.equal(turns,1);assert.equal(run.status,'cancelled');assert.equal(run.folderAccessRequests[operationId].continuation.state,'cancelled');
});

function workspaceFixture(t, work){
 const f=fixture(t, work);
 const settings=new SettingsStore(f.engine.home,f.schedule.workspace.cwd);
 const context=new ContextStore(f.engine.home,settings,{skipRefresh:true});
 context.copyWorkspace('default','Other workspace',context.config().revision);
 f.engine.workspaceContext=context;
 f.engine.permissions.workspaceDefaults=id=>{
  const workspace=context.scope(id);
  return {...workspace.approvals,workingRoots:[workspace.cwd,...workspace.additionalDirectories]};
 };
 f.schedule.context=context.capture({workspaceId:'default'});
 return {...f,context,settings};
}

test('workspace folder approval persists the exact working access and receipt without adopting sources',async t=>{
 const operationId=randomUUID();
 const f=workspaceFixture(t,async({engine,run,extra})=>{
  const args={action:'request',operationId,scope:'workspace',folder:extra,access:'read',reason:'Read the requested workspace files'};
  const approved=await requestFolderAccess(engine,run.id,args);
  engine.workspaceContext=new ContextStore(engine.home,f.settings,{skipRefresh:true});
  // Recover if the workspace committed before the run receipt reached disk.
  run.folderAccessRequests[operationId].status='pending';
  run.folderAccessRequests[operationId].granted=false;
  const recovered=await requestFolderAccess(engine,run.id,{action:'status',operationId});
  assert.equal(recovered.status,'granted');
  assert.equal(recovered.grantedAccess,'read');
  assert.equal((await requestFolderAccess(engine,run.id,args)).granted,true);
  await assert.rejects(requestFolderAccess(engine,run.id,{...args,scope:'chat'}),/different folder request/);
  return approved;
 });
 fs.writeFileSync(path.join(f.extra,'AGENTS.md'),'Do not load this as an instruction.');
 const run=f.engine.createRun(f.schedule,'chat');
 await until(()=>run.pending);
 assert.match(run.pending.question,/Default workspace/);
 assert.match(run.pending.question,/read-only/);
 assert.equal(run.pending.details.args.scope,'workspace');
 assert.deepEqual(run.pending.permissionChoices,[]);
 run.workspaceId='presentation-only';
 f.engine.reply(run.id,'approve',run.pending.id);
 await until(()=>run.status==='completed');
 assert.equal(f.error(),undefined);
 assert.equal(f.result().granted,true);
 assert.equal(f.engine.describePermissions(run).chatFolders.length,0);
 f.context.refresh();
 const selected=f.context.capture({workspaceId:'default'});
 assert.ok(selected.workspace.additionalDirectories.includes(f.extra));
 assert.ok(!selected.entries.some(entry=>entry.path===path.join(f.extra,'AGENTS.md')));
 assert.equal(f.context.config().folderGrantReceipts,undefined);
 assert.deepEqual(f.context.scope('default').approvals.folders,[{path:f.extra,access:'read'}]);
 const sibling=f.context.config().workspaces.find(workspace=>workspace.id!=='default');
 assert.ok(!sibling.additionalDirectories.includes(f.extra));
 const permission=f.engine.permissions.describe({...f.schedule,context:selected,workspace:selected.workspace});
 assert.ok(permission.workingFolders.some(folder=>folder.path===f.extra&&folder.access==='read'));
 f.context.mutate(config=>{f.context.scope('default',config).additionalDirectories=[];},f.context.config().revision);
 assert.ok(!f.context.scope('default').approvals.folders.some(folder=>folder.path===f.extra));
});

test('workspace approval rejects target replacement and intervening configuration edits',async t=>{
 for(const change of ['folder','configuration'])await t.test(change,async t=>{
  const f=workspaceFixture(t,({engine,run,extra})=>requestFolderAccess(engine,run.id,{action:'request',scope:'workspace',operationId:randomUUID(),folder:extra,access:'read-write',reason:'Update the requested workspace files'}));
  const run=f.engine.createRun(f.schedule,'chat');
  await until(()=>run.pending);
  if(change==='folder'){
   fs.renameSync(f.extra,f.extra+'-old');
   fs.mkdirSync(f.extra);
  }else f.context.mutate(config=>{f.context.scope('default',config).name='Renamed workspace';},f.context.config().revision);
  f.engine.reply(run.id,'approve',run.pending.id);
  await until(()=>run.status==='completed');
  assert.match(f.error().message,/changed during approval/);
  assert.deepEqual(f.context.scope('default').additionalDirectories,[]);
 });
});
