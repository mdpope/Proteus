// Actual desktop renderer and owner API; provider requests are explicitly synthetic.
// No real provider login, model turn or external command is performed.
import {_electron as electron} from 'playwright';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-preview-permissions-ui-'))),previewRoot=path.join(root,'preview');let app,page;
const until=async(check,label)=>{const end=Date.now()+15000;while(Date.now()<end){const result=await check();if(result)return result;await new Promise(resolve=>setTimeout(resolve,100));}throw Error('Timed out: '+label);};
try{
 app=await electron.launch({...(process.env.PROTEUS_TEST_EXECUTABLE?{executablePath:process.env.PROTEUS_TEST_EXECUTABLE}:{}),args:[...(process.env.PROTEUS_TEST_EXECUTABLE?[]:['.']),'--use-mock-keychain'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:previewRoot,PORT:'0'}});page=await app.firstWindow();page.setDefaultTimeout(20000);await page.locator('#topbar-home').waitFor();
 await app.evaluate(async({app},outsideRoot)=>{
  const fs=process.mainModule.require('node:fs'),path=process.mainModule.require('node:path'),service=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService();
  fs.mkdirSync(outsideRoot,{recursive:true});
  service.catalogs.codex.load=async()=>({provider:'codex',available:true,models:[{id:'synthetic',name:'Synthetic test model',controls:{reasoningEfforts:['low'],contextTiers:[{id:'default'}]}}]});await service.catalogs.codex.get(true);
  service.engine.providers.codex.run=async({run,ask,emit})=>{
   if(!run.providerSessionId){service.engine.permissions.setMode(run.schedule,'ask');run.providerSessionId='synthetic-session';const file=path.join(outsideRoot,'permission-ui.txt');const answer=await ask({type:'permission',question:'Synthetic file edit',details:{kind:'write',fileName:file}});if(['approve','approve-auto'].includes(answer))fs.writeFileSync(file,'synthetic approved edit');}
   else for(let i=0;i<2;i++)await ask({type:'permission',question:'Synthetic command',details:{kind:'shell',fullCommandText:'synthetic-inspection --sample'}});
   emit('assistant','Synthetic request completed; no model or command executed.');
  };
 },path.join(root,'outside'));await page.reload();await page.locator('#topbar-home').waitFor();
 const api=route=>page.evaluate(async route=>(await fetch(route)).json(),route);
 const previewPhoto=await app.evaluate(async({app,nativeImage})=>{
  const {createHash,randomBytes}=process.mainModule.require('node:crypto');
  const engine=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().engine;
  const width=1600,height=1600,pixels=randomBytes(width*height*4);
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
  const bytes=nativeImage.createFromBitmap(pixels,{width,height}).toPNG();
  const preview=await engine.attachmentPreview({name:'Synthetic photo.png',mediaType:'image/png',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),readRange:(offset,length)=>bytes.subarray(offset,offset+length),get bytes(){throw Error('File-backed preview loaded the original into memory.');}});
  const fs=process.mainModule.require('node:fs'),os=process.mainModule.require('node:os'),path=process.mainModule.require('node:path');
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-synthetic-heic-'));
  try{
   const png=path.join(folder,'small.png'),heic=path.join(folder,'small.heic');
   fs.writeFileSync(png,nativeImage.createFromBuffer(bytes).resize({width:120}).toPNG());
   process.mainModule.require('node:child_process').execFileSync('/usr/bin/sips',['-s','format','heic',png,'--out',heic]);
   const photo=fs.readFileSync(heic),heicPreview=await engine.attachmentPreview({name:'Synthetic HEIC.heic',mediaType:'image/heic',size:photo.length,bytes:photo});
   return {original:bytes.length,preview:preview?.length,prefix:preview?.subarray(0,3).toString('hex'),heicPrefix:heicPreview?.subarray(0,3).toString('hex')};
  }finally{fs.rmSync(folder,{recursive:true,force:true});}
 });
 assert.ok(previewPhoto.original>5*1024*1024);assert.ok(previewPhoto.preview>0&&previewPhoto.preview<5*1024*1024);assert.equal(previewPhoto.prefix,'ffd8ff');assert.equal(previewPhoto.heicPrefix,'ffd8ff');
 await page.locator('[data-preview-open-project]').filter({hasText:'Design review'}).click();await page.locator('[data-preview-new-chat]').click();
 await page.locator('.new-chat-main input[id$="-title"]').fill('Synthetic permissions test');await page.locator('.new-chat-main textarea[id$="-prompt"]').fill('Synthetic permission request');await page.locator('.new-chat-main select[id$="-provider-route"]').selectOption('codex');await page.locator('.new-chat-main select[id$="-model"]').selectOption('synthetic');await page.locator('[data-chat-setup-submit]').click();
 await page.locator('.pending .preview-approval-request').waitFor();assert.equal(await page.locator('.pending details').count(),0);assert.equal(await page.locator('.pending').getByRole('button',{name:'Allow once',exact:true}).count(),1);
 await page.locator('#followup').fill('Keep this draft while permissions change');
 assert.equal(await page.locator('#preview-composer-permissions').count(),0);assert.equal(await page.locator('#dialog').evaluate(el=>el.open),false);
 const details=page.locator('[data-chat-detail=permissions]');
 assert.equal(await page.locator('[data-preview-permissions]').isVisible(),true);
 assert.equal(await details.locator('[data-preview-chat-mode=inherit]').isVisible(),true);
 const sizes=await page.locator('[data-runtime-total],[data-usage-input],[data-usage-output]').evaluateAll(nodes=>nodes.map(node=>({y:node.getBoundingClientRect().y,size:parseFloat(getComputedStyle(node).fontSize)})));
 assert.ok(sizes[0].y<sizes[1].y&&sizes[1].y<sizes[2].y,'Runtime and tokens are stacked');
 assert.ok(sizes[0].size<28&&sizes[1].size<18&&sizes[2].size<18,'Usage values are smaller than the original');
 assert.match(await page.locator('[data-preview-permissions]').innerText(),/Folder access/);assert.equal(await page.locator('[data-preview-permissions] [data-save-permissions]').count(),0);assert.equal(await page.getByText('Bounded Autopilot · unavailable',{exact:true}).count(),0);
 const folders=details.locator('summary').filter({hasText:'Folder access'});
 assert.equal(await page.locator('[data-preview-add-folder]').isVisible(),true);
 await folders.click();
 await page.locator('[data-preview-permission-help]').click();assert.match(await page.locator('#dialog').innerText(),/requests? received from the provider/);await page.locator('#close-dialog').click();
 await page.locator('[data-preview-remember]').click();assert.equal(await page.locator('[data-preview-remember-choice=trust-folder-chat]').count(),1);await page.locator('[data-preview-remember-choice=trust-folder-chat]').click();await page.locator('#dialog-submit').click();
 const run=await until(async()=>{const state=await api('/api/state');const value=state.runs.find(item=>item.title==='Synthetic permissions test');return value?.status==='completed'&&value;},'approved file turn');
 await app.evaluate(({app},runId)=>{
  const engine=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().engine;
  const current=engine.getRun(runId);
  current.contextUsage={modelContextWindow:100000,last:{totalTokens:25000}};
  engine.persist(current);engine.emit('change',current);
 },run.id);
 await page.waitForFunction(()=>document.querySelector('.chat-details meter')?.value===0.25);
 assert.match(await page.locator('.chat-details [data-context-tokens]').textContent(),/25,000 \/ 100,000 tokens in the latest request/);
 assert.equal(fs.readFileSync(path.join(root,'outside','permission-ui.txt'),'utf8'),'synthetic approved edit');assert.equal(run.chatPermission.folders[0].access,'read-write');assert.equal(await page.locator('#followup').inputValue(),'Keep this draft while permissions change');
 await page.locator('[data-preview-add-folder]').click();const helper=path.join(previewRoot,'workspaces','inbox');await page.locator('#preview-folder-path').fill(helper);await page.locator('#dialog-submit').click();
 await until(async()=>{const state=await api('/api/state');return state.runs.find(item=>item.id===run.id)?.chatPermission?.folders.some(folder=>folder.path===helper&&folder.access==='read');},'chat read grant');
 await page.locator('[data-revoke-chat-folder]').filter({hasText:'Revoke'}).last().click();await until(async()=>{const state=await api('/api/state');return !state.runs.find(item=>item.id===run.id)?.chatPermission?.folders.some(folder=>folder.path===helper);},'chat grant revoked');
 await page.locator('[data-preview-chat-mode=ask]').click();await until(async()=>await page.locator('[data-preview-chat-mode=ask]').getAttribute('aria-pressed')==='true','Ask override');assert.equal(await page.locator('[data-preview-read-only]').isDisabled(),true);assert.equal(await page.locator('#followup').inputValue(),'Keep this draft while permissions change');
 await page.locator('[data-preview-chat-mode=custom]').click();await until(async()=>await page.locator('[data-preview-chat-mode=custom]').getAttribute('aria-pressed')==='true','Saved override');
 await page.locator('[data-preview-read-only]').check();await until(async()=>await page.locator('[data-preview-read-only-inherit]').count()===1,'read-only override');await page.locator('[data-preview-read-only-inherit]').click();await until(async()=>await page.locator('[data-preview-read-only-inherit]').count()===0,'read-only inherited');
 await page.locator('[data-preview-chat-mode=inherit]').click();await until(async()=>await page.locator('[data-preview-chat-mode=inherit]').getAttribute('aria-pressed')==='true','inherited mode');
 await page.locator('#followup').fill('Continue synthetic operation');await page.locator('#continue').click();await page.locator('[data-preview-remember]').waitFor();await page.locator('[data-preview-remember]').click();assert.deepEqual(await page.locator('[data-preview-remember-choice]').evaluateAll(items=>items.map(item=>item.dataset.previewRememberChoice)),['always-tool-chat','always-tool']);await page.locator('[data-preview-remember-choice=always-tool-chat]').click();await page.locator('#dialog-submit').click();
 const finished=await until(async()=>{const state=await api('/api/state');const value=state.runs.find(item=>item.id===run.id);return value?.status==='completed'&&value.automaticApprovals>0&&value;},'saved command reused');
 assert.ok(finished.events.some(event=>event.data?.permission?.automatic===true&&event.data.permission.kind==='shell'));assert.equal(await page.locator('.pending').count(),0);assert.equal(finished.chatPermission.rules.length,1);await details.locator('[data-chat-detail=remembered-actions] > summary').click();await page.locator('[data-preview-revoke-rule]').click();await until(async()=>{const state=await api('/api/state');return !state.runs.find(item=>item.id===run.id)?.chatPermission?.rules?.length;},'chat rule removed');
 const terminalRequest=await app.evaluate(async({app})=>{
  const {randomUUID}=process.mainModule.require('node:crypto');
  const desktop=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),store=desktop.getTerminals(),service=desktop.getService(),{engine}=service;
  const operationId=randomUUID();
  store.spawnPty=()=>{let exit;return {ownsProcessTree:true,onData:()=>({dispose(){}}),onExit:listener=>{exit=listener;return {dispose(){}};},close:async()=>exit?.({exitCode:0}),write(){},resize(){}};};
  engine.providers.codex.run=async({run,emit})=>{
   const terminal=service.terminalForTurn(run.id),options=await terminal({action:'options'});
   const launched=await terminal({action:'create',operationId,profileId:options.profiles[0].id,rootId:options.roots[0].id});
   if(launched.status!=='approved')throw Error('Expected terminal launch approval.');
   await terminal({action:'snapshot',terminalId:launched.terminalId});
   emit('assistant','Synthetic terminal control verified.');
  };
  return operationId;
 });
 await page.locator('#followup').fill('Synthetic terminal control');await page.locator('#continue').click();
 const terminalPending=page.locator('.pending').filter({hasText:'Allow terminal access?'});await terminalPending.waitFor();
 assert.match(await terminalPending.innerText(),/let this chat control it for this turn/);
 assert.equal(await terminalPending.locator('[data-preview-remember]').count(),0);
 await terminalPending.getByRole('button',{name:'Allow once',exact:true}).click();
 await page.getByText('Synthetic terminal control verified.',{exact:true}).waitFor();
 const verified=await app.evaluate(({app},{runId,operationId})=>{
  const desktop=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),store=desktop.getTerminals(),run=desktop.getService().engine.getRun(runId);
  const receipt=run.terminalAccessRequests[operationId];return {status:receipt.status,live:store.find(receipt.terminalId).status,shared:store.agentAccess.shared(receipt.terminalId)};
 },{runId:run.id,operationId:terminalRequest});
 assert.deepEqual(verified,{status:'approved',live:'running',shared:false});
 await page.locator('[data-preview-permissions]').scrollIntoViewIfNeeded();await page.screenshot({path:'/private/tmp/proteus-permission-controls-chat.png'});
 await page.locator('[data-preview-workspace-permissions]').click();await page.locator('[data-config-section=approvals][open]').waitFor();assert.match(await page.locator('[data-config-section=approvals]').innerText(),/Studio/);
 const working=page.locator('[data-working-access]').first();await working.selectOption('read-write');await page.locator('[data-approval-mode]').selectOption('custom');await page.locator('[data-workspace-read-only]').check();await page.locator('[data-save-approvals]').click();await until(async()=>{const state=await api('/api/state');const profile=state.context.workspaces.find(item=>item.id===run.schedule.context.workspaceId);return profile.approvals.mode==='custom'&&profile.approvals.readOnlyTools&&profile.approvals.folders.some(folder=>folder.path===profile.cwd&&folder.access==='read-write');},'workspace approved working folder');
 await page.locator('[data-working-access]').first().scrollIntoViewIfNeeded();await page.screenshot({path:'/private/tmp/proteus-permission-controls-workspace.png'});
 await page.evaluate(async()=>{
  const {previewApprovalChoices}=await import('/shared/navigation/preview-permissions.js');
  const {bindPermissionSidebar}=await import('/shared/navigation/permission-sidebar.js');
  const pending={id:'synthetic-scope-request',type:'permission',details:{kind:'scoped-command'},question:'Run the synthetic scoped command?',permissionChoices:[{value:'allow-schedule',label:'Remember exact'},{value:'allow-schedule-scoped',label:'Remember variations'}]};
  const area=document.createElement('div');area.id='scoped-approval-fixture';area.style.cssText='position:fixed;top:100px;left:300px;z-index:10000';document.body.append(area);area.innerHTML=previewApprovalChoices(pending);
  bindPermissionSidebar(area,{run:{pending},reply:(answer,id)=>{area.dataset.answer=answer;area.dataset.request=id;},reload:()=>{},notify:message=>{throw Error(message);},dialog:(html,save)=>{
   const dialog=document.querySelector('#dialog');dialog.innerHTML=html;dialog.querySelector('#dialog-submit').onclick=()=>{void save();dialog.close();};dialog.showModal();
  }});
 });
 const scoped=page.locator('#scoped-approval-fixture');
 await scoped.getByRole('button',{name:'Remember variations…'}).click();
 assert.match(await page.locator('#dialog').innerText(),/same verified sandbox and source inputs/);
 await page.getByRole('button',{name:'Allow and remember',exact:true}).click();
 assert.equal(await scoped.getAttribute('data-answer'),'allow-schedule-scoped');
 assert.equal(await scoped.getAttribute('data-request'),'synthetic-scope-request');
 await scoped.evaluate(node=>node.remove());
 console.log(JSON.stringify({passed:true,synthetic:true,checks:['single permissions sidebar without composer duplicate','compact request and separate Help','chat folder remember/Add/Revoke use real owner API','draft preserved','inline Ask/Saved/workspace modes and read-only override preserve draft','Remember exact command reuses saved rule','workspace link opens captured configuration']}));
}catch(error){console.error('Synthetic run state',await app?.evaluate(({app})=>process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().engine.listRuns().filter(r=>r.title==='Synthetic permissions test').map(r=>({id:r.id,status:r.status,provider:r.schedule.provider,events:r.events.slice(-3),pending:r.pending}))).catch(()=>null));await page?.screenshot({path:path.join(root,'failure.png')}).catch(()=>{});console.error('Synthetic UI failure evidence: '+root);throw error;}finally{await app?.close();fs.rmSync(root,{recursive:true,force:true});}
