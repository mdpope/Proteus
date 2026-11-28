import {_electron as electron} from 'playwright';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-file-ui-')));let app;
try{app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+path.join(home,'electron')],env:{...process.env,PROTEUS_HOME:home,PORT:'0'}});const page=await app.firstWindow();await page.locator('#topbar-home').waitFor();await page.evaluate(async()=>{const {mountFileBrowser}=await import('/features/workspaces/file-browser.js');const root=document.createElement('div');root.id='file-test';root.style.cssText='position:fixed;inset:0;z-index:999;background:#18251c';document.body.append(root);window.fileCalls=[];const items=[{name:'folder',path:'folder',kind:'folder',type:'folder',identity:'1'},{name:'Note.md',path:'Note.md',kind:'markdown',type:'text/markdown',identity:'2',size:32},{name:'Photo.png',path:'Photo.png',kind:'image',type:'image/png',identity:'3',size:3}];window.fileDispose=mountFileBrowser(root,{workspaceId:'fixture',state:{},escape:t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),request:async(action,args)=>{window.fileCalls.push({action,args});if(action==='roots')return {roots:[{id:'root',path:'/synthetic',name:'Fixture',available:true}]};if(action==='browse'&&args.foldersOnly)return {entries:Array.from({length:args.offset?1:200},(_,i)=>({name:'Destination '+(i+(args.offset||0)),path:'destination-'+(i+(args.offset||0)),kind:'folder'})),nextOffset:args.offset?null:200};if(action==='browse'&&args.directory==='folder'&&window.pagedExpansion)return {entries:Array.from({length:args.offset?1:200},(_,i)=>({name:'Child-'+(i+(args.offset||0))+'.md',path:'folder/Child-'+(i+(args.offset||0))+'.md',kind:'markdown',type:'text/markdown',identity:String(i+(args.offset||0))})),nextOffset:args.offset?null:200};if(action==='browse')return {root:{name:'Fixture'},entries:args.directory?[{name:'Child.md',path:'folder/Child.md',kind:'markdown',type:'text/markdown',identity:'4'}]:items,nextOffset:null};if(action==='preview')return {file:args.file,mediaType:'text/markdown',content:'# Fixture'};return {results:[]};},open:value=>window.fileOpened=value});});
await page.locator('#file-test [data-row]').first().waitFor();assert.equal(await page.locator('#file-test .proteus-file-icon').count()>3,true);await page.locator('[data-expand="0"]').click();await page.getByText('Child.md',{exact:true}).waitFor();assert.equal(await page.locator('[data-row="1"] .file-indent').evaluate(el=>getComputedStyle(el).width),'18px');await page.locator('[data-expand="0"]').click();await page.locator('[data-row="1"]').click();await page.keyboard.press('ArrowDown');assert.equal(await page.locator('[data-row="2"]').getAttribute('aria-selected'),'true');await page.keyboard.press('Enter');assert.equal((await page.evaluate(()=>window.fileOpened)).file,'Photo.png');await page.locator('[data-row="0"]').click();await page.locator('[data-row="2"]').click({modifiers:[process.platform==='darwin'?'Meta':'Control']});assert.equal(await page.locator('tr[aria-selected="true"]').count(),2);await page.locator('[data-sort="size"]').click();assert.equal((await page.evaluate(()=>window.fileCalls)).filter(c=>c.action==='browse').at(-1).args.sort,'size');await page.locator('[data-sort="size"]').click();assert.equal((await page.evaluate(()=>window.fileCalls)).filter(c=>c.action==='browse').at(-1).args.direction,'desc');await page.locator('.file-divider').focus();await page.keyboard.press('ArrowLeft');assert.equal(await page.locator('.file-divider').getAttribute('aria-valuenow'),'55');await page.locator('[data-row="1"]').click({button:'right'});await page.getByRole('menuitem',{name:'Copy file name',exact:true}).waitFor();
await page.locator('[data-filter]').click();
await page.getByRole('menu').waitFor({state:'detached'});
await page.locator('[data-row="1"]').click({button:'right'});
await page.getByRole('menuitem',{name:'Copy',exact:true}).click();
await page.locator('[data-row="0"]').click({button:'right'});
await page.getByRole('menuitem',{name:'Paste into folder',exact:true}).click();
await page.waitForFunction(()=>window.fileCalls.some(c=>c.action==='mutate'&&c.args.action==='copy'));
assert.deepEqual((await page.evaluate(()=>window.fileCalls)).find(c=>c.action==='mutate').args,{workspaceId:'fixture',rootId:'root',directory:'folder',action:'copy',source:{workspaceId:'fixture',rootId:'root'},items:[{path:'Note.md',identity:'2'}]});
await page.locator('[data-row="1"]').click({button:'right'});
await page.keyboard.press('Escape');
const windowOpened=app.waitForEvent('window');
await app.evaluate(({BrowserWindow},url)=>{
 const window=new BrowserWindow({show:false,webPreferences:{sandbox:true}});
 return window.loadURL(url);
},new URL('/favicon.ico',page.url()).href);
const other=await windowOpened;
await other.evaluate(async()=>{
 const {mountFileBrowser}=await import('/features/workspaces/file-browser.js');
 const container=document.createElement('div');document.body.append(container);
 window.transferRequests=[];
 mountFileBrowser(container,{workspaceId:'other-workspace',escape:String,request:async(action,args)=>{
  if(action==='roots')return {roots:[{id:'other-root',name:'Other',available:true}]};
  if(action==='browse')return {root:{name:'Other'},entries:[{name:'Inbox',path:'Inbox',kind:'folder',identity:'other-folder'}],nextOffset:null};
  if(action==='mutate')window.transferRequests.push(args);
  return {results:[]};
 }});
});
await other.locator('[data-row="0"]').click({button:'right'});
await other.getByRole('menuitem',{name:'Paste into folder',exact:true}).click();
await other.waitForFunction(()=>window.transferRequests.length===1);
const original={workspaceId:'fixture',rootId:'root'};
assert.deepEqual(await other.evaluate(()=>window.transferRequests[0]),{workspaceId:'other-workspace',rootId:'other-root',action:'copy',directory:'Inbox',source:original,items:[{path:'Note.md',identity:'2'}]});
const dragData=await page.locator('[data-row="1"]').evaluate(row=>{
 const dataTransfer=new DataTransfer();
 row.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer}));
 return dataTransfer.getData('application/x-proteus-files');
});
assert.ok(dragData);
await other.locator('[data-row="0"]').evaluate((row,value)=>{
 const dataTransfer=new DataTransfer();
 dataTransfer.setData('application/x-proteus-files',value);
 row.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer}));
},dragData);
await other.waitForFunction(()=>window.transferRequests.length===2);
assert.deepEqual(await other.evaluate(()=>window.transferRequests[1]),{workspaceId:'other-workspace',rootId:'other-root',action:'move',directory:'Inbox',source:original,items:[{path:'Note.md',identity:'2'}]});
await other.close();
await page.getByRole('button',{name:'Move',exact:true}).click();await page.locator('[data-target="destination-199"]').waitFor();await page.getByRole('button',{name:'More folders',exact:true}).click();await page.locator('[data-target="destination-200"]').waitFor();assert.equal(await page.locator('[data-folders] [data-target]').count(),201);await page.locator('[data-target="destination-200"]').click();await page.locator('[data-destination]').filter({hasText:'destination-200'}).waitFor();await page.waitForFunction(()=>!document.querySelector('[data-move]').disabled);await page.getByRole('button',{name:'Move here',exact:true}).click();await page.waitForFunction(()=>window.fileCalls.some(c=>c.action==='mutate'&&c.args.directory==='destination-200'));await page.evaluate(()=>window.pagedExpansion=true);await page.locator('[data-expand="0"]').click();await page.getByRole('button',{name:'More in folder',exact:true}).waitFor();await page.getByRole('button',{name:'More in folder',exact:true}).click();await page.getByText('Child-200.md',{exact:true}).waitFor();assert.equal(await page.locator('[data-row]').count(),204);await page.evaluate(()=>window.fileDispose());assert.equal(await page.locator('#file-test tbody').count(),0);console.log('Passed Electron expanded folders, keyboard open, multiselect, sorting, splitter, context menu, cross-window clipboard and drag binding, paged move destinations and disposal.');
}finally{await app?.close();fs.rmSync(home,{recursive:true,force:true});}
