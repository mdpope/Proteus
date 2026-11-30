import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {browserDestination,browserDestinations,previewChatResourcePlacement,previewContentSession} from '../src/services/browser/browser-destinations.js';
import {browserTools} from '../src/services/browser/browser-tools.js';
const fixture=()=>{const run={id:'chat',workspaceId:'new-workspace',projectId:'current-project',schedule:{context:{workspaceId:'old-workspace'}}};return {run,service:{engine:{getRun:()=>run},context:{get:()=>({workspaces:[{id:'new-workspace',name:'New workspace'},{id:'old-workspace',name:'Original workspace'}]})},desktopPreview:{get:()=>({projects:[{id:'current-project',workspaceId:'new-workspace',name:'Current project'},{id:'other-project',workspaceId:'old-workspace',name:'Original project'}]}),membership:value=>({projectId:value.projectId})}}};};
test('preview browser placement follows current project membership and preserves explicit destinations',()=>{const {service}=fixture();const options={preview:true};assert.deepEqual(browserDestinations(service,'chat',options).defaultDestination,{type:'project',id:'current-project'});const target=browserDestination(service,'chat',undefined,options);assert.equal(target.parentId,'project:local:current-project');assert.equal(target.workspaceId,'new-workspace');assert.equal(browserDestination(service,'chat',{type:'workspace',id:'old-workspace'},options).parentId,'workspace:local:old-workspace');assert.equal(browserDestination(service,'chat',{type:'application'},options).parentId,null);assert.equal(browserDestination(service,'chat',{type:'chat'},options).parentId,'chat');assert.equal(browserDestination(service,'chat',{type:'project',id:'other-project'},options).parentId,'project:local:other-project');assert.throws(()=>browserDestination(service,'chat',{type:'project',id:'missing'},options),/not available/);});
test('production browser tools resolve the moved chat project and honor an explicit override from another window',async()=>{
 const {service,run}=fixture();
 service.workspaceProjects=service.desktopPreview;
 run.turnOrigin={windowId:'global-window'};
 const opened=[];
 const tool=browserTools({projects:true,agent:async (args,id)=>{
  const placement=browserDestination(service,id,args.destination);
  opened.push({windowId:args.windowId,...placement});
  return {tabId:'fixture-'+opened.length,...placement};
 }},'chat').find(tool=>tool.name==='proteus_browser');
 const args={action:'open',url:'https://example.test'};
 await tool.handler(args);
 await tool.handler({...args,destination:{type:'application'},windowId:'requested-window'});
 assert.equal(opened[0].parentId,'project:local:current-project');
 assert.equal(opened[1].parentId,null);
 assert.equal(opened[1].windowId,'requested-window');
});
test('ordinary tools and destinations retain the existing boundary even when a catalog is present',()=>{const {service}=fixture();assert.deepEqual(browserDestinations(service,'chat').defaultDestination,{type:'workspace',id:'new-workspace'});assert.ok(browserDestinations(service,'chat').destinations.every(row=>row.type!=='project'));assert.throws(()=>browserDestination(service,'chat',{type:'project',id:'current-project'}),/Choose/);for(const preview of [false,true]){const tool=browserTools({preview,agent:async()=>[]},'chat').find(tool=>tool.name==='proteus_browser');assert.equal(tool.parameters.properties.destination.properties.type.enum.includes('project'),preview);assert.equal(tool.parameters.properties.action.enum.includes('move'),false);}});
test('quick-view document placement keeps original chat authorization and canonical project parent',()=>{const {service,run}=fixture();const session={tabs:[{id:'chat',type:'run'},{id:'old-view',type:'run',runId:'chat',parentId:'project:local:other-project'},{id:'project:local:other-project',type:'workspace',workspaceId:'old-workspace',projectId:'other-project'}]};const place=previewChatResourcePlacement(service,run,session);assert.deepEqual(place,{scope:'chat',id:'chat',parentId:'project:local:current-project',projectId:'current-project',projectName:'Current project',workspaceId:'new-workspace'});session.tabs.push({id:'canonical-view',type:'run',runId:'chat',parentId:place.parentId});assert.equal(previewChatResourcePlacement(service,run,session).afterId,'canonical-view');assert.equal(run.schedule.context.workspaceId,'old-workspace');});
test('unhoused preview resources remain unhoused without adopting a default project',()=>{const {service,run}=fixture();run.workspaceId=null;run.projectId=null;assert.deepEqual(browserDestinations(service,'chat',{preview:true}).defaultDestination,{type:'chat',id:'chat'});assert.deepEqual(previewChatResourcePlacement(service,run,{tabs:[]}),{scope:'chat',id:'chat',parentId:'chat'});});

test('preview legacy content seeding excludes project resources and retains direct workspace and quick views',()=>{const session={unknown:'kept',tabs:[{id:'workspace',type:'workspace',workspaceId:'w'},{id:'project',type:'workspace',workspaceId:'w',projectId:'p'},{id:'peer',type:'browser',parentId:'project'},{id:'direct',type:'browser',parentId:'workspace'},{id:'quick',type:'run',runId:'chat'}]};const projected=previewContentSession(session);assert.deepEqual(projected.tabs.map(tab=>tab.id),['workspace','direct','quick']);assert.equal(projected.unknown,'kept');assert.equal(session.tabs.length,5);});

test('document creation finishing after project deletion keeps source authorization and resolves its new project',async t=>{
 const fs=await import('node:fs'),os=await import('node:os'),path=await import('node:path');
 const {openChatDocument}=await import('../src/services/chats/document-tools.js');
 const folder=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-preview-doc-delete-'));t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 const file=path.join(folder,'sample.md');fs.writeFileSync(file,'Synthetic document.');
 const run={id:'chat',schedule:{workspace:{cwd:folder,additionalDirectories:[]}}},catalog={projects:[{id:'old',workspaceId:'w'},{id:'target',workspaceId:'w',name:'Target'}]},grants=[];let opened;
 const service={engine:{getRun:()=>run},workspaceFiles:{roots:()=>({roots:[{id:'root',available:true,path:folder}]}),read:()=>({file,content:'Synthetic document.'})},chatResourcePlacement:()=>({scope:'chat',id:'chat',parentId:'project:local:old',projectId:'old',projectName:'Old',workspaceId:'w'}),desktopPreview:{read:()=>catalog},contentTabs:{rememberSources(){},key(){},list:()=>[],authorizeDocumentPlacement:(...args)=>grants.push(args),get:()=>({revision:'fixture'}),mutateAsync:async()=>{catalog.projects=catalog.projects.filter(row=>row.id!=='old');catalog.projectRedirects={old:{workspaceId:'w',projectId:'target'}};}},onDocumentOpened:value=>opened=value};
 const result=await openChatDocument(service,{path:file},run.id);
 assert.equal(result.projectId,'target');assert.equal(opened.placement.parentId,'project:local:target');assert.equal(opened.placement.projectName,'Target');assert.equal(opened.placement.scope,'chat');assert.equal(opened.placement.id,'chat');assert.deepEqual(grants,[[result.documentId,'chat','chat']]);assert.equal(fs.readFileSync(file,'utf8'),'Synthetic document.');
});

test('scheduled browser tabs default to their own chat even when captured workspace membership exists',()=>{const {service,run}=fixture();run.trigger='scheduled';assert.deepEqual(browserDestinations(service,'chat',{preview:true}).defaultDestination,{type:'chat',id:'chat'});assert.equal(browserDestination(service,'chat',undefined,{preview:true}).parentId,'chat');});
