import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {WorkspaceExplorer} from '../src/services/workspaces/workspace-explorer.js';
import {Engine} from '../src/engine.js';
import {prepareFileReferences,previewChatReference,fileReferenceTools,projectedFileReferenceEvent} from '../src/services/chats/file-references.js';

function fixture(t){
 const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-file-references-')));
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const cwd=path.join(home,'work');fs.mkdirSync(cwd);
 const config={workspaces:[{id:'workspace',cwd,additionalDirectories:[]}]};
 const explorer=new WorkspaceExplorer(()=>config),workspaceId='workspace';
 const rootId=explorer.roots({workspaceId}).roots[0].id;
 const files=async()=>{
  const {entries}=await explorer.browse({workspaceId,rootId});
  return entries.map(item=>({...item,workspaceId,rootId}));
 };
 return {home,cwd,config,explorer,files};
}

test('user file references are exact, read-only, scoped, and invalidated by replacements or revoked roots',async t=>{
 const {cwd,config,explorer,files}=fixture(t);
 const notes=path.join(cwd,'Notes');fs.mkdirSync(notes);
 fs.writeFileSync(path.join(notes,'Task.md'),'# Inside the selected directory');
 fs.writeFileSync(path.join(cwd,'Outside.md'),'# Outside the selected directory');
 fs.symlinkSync(path.join(cwd,'Outside.md'),path.join(notes,'Linked.md'));
 const [folder,file]=await files();
 assert.equal(folder.name,'Notes');
 const shared=prepareFileReferences(explorer,[folder,file]);
 const run={events:[{role:'user',text:'Inspect these.',data:{delivery:{state:'delivered'},fileReferences:shared}}]};
 const turn={controller:new AbortController()},engine={running:new Map([['chat',turn]]),getRun:()=>run};
 const [tool]=fileReferenceTools({workspaceExplorer:explorer,engine},'chat');
 const read=fields=>JSON.parse(tool.handler(fields));
 assert.deepEqual(read({action:'browse',id:shared[0].id}).entries,[{name:'Task.md',kind:'file'}]);
 assert.equal(read({action:'read',id:shared[0].id,path:'Task.md'}).content,'# Inside the selected directory');
 assert.throws(()=>read({action:'read',id:shared[0].id,path:'../Outside.md'}),/relative/);
 assert.throws(()=>read({action:'read',id:shared[0].id,path:'Linked.md'}),/Linked/);
 assert.throws(()=>read({action:'read',id:shared[1].id,path:'Task.md'}),/attached folder/);
 assert.equal(previewChatReference(explorer,run,shared[1].id).document.editable,false);
 assert.equal(previewChatReference(explorer,run,shared[0].id).directory,'Notes');
 assert.throws(()=>previewChatReference(explorer,{events:[]},shared[0].id),/no such workspace reference/);
 assert.throws(()=>previewChatReference(explorer,run,shared[0].id,{authorize:()=>{throw Error('No viewing grant');}}),/No viewing grant/);
 assert.deepEqual(projectedFileReferenceEvent(run.events[0]).data.fileReferences[0],{id:shared[0].id,name:'Notes',kind:'folder'});
 fs.renameSync(notes,notes+'-old');fs.mkdirSync(notes);
 assert.throws(()=>read({action:'browse',id:shared[0].id}),/replaced/);
 config.workspaces=[];
 assert.throws(()=>read({action:'read',id:shared[1].id}),/workspace/);
 turn.controller.abort();assert.throws(()=>read({action:'attachments'}),/active turn/);
});

test('a queued reference reaches the agent only after the owner delivers the matching message',async t=>{
 const {home,cwd,explorer,files}=fixture(t),received=[];
 fs.writeFileSync(path.join(cwd,'Shared.txt'),'Fixture bytes');
 const attached=prepareFileReferences(explorer,await files(),{deviceId:'paired'});
 let unblock;
 const waitForRelease=new Promise(resolve=>unblock=resolve);
 const service={workspaceExplorer:explorer,remote:{config:{devices:[{id:'paired',workspaceFileAccess:['workspace']}]}}};
 const engine=new Engine(path.join(home,'app'),{rehearsal:{run:async({run,prompt})=>{
  const tools=fileReferenceTools(service,run.id);
  received.push({prompt,tools});
  if(received.length===1)await waitForRelease;
  else{
   assert.equal(JSON.parse(tools[0].handler({action:'read',id:attached[0].id})).content,'Fixture bytes');
   service.remote.config.devices[0].workspaceFileAccess=[];
   assert.throws(()=>tools[0].handler({action:'read',id:attached[0].id}),/revoked/);
  }
 }}});
 service.engine=engine;t.after(()=>engine.close());
 const run=engine.createRun({id:'ref-fixture',schemaVersion:1,name:'File reference rehearsal',enabled:false,cron:'0 0 * * *',timezone:'UTC',provider:'rehearsal',model:'',workspace:{cwd,additionalDirectories:[]},misfire:'skip',prompt:'First turn'},'chat');
 const until=async predicate=>{for(let i=0;i<200;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,5));}throw Error('Run did not settle');};
 await until(()=>received.length===1);
 await engine.send(run.id,'Read the file','queue','file-reference-message',undefined,undefined,undefined,null,attached);
 assert.equal(fileReferenceTools(service,run.id).length,0);
 assert.equal(run.events.at(-1).data.delivery.state,'queued');
 unblock();await until(()=>received.length===2&&!engine.running.size);
 assert.equal(run.status,'completed');
 assert.match(received[1].prompt,/proteus_file_references/);
 assert.equal(run.events.find(event=>event.data?.delivery?.id==='file-reference-message').text,'Read the file');
});
