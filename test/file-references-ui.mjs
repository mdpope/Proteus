import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-references-ui-')));
const workspace=path.join(home,'Workspace');fs.mkdirSync(path.join(workspace,'Notes'),{recursive:true});
fs.writeFileSync(path.join(workspace,'Shared.md'),'# Exact file preview\n');
fs.writeFileSync(path.join(workspace,'Notes','Task.md'),'# Folder task\n');
fs.writeFileSync(path.join(home,'settings.json'),JSON.stringify({schemaVersion:1,provider:'rehearsal',model:'',timezone:'UTC',workspace:{cwd:workspace,additionalDirectories:[]},skillDirectories:[],mcpServers:{}}));
let app;
try{
 app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+path.join(home,'electron')],env:{...process.env,PROTEUS_HOME:home,PORT:'0'}});
 const page=await app.firstWindow();page.setDefaultTimeout(15000);
 await page.locator('#topbar-home').waitFor();
 await page.locator('#tab-add-menu summary').click();
 await page.locator('[data-new-tab-action]').filter({hasText:'New chat'}).click();
 await page.locator('[id$="-provider-route"]').selectOption('rehearsal');
 await page.locator('[data-chat-setup-prompt]').fill('A workspace reference fixture.');
 await page.locator('[data-chat-setup-submit]').click();
 const composer=page.locator('#followup');await composer.waitFor();
 await page.evaluate(async()=>{
  const {fileTransfer,setFileClipboard}=await import('/features/workspaces/file-transfer.js');
  const {context}=await fetch('/api/state').then(response=>response.json());
  const workspaceId=context.defaultWorkspaceId;
  const request=(action,args)=>fetch('/api/workspace-explorer/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({workspaceId,...args})}).then(response=>response.json());
  const {roots}=await request('roots',{}),rootId=roots.find(root=>root.name==='Workspace').id;
  const {entries}=await request('browse',{rootId});
  const record={...fileTransfer({ownerId:'local',workspaceId,rootId,action:'copy',entries}),clipboardId:crypto.randomUUID()};
  setFileClipboard(record);
  const clipboardData=new DataTransfer();clipboardData.setData('text/plain','proteus-workspace-files:'+record.clipboardId);
  document.querySelector('#followup').dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
 });
 assert.equal(await composer.inputValue(),'');
 assert.equal(await page.locator('.workspace-reference-draft .workspace-reference-chip').count(),2);
 await page.locator('#continue').click();
 await page.getByRole('heading',{name:'Share workspace references?'}).waitFor();
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('.workspace-reference-draft .workspace-reference-chip').count(),2);
 await page.locator('#continue').click();
 await page.getByRole('button',{name:'Share and send'}).click();
 await page.locator('.workspace-reference-chips').getByRole('button',{name:'Shared.md'}).click();
 await page.locator('.workspace-reference-preview').getByRole('heading',{name:'Exact file preview'}).waitFor();
 assert.equal(await page.locator('.workspace-reference-preview').getByRole('button',{name:'Edit this file'}).isVisible(),false);
 await page.locator('.workspace-reference-preview').getByRole('button',{name:'Close',exact:true}).click();
 await page.locator('.workspace-reference-chips').getByRole('button',{name:'Notes'}).click();
 await page.locator('.workspace-file-browser [data-row]').getByText('Task.md').waitFor();
 const icon=await page.locator(':is(.chat-subtab,.tabitem).selected .proteus-file-icon').evaluate(svg=>{
  const glyph=svg.getBoundingClientRect(),slot=(svg.closest('.preview-tab-icon')||svg).getBoundingClientRect();
  return {width:glyph.width,margin:getComputedStyle(svg).marginRight,fits:glyph.left>=slot.left&&glyph.right<=slot.right};
 });
 assert.deepEqual(icon,{width:18,margin:'0px',fits:true});
 console.log('PASS: the desktop composer keeps cancelled references, sends the exact selection, previews a read-only Markdown file, and opens an attached folder.');
}finally{
 if(app){const timer=setTimeout(()=>app.process().kill('SIGKILL'),8000);try{await app.close();}finally{clearTimeout(timer);}}
 fs.rmSync(home,{recursive:true,force:true});
}
