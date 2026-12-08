import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {startServer} from '../src/server.js';import {atomicJSON} from '../src/shared/files.js';import {chatType} from '../public/features/chats/chat-types.js';import {openChatDocument,documentBridge} from '../src/services/chats/document-tools.js';
test('saving one provider works with signed-out and unconfigured providers in existing settings',async t=>{
 const {app,home}=await fixture(t);
 const file=path.join(home,'settings.json');
 const settings=JSON.parse(fs.readFileSync(file));
 settings.internetSearches.claude={model:''};
 settings.internetSearches.openrouter={model:'previous-model'};
 atomicJSON(file,settings);
 const current=app.settings.get();
 const save=(internetSearches,expectedRevision=current.revision)=>fetch(new URL('/api/settings',app.url),{
   method:'POST',headers:{authorization:'Bearer '+app.token,'content-type':'application/json'},
   body:JSON.stringify({settings:{...current,internetSearches},expectedRevision})
 });
 const edits={...current.internetSearches,copilot:{model:'fixture'}};
 const response=await save(edits);
 assert.equal(response.status,200,await response.text());
 assert.deepEqual(app.settings.get().internetSearches,edits);
 assert.equal((await app.buildChatSchedule({chatType:'internet',prompt:'Test saved defaults',provider:'copilot'})).model,'fixture');
 assert.ok(!(await save(edits)).ok,'stale settings revision must fail');
 assert.ok(!(await save({...edits,copilot:{model:''}},app.settings.get().revision)).ok,'changed provider still needs a model');
});
async function fixture(t){const home=fs.realpathSync(privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-search-test-')));atomicJSON(path.join(home,'settings.json'),{schemaVersion:1,provider:'copilot',model:'fixture',timezone:'UTC',workspace:{cwd:home,additionalDirectories:[]},skillDirectories:[],mcpServers:{},internetSearches:{copilot:{model:'fixture',reasoningEffort:'low'}}});const app=await startServer({home,port:0,timers:false,withSeed:false,providers:{copilot:{async status(){return {available:true,models:[{id:'fixture',controls:{reasoningEfforts:['low']}}]};},async run(){}}}});t.after(async()=>{await app.close();fs.rmSync(home,{recursive:true,force:true});});return {app,home};}
test('search defaults override caller options and context; promotion survives restart metadata',async t=>{const {app}=await fixture(t);const schedule=await app.buildChatSchedule({chatType:'internet',prompt:'Synthetic search',provider:'copilot',model:'invented',reasoningEffort:'invented',selectedIds:['unexpected'],agentId:'unexpected',includeDefaults:false,mcpServers:{unexpected:{}},skillDirectories:['/unexpected']});assert.equal(schedule.model,'fixture');assert.equal(schedule.reasoningEffort,'low');assert.equal(schedule.context.includeDefaults,true);assert.deepEqual(schedule.context.selectedIds,[]);assert.deepEqual(schedule.mcpServers,{});assert.deepEqual(schedule.skillDirectories,[]);const run=app.engine.createRun(schedule,'chat',null,{deferStart:true});assert.equal(chatType(run),'internet');app.engine.event(run,'assistant','New event after opening the chat');app.engine.promoteChat(run.id,'stale-list-revision');assert.equal(chatType(run),'user');assert.equal(JSON.parse(fs.readFileSync(path.join(app.home,'runs',run.id+'.json'))).chatType,'user');assert.equal(chatType({trigger:'manual'}),'scheduled');assert.equal(chatType({scheduleName:'Existing schedule'}),'scheduled');await assert.rejects(app.buildChatSchedule({chatType:'internet',prompt:'x',provider:'claude'}),/Configure/);});
test('document tool reuses descriptors, checks current roots and rejects escaped symlinks',async t=>{const {app,home}=await fixture(t);const run=app.engine.createRun(await app.buildChatSchedule({prompt:'Synthetic document'}),'chat',null,{deferStart:true});const file=path.join(home,'note.md');fs.writeFileSync(file,'# Synthetic document');const result=await openChatDocument(app,{path:file},run.id);assert.equal(result.opened,true);await openChatDocument(app,{path:file},run.id);assert.equal(app.contentTabs.get('chat',run.id).tabs.length,1);assert.equal(app.contentTabs.documentSource(run.id,result.documentId),file);await assert.rejects(openChatDocument(app,{path:'/etc/hosts'},run.id),/Markdown/);const outside=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-outside-'));t.after(()=>fs.rmSync(outside,{recursive:true,force:true}));fs.writeFileSync(path.join(outside,'private.md'),'Private fixture');fs.symlinkSync(path.join(outside,'private.md'),path.join(home,'escape.md'));await assert.rejects(openChatDocument(app,{path:path.join(home,'escape.md')},run.id),/outside/);const config=app.context.config();app.context.mutate(value=>{value.workspaces[0].cwd=outside;},config.revision);await assert.rejects(openChatDocument(app,{path:file},run.id),/authorized/);});
test('Claude document bridge requires its per-turn capability and closes after use',async()=>{let calls=0;const bridge=await documentBridge({openDocument:async(args,id)=>{assert.equal(id,'run');calls++;return {opened:true};}},'run');const endpoint=bridge.config.env.PROTEUS_DOCUMENT_ENDPOINT;try{assert.equal((await fetch(endpoint,{method:'POST',body:'{}'})).status,403);const result=await fetch(endpoint,{method:'POST',headers:{authorization:bridge.config.env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify({action:'open',arguments:{path:'/synthetic.md'}})});assert.equal((await result.json()).opened,true);assert.equal(calls,1);}finally{await bridge.close();}await assert.rejects(fetch(endpoint));});
test('queued steering preserves failures and consumes successes exactly once',async t=>{const {app}=await fixture(t),run=app.engine.createRun(await app.buildChatSchedule({prompt:'Synthetic steer'}),'chat',null,{deferStart:true});run.status='running';app.engine.running.set(run.id,{id:run.id,controller:new AbortController()});await app.engine.send(run.id,'Queued text','queue','queued1');let count=0;app.engine.providers.copilot.steer=async()=>{count++;throw new Error('Synthetic unavailable');};await assert.rejects(app.engine.steerQueued(run.id,'queued1'),/unavailable/);assert.equal(run.queuedMessages.length,1);app.engine.providers.copilot.steer=async()=>{count++;};await app.engine.steerQueued(run.id,'queued1');assert.equal(run.queuedMessages.length,0);assert.equal(run.events.find(e=>e.data?.delivery?.id==='queued1').data.delivery.state,'steered');await app.engine.steerQueued(run.id,'queued1');assert.equal(count,2);app.engine.running.clear();run.status='completed';});
test('document MCP process negotiates, lists and opens only its document operation',async t=>{
 const {spawn}=await import('node:child_process'),{createInterface}=await import('node:readline');
 const bridge=await documentBridge({openDocument:async(args,id)=>({opened:true,documentId:id,title:args.path})},'fixture-run');
 const child=spawn(bridge.config.command,bridge.config.args,{env:{...process.env,...bridge.config.env},stdio:['pipe','pipe','pipe']});
 const pending=new Map();let next=0;const lines=createInterface({input:child.stdout});
 lines.on('line',line=>{const result=JSON.parse(line);pending.get(result.id)?.(result);pending.delete(result.id);});
 t.after(async()=>{child.kill();lines.close();await bridge.close();});
 const rpc=(method,params={})=>new Promise((resolve,reject)=>{const id=++next,timer=setTimeout(()=>reject(new Error('MCP fixture timed out')),5000);pending.set(id,value=>{clearTimeout(timer);resolve(value);});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');});
 assert.equal((await rpc('initialize',{protocolVersion:'2024-11-05'})).result.serverInfo.name,'Proteus documents');
 assert.deepEqual((await rpc('tools/list')).result.tools.map(tool=>tool.name),['proteus_open_document']);
 const opened=await rpc('tools/call',{name:'proteus_open_document',arguments:{path:'/synthetic.md'}});
 assert.equal(JSON.parse(opened.result.content[0].text).documentId,'fixture-run');
 assert.ok((await rpc('tools/call',{name:'unrelated_operation',arguments:{}})).error);
});


test('agent document placement follows the workspace chat while retaining original chat authorization',async t=>{
 const {app,home}=await fixture(t),run=app.engine.createRun(await app.buildChatSchedule({prompt:'Synthetic resource placement'}),'chat',null,{deferStart:true}),file=path.join(home,'workspace-note.md');fs.writeFileSync(file,'# Rehearsal document');
 const original=await openChatDocument(app,{path:file},run.id);let opened;app.onDocumentOpened=value=>opened=value;app.chatResourcePlacement=()=>({scope:'workspace',id:'default',parentId:'workspace:local:default',afterId:'workspace-chat'});
 const moved=await openChatDocument(app,{path:file},run.id);assert.equal(moved.documentId,original.documentId);assert.equal(app.contentTabs.get('chat',run.id).tabs.length,0);assert.equal(app.contentTabs.get('workspace','default').tabs.length,1);assert.equal(opened.placement.afterId,'workspace-chat');assert.equal(app.contentTabs.documentSource(run.id,moved.documentId),file);assert.equal(app.contentTabs.documentSource('default',moved.documentId,'workspace'),file);
 await openChatDocument(app,{path:file},run.id);assert.equal(app.contentTabs.get('workspace','default').tabs.length,1);
});
