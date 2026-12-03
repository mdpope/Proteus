import {_electron as electron} from 'playwright';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import http from 'node:http';import assert from 'node:assert/strict';
const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-preview-agent-resources-'))),auth=path.join(root,'empty-auth');fs.mkdirSync(auth);
const server=http.createServer((_req,res)=>{res.setHeader('content-type','text/html');res.end('<!doctype html><title>Synthetic agent reference</title><h1>Local preview resource test</h1>');});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port;
let app,page;const errors=[];
const packaged=process.env.PROTEUS_TEST_EXECUTABLE;
const launch=async()=>{app=await electron.launch({...(packaged?{executablePath:packaged}:{}),args:packaged?[]:['.'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_AUTH:'none',PROTEUS_PREVIEW_HOME:path.join(root,'preview'),CODEX_HOME:auth,PORT:'0'}});page=await app.firstWindow();page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));await page.locator('#topbar-home').waitFor();};
const owner=(fn,value)=>app.evaluate(async({app},{code,value})=>{const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');return new Function('main','value','return ('+code+')(main,value)')(main,value);},{code:fn.toString(),value});
try{
 await launch();await page.locator('[data-page=runs]').click();await page.locator('.chat-index-row').filter({hasText:'Studio notes'}).click();await page.locator('#followup').waitFor();
 const fixture=await owner(main=>{const service=main.getService(),run=service.engine.listRuns().find(run=>run.title==='Synthetic · Studio notes');return {id:run.id,projectId:run.projectId,workspaceId:run.workspaceId,file:run.schedule.workspace.cwd+'/docs/design-notes.md'};});
 const destination=await owner((main,id)=>main.getBrowser().agent({action:'destinations'},id),fixture.id);assert.deepEqual(destination.defaultDestination,{type:'project',id:fixture.projectId});
 const opened=await owner((main,{url,id})=>main.getBrowser().agent({action:'open',url},id),{url,id:fixture.id});assert.equal(opened.parentId,'project:local:'+fixture.projectId);await page.locator('[data-chat-subtab="'+opened.id+'"]').waitFor();assert.equal(await page.locator('#chat-subtabs').count(),1);
 await page.locator('[data-page=runs]').click();await page.locator('.chat-index-row').filter({hasText:'Studio notes'}).click();await page.locator('#followup').waitFor();
 const openFixtureDocument=()=>owner(async(main,fixture)=>process.mainModule.require(process.mainModule.require('electron').app.getAppPath()+'/src/services/chats/document-tools.js').openChatDocument(main.getService(),{path:fixture.file},fixture.id),fixture);
 const document=await openFixtureDocument();assert.equal(document.location,'project document tab');assert.equal(document.projectId,fixture.projectId);await page.locator('[data-chat-subtab="document-view:'+document.documentId+'"]').waitFor();
 const expectDocument=async()=>{
  const body=page.locator('#main article.file-doc-markdown, #main article.markdown-preview');
  await body.getByRole('heading',{name:'Design review',exact:true}).waitFor();
  assert.match(await body.innerText(),/Explore projects, chats, sources and approvals/);
 };
 await expectDocument();
 assert.equal((await openFixtureDocument()).documentId,document.documentId);
 await expectDocument();
 const parentId='project:local:'+fixture.projectId, documentIdentity='document:'+document.documentId;
 const savedSession=()=>page.evaluate(()=>window.desktop.workspaceSession({action:'get'}));
 await page.waitForFunction(async({documentIdentity,browserId})=>{
  const snapshot=await window.desktop.workspaceSession({action:'get'});
  return snapshot?.tabs.some(tab=>tab.contentTabId===documentIdentity)&&snapshot.tabs.some(tab=>tab.id===browserId);
 },{documentIdentity,browserId:opened.id},{polling:100});
 const saved=await savedSession(), documentViews=saved.tabs.filter(tab=>tab.contentTabId===documentIdentity);
 assert.equal(documentViews.length,1);assert.equal(documentViews[0].parentId,parentId);
 const savedBrowser=saved.tabs.find(tab=>tab.id===opened.id);
 assert.equal(savedBrowser.parentId,parentId);
 const browserIdentity=savedBrowser.contentTabId||savedBrowser.id;
 const evidence=await owner((main,{documentId,id})=>{const s=main.getService();return {source:s.contentTabs.documentSource(id,documentId),stored:s.contentTabs.get('chat',id).tabs.filter(tab=>tab.documentId===documentId).length};},{documentId:document.documentId,id:fixture.id});assert.equal(evidence.source,fixture.file);assert.equal(evidence.stored,1);
 const explicit=await owner((main,{url,id,workspaceId})=>main.getBrowser().agent({action:'open',url:url+'/explicit',destination:{type:'workspace',id:workspaceId}},id),{url,id:fixture.id,workspaceId:fixture.workspaceId});assert.equal(explicit.parentId,'workspace:local:'+fixture.workspaceId);
 const application=await owner((main,{url,id})=>main.getBrowser().agent({action:'open',url:url+'/application',destination:{type:'application'}},id),{url,id:fixture.id});assert.equal(application.parentId,null);
 const showProject=async()=>{
  const expand=page.locator(`[data-preview-workspace-expand="${fixture.workspaceId}"]`);
  if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
  await page.locator(`[data-preview-project="${fixture.projectId}"]`).click();
 };
 await showProject();await app.close();app=null;await launch();await showProject();
 // The owner preserves content identity and allocates a fresh Electron view on relaunch.
 async function restoredProjectTab(identity){
  const view=await page.waitForFunction(async({identity,parentId})=>{
   const snapshot=await window.desktop.workspaceSession({action:'get'});
   return snapshot?.tabs.find(tab=>tab.parentId===parentId&&(tab.contentTabId||tab.id)===identity&&
    document.querySelector(`#chat-subtabs [data-chat-subtab="${CSS.escape(tab.id)}"]`));
  },{identity,parentId},{polling:100});
  return view.jsonValue();
 }
 const restoredBrowser=await restoredProjectTab(browserIdentity);
 assert.notEqual(restoredBrowser.id,opened.id);
 assert.equal(restoredBrowser.url,new URL(url).href);
 const restoredDocument=await restoredProjectTab(documentIdentity);
 assert.equal(restoredDocument.file,fixture.file);
 await page.locator('[data-chat-subtab="'+restoredDocument.id+'"]').click();
 await expectDocument();
 assert.equal((await openFixtureDocument()).documentId,document.documentId);
 await expectDocument();
 const restored=await savedSession();
 assert.equal(restored.tabs.filter(tab=>tab.contentTabId===documentIdentity).length,1);
 assert.deepEqual(errors,[]);
 console.log('PASS preview native agent browser/document canonical project placement from quick view, explicit workspace/application placement, original document authorization, no duplicate view and cold restart');
}finally{await app?.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(root,{recursive:true,force:true});}
