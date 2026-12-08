// Exercise the actual desktop shell with a disposable, synthetic Life service.
import {_electron as electron} from 'playwright';
import {closeTestElectron} from './electron-cleanup.mjs';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const root=fs.mkdtempSync(path.join(os.tmpdir(),'im-entry-')),auth=path.join(root,'auth');fs.mkdirSync(auth);let app;
try{app=await electron.launch({executablePath:process.env.PROTEUS_TEST_EXECUTABLE,args:process.env.PROTEUS_TEST_EXECUTABLE?[]:['.'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_DESIGN_DEMO:'1',PROTEUS_PREVIEW_HOME:path.join(root,'home'),CODEX_HOME:auth,PORT:'0'}});const page=await app.firstWindow(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 const blockedStyles=[];page.on('console',message=>{if(message.type()==='error'&&/inline style.*content security policy/i.test(message.text()))blockedStyles.push(message.text());});page.setDefaultTimeout(20000);
 let releaseStatus,statusReads=0;const slowStatus=new Promise(resolve=>{releaseStatus=resolve;});
 const conversation={id:'12345678-1234-4234-8234-123456789abc',type:'self',title:'Message yourself',membership:'active'};
 const direct={id:'22345678-1234-4234-8234-123456789abc',type:'direct',title:'Leah',membership:'active'};
 const group={id:'32345678-1234-4234-8234-123456789abc',type:'group',title:'Trail crew',membership:'active'};
 const initialMessages=[
  {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',body:'First short self-message',createdAt:'2026-12-03T18:45:00Z'},
  {id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',body:'Second short self-message',createdAt:'2026-12-03T18:46:00Z'},
 ];
 await page.route('**/api/life/instant-messages',async route=>{
  const input=route.request().postDataJSON(),command=input.command;
  let result={};
  if(command==='settings.read'){
   if(++statusReads===1){await slowStatus;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic temporary availability failure'})});}
   result={enabled:true,available:true,availability:'automatic'};
  }else if(command==='conversations.list')result={items:[conversation,direct,group]};
  else if(command==='messages.list'){
   const outgoing=initialMessages.map(row=>({...row,senderId:input.identity.accountId}));
   const incoming={...initialMessages[0],senderId:'fixture-leah',senderName:'Leah',body:'A **bold** message with `code`.',replyCount:2};
   result={items:input.input.parentId?[]:input.input.conversationId===conversation.id?outgoing:[incoming,outgoing[1]]};
  }else if(command==='friends.list'||command==='events.list')result={items:[]};
  else if(command==='conversations.create')result=conversation;
  else if(command==='relay.ticket')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Synthetic relay unavailable'})});
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(result)});
 });
 await page.locator('#main').waitFor({state:'attached'});
 await page.waitForLoadState('load');
 await page.reload();
 await page.locator('#tabs .tab-list').dispatchEvent('dblclick',{button:0});
 const home=page.locator('#browser-area .browser-home-inner'),address=home.locator('#browser-home-url'),imAction=home.getByRole('button',{name:'Instant Messages',exact:true});
 await address.fill('example.test/draft');assert.equal(await imAction.count(),0);assert.equal(statusReads,1);
 await address.evaluate(field=>{window.fixtureAddress=field;});
 await page.locator('#sidebar-toggle').click();
 assert.equal(await address.evaluate(field=>field===window.fixtureAddress&&field.value==='example.test/draft'),true);
 await address.focus();
 releaseStatus();await imAction.waitFor();assert.ok(statusReads>=2);
 assert.equal(await address.inputValue(),'example.test/draft');assert.equal(await address.evaluate(input=>document.activeElement===input),true);
 await imAction.click();await page.locator('[data-self]').waitFor();assert.equal(await home.count(),0);
 const email=page.getByLabel('Email address',{exact:true});
 await email.fill('draft@example.test');
 const refreshed=page.waitForResponse(response=>response.url().endsWith('/api/life/instant-messages')&&response.request().postDataJSON().command==='conversations.list');
 await page.getByRole('button',{name:'Refresh inbox'}).click();
 await refreshed;
 assert.equal(await email.inputValue(),'draft@example.test');
 assert.equal(await page.locator('.im-inbox-grid').evaluate(node=>getComputedStyle(node).display),'grid');
 await page.locator('[data-page="instant-messages"]').waitFor();await page.locator('[data-page="instant-messages"]').click();await page.locator('[data-self]').click();await page.getByLabel('Message',{exact:true}).fill('Feature draft');assert.equal(await page.locator('#feature-content-navigation [data-tab-container]').count(),1);
 await page.locator('[data-tab-container] [data-tab]').filter({hasText:'Studio'}).first().click();await page.locator('[data-preview-open-project]').filter({hasText:'Design review'}).click();await page.locator('.chat-tab-add summary').click();await page.getByRole('button',{name:'Instant Messages',exact:true}).last().click();await page.locator('[data-self]').click();const editor=page.getByLabel('Message',{exact:true});
 await editor.waitFor();
 const box=await editor.boundingBox();
 assert.ok(box.height>=65,'the editor must expose several clickable lines, got '+box.height+'px');
 await editor.click({position:{x:Math.floor(box.width/2),y:Math.min(43,Math.floor(box.height/2))}});
 assert.equal(await editor.evaluate(input=>document.activeElement===input),true);
 await page.keyboard.type('Project draft');
 assert.equal(await editor.textContent(),'Project draft');
 assert.equal(await page.locator('.im-conversation time').count(),2);
 assert.equal(await page.locator('.im-rail').isVisible(),true);
 assert.ok(await page.getByLabel('Availability',{exact:true}).getByRole('option',{name:'Appear offline'}).count());
 assert.equal(await page.locator('.im-toolbar, .im-composer-footer').evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).display==='flex')),true);
 if(process.env.PROTEUS_IM_SCREENSHOT)await page.screenshot({path:process.env.PROTEUS_IM_SCREENSHOT});
 await page.locator('[data-thread]').first().click();
 const reply=page.getByLabel('Reply',{exact:true});
 await reply.fill('Thread draft');assert.equal(await editor.textContent(),'Project draft');
 await page.locator('.im-thread [data-upload-input]').setInputFiles({name:'thread-notes.txt',mimeType:'text/plain',buffer:Buffer.from('Notes')});
 await page.locator('.im-thread').getByRole('button',{name:'thread-notes.txt',exact:true}).waitFor();
 await page.setViewportSize({width:580,height:700});
 assert.equal(await reply.isVisible(),true);assert.equal(await editor.isVisible(),false);
 await page.locator('[data-back]').click();
 assert.equal(await editor.textContent(),'Project draft');
 await page.setViewportSize({width:1280,height:830});
 await page.locator('[data-thread]').first().click();
 assert.equal(await reply.textContent(),'Thread draft');
 await page.locator('.im-thread').getByRole('button',{name:'thread-notes.txt',exact:true}).waitFor();
 await page.locator('[data-back]').click();
 assert.equal(await editor.evaluate(input=>{
  const nonce=document.querySelector('meta[name="proteus-style-nonce"]').content;
  return !!nonce&&getComputedStyle(input.closest('.cm-scroller')).display==='flex'&&
   Array.from(document.styleSheets).some(sheet=>sheet.ownerNode?.nonce===nonce&&Array.from(sheet.cssRules).some(rule=>/\.cm-scroller\b/.test(rule.selectorText||'')));
 }),true,'CodeMirror must mount its styles under the desktop CSP');
 assert.match(await page.locator('#chat-subtabs').innerText(),/Instant Messages|Message yourself/);
 await page.waitForFunction(async id=>{const saved=await window.desktop.workspaceSession({action:'get'});return saved?.tabs.some(tab=>tab.id===saved.active&&tab.type==='instant-message'&&tab.parentId&&tab.conversationId===id);},conversation.id);
 await page.reload();
 await page.waitForFunction(()=>document.querySelector('.im-conversation [contenteditable]')?.textContent==='Project draft');
 await page.locator('[data-thread]').first().click();
 assert.equal(await page.getByLabel('Reply',{exact:true}).textContent(),'Thread draft');
 await page.locator('.im-thread').getByRole('button',{name:'thread-notes.txt',exact:true}).waitFor();
 await page.locator('[data-back]').click();
 await page.locator('[data-page="instant-messages"]').click();assert.equal(await page.getByLabel('Message',{exact:true}).textContent(),'Feature draft');
 await page.getByRole('button',{name:'Inbox',exact:true}).last().click();
 await page.locator('[data-open="'+direct.id+'"]').click();
 const incoming=page.locator('.im-bubble.theirs');
 await incoming.getByText('Leah',{exact:true}).waitFor();
 await incoming.locator('strong').getByText('bold',{exact:true}).waitFor();
 await incoming.locator('code').getByText('code',{exact:true}).waitFor();
 await incoming.getByRole('button',{name:'2 replies'}).waitFor();
 await page.locator('[data-inbox]').click();
 await page.locator('[data-open="'+group.id+'"]').click();
 await page.getByRole('heading',{name:'Trail crew'}).waitFor();
 await page.getByText('Group members',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
}finally{if(app)await closeTestElectron(app);fs.rmSync(root,{recursive:true,force:true,maxRetries:8,retryDelay:250});}
