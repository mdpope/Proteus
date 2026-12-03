import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {until} from './remote-client.mjs';
import os from 'node:os';
import path from 'node:path';

const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-attention-ui-')));
let app;
const site=http.createServer((_request,response)=>{response.setHeader('Content-Type','text/html');response.end('<title>Synthetic notification site</title><textarea id="draft"></textarea>');});
await new Promise((resolve,reject)=>{site.once('error',reject);site.listen(0,'127.0.0.1',resolve);});
const siteURL='http://127.0.0.1:'+site.address().port+'/';
const native=(action,value)=>app.evaluate(({app},[source,value])=>Function('return ('+source+')')()(process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),value,app),[String(action),value]);

try{
 app=await electron.launch({args:['.','--use-mock-keychain',`--user-data-dir=${path.join(home,'browser')}`],env:{...process.env,PROTEUS_HOME:home,PORT:'0'},timeout:30000});
 const page=await app.firstWindow();page.setDefaultTimeout(15000);
 page.on('pageerror',error=>console.error(error.message));
 await page.locator('#topbar-home').waitFor();
 await app.evaluate(({app})=>{
  const service=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService();
  service.activity.preferences({inAppEnabled:false,systemEnabled:false});
  service.activity.browserIssue({windowId:'test-window',kind:'history-conflict',scope:{scope:'project',id:'fixture-project'},title:'General · Browser history needs attention',body:'The pending page can be preserved in a new tab.'});
  for(let i=0;i<75;i++)service.activity.add('chat.completed',{chatTitle:'Synthetic completion '+i});
  service.notify();
 });
 await page.reload();await page.locator('#topbar-home').waitFor();
 await page.locator('[data-page=attention]').click();
 await page.locator('[data-attention-tab=notifications]').click();
 const cards=page.locator('.attention-notification');
 await cards.first().waitFor();
 assert.equal(await cards.count(),60);
 const browser=page.locator('.ops-categories [data-id=browser]');
 assert.match(await browser.innerText(),/Browser\s*1/);
 await browser.click();
 assert.equal(await cards.count(),1);
 assert.match(await cards.first().innerText(),/General · Browser history needs attention/);
 assert.equal(await cards.first().getByRole('button',{name:'Preserve both destinations'}).count(),1);
 const field=page.getByRole('searchbox',{name:'Search',exact:true});
 await field.fill('general saved');
 assert.equal(await cards.count(),0);
 await field.fill('general pending');
 assert.equal(await cards.count(),1);
 assert.equal(await field.evaluate(node=>document.activeElement===node),true);
 if(process.env.PROTEUS_SCREENSHOT)await page.screenshot({path:process.env.PROTEUS_SCREENSHOT});
 await page.getByRole('button',{name:'Clear filters',exact:true}).click();
 await page.getByRole('button',{name:'Load more',exact:true}).click();
 assert.equal(await cards.count(),76);
 console.log('PASS desktop notification counts, older browser conflict discovery, exact recovery controls, search and paging');
 const notificationButton=page.locator('#tabs > .tab-actions > #app-notifications');
 assert.equal(await page.getByRole('button',{name:'Notifications',exact:true}).count(),1);
 assert.equal(await notificationButton.evaluate(node=>node.nextElementSibling.id),'all-tabs-overview');
 await native((main,_value,app)=>{app.focus({steal:true});main.getBrowser().window.focus();});
 const nativePanelCount=()=>native(()=>process.mainModule.require('electron').BrowserWindow.getAllWindows().filter(window=>window.getTitle()==='Notifications').length);
 const rendererPanel=page.locator('#app-notifications-panel:popover-open');
 const rapidOpen=()=>page.evaluate(()=>{
  window.stopTestPanelClosures?.();
  window.testPanelClosures=[];
  window.stopTestPanelClosures=window.desktop.onNotificationPanel(event=>{
   if(event.action==='closed')window.testPanelClosures.push(event.panelId);
  });
  const toggle=()=>document.querySelector('#app-notifications');
  const outside=()=>document.querySelector('#main');
  const states=[];
  const record=()=>states.push(toggle().getAttribute('aria-expanded'));
  toggle().click();record();
  outside().click();record();
  toggle().click();record();
  outside().dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}));record();
  toggle().click();record();
  return states;
 });
 const staleClose=async()=>{
  await page.waitForFunction(()=>window.testPanelClosures.length===2);
  const oldPanelId=await page.evaluate(()=>window.testPanelClosures.at(-1));
  await page.evaluate(panelId=>window.desktop.notificationPanel({action:'close',panelId}),oldPanelId);
  await native((main,panelId)=>main.getBrowser().window.webContents.send('proteus:notification-panel-action',{action:'closed',restoreFocus:true,panelId}),oldPanelId);
  await page.waitForFunction(()=>window.testPanelClosures.length===3);
 };
 await page.locator('[data-page=home]').click();
 assert.deepEqual(await rapidOpen(),['true','false','true','false','true']);
 await rendererPanel.waitFor();
 await staleClose();
 assert.equal(await nativePanelCount(),0,'Home uses the existing renderer');
 assert.equal(await notificationButton.getAttribute('aria-expanded'),'true');
 assert.equal(await notificationButton.getAttribute('aria-controls'),'app-notifications-panel');
 const placement=await rendererPanel.evaluate(element=>{
  const panel=element.getBoundingClientRect(),tabBar=document.querySelector('#tabs').getBoundingClientRect();
  return {width:panel.width,right:innerWidth-panel.right,top:panel.top,expectedTop:Math.min(Math.max(tabBar.bottom,32),160)+6,
   focused:element.contains(document.activeElement),background:getComputedStyle(element).backgroundColor};
 });
 assert.equal(placement.width,420);assert.equal(placement.right,12);assert.equal(placement.top,placement.expectedTop);
 assert.equal(placement.focused,true);assert.notEqual(placement.background,'rgba(0, 0, 0, 0)');
 await rendererPanel.getByRole('button',{name:'Clear Synthetic completion 72'}).click();
 await rendererPanel.getByRole('button',{name:'Clear Synthetic completion 72'}).waitFor({state:'detached'});
 await page.keyboard.press('Escape');
 await rendererPanel.waitFor({state:'detached'});
 await page.waitForFunction(()=>document.activeElement?.id==='app-notifications');
 await notificationButton.click();await rendererPanel.waitFor();
 await page.locator('[data-page=home]').click();await rendererPanel.waitFor({state:'detached'});
 assert.equal(await notificationButton.getAttribute('aria-expanded'),'false');
 assert.equal(await nativePanelCount(),0);
 console.log('PASS Home renderer notification panel uses matching bounds, clears one row, restores focus, handles outside clicks, and does not create native windows during rapid reopen');

 await notificationButton.click();await rendererPanel.waitFor();
 const browserTab=await native(async(main,url)=>{
  const browser=main.getBrowser(),info=await browser.create(url);
  browser.window.webContents.send('proteus:browser-action',{type:'select-tab',info});
  return info;
 },siteURL);
 await page.locator('#browser-area').waitFor();
 await rendererPanel.waitFor({state:'detached'});
 assert.equal(await notificationButton.getAttribute('aria-expanded'),'false','A newly visible native page dismisses the renderer panel');
 const nativeState=()=>native(async(main,id)=>{
  const browser=main.getBrowser(),tab=browser.get(id),wc=tab.view.webContents;
  return {active:browser.active,visible:tab.view.getVisible(),bounds:tab.view.getBounds(),url:wc.getURL(),draft:await wc.executeJavaScript('document.querySelector("#draft")?.value')};
 },browserTab.id);
 await native(async(main,id)=>{
  const browser=main.getBrowser(),wc=browser.get(id).view.webContents;
  await wc.executeJavaScript('document.querySelector("#draft").value="Unsent website draft"');
 },browserTab.id);
 const before=await nativeState();
 assert.equal(before.visible,true);
 await native((main,_value,app)=>{app.focus({steal:true});main.getBrowser().window.focus();});
 assert.deepEqual(await rapidOpen(),['true','false','true','false','true']);
 await until(async()=>await nativePanelCount()===1);
 let panel=app.windows().find(window=>window!==page&&window.url().endsWith('/panel.html'));
 if(!panel)await until(()=>{panel=app.windows().find(window=>window!==page&&window.url().endsWith('/panel.html'));return !!panel;});
 await panel.getByRole('dialog',{name:'Notifications'}).waitFor();
 await staleClose();
 assert.equal(await notificationButton.getAttribute('aria-expanded'),'true');
 assert.equal(await nativePanelCount(),1);
 assert.equal(await rendererPanel.count(),0);
 const menuColor=await page.evaluate(()=>getComputedStyle(document.body).getPropertyValue('--palette-menu').trim());
 assert.equal(await panel.evaluate(()=>document.body.style.getPropertyValue('--palette-menu').trim()),menuColor);
 const openPanel=async()=>{
  await until(async()=> (await nativeState()).visible);
  const opening=app.waitForEvent('window');
  await notificationButton.click();
  const panel=await opening;
  await panel.getByRole('dialog',{name:'Notifications'}).waitFor();
  return panel;
 };
 assert.deepEqual(await nativeState(),before);
 assert.equal(await panel.getByRole('button',{name:'Clear Synthetic completion 72'}).count(),0,'Clear state is shared across presentations');
 await panel.getByRole('button',{name:'Clear Synthetic completion 74'}).click();
 await panel.getByRole('button',{name:'Clear Synthetic completion 74'}).waitFor({state:'detached'});
 assert.equal(await panel.getByRole('button',{name:'Clear Synthetic completion 73'}).count(),1);
 await panel.keyboard.press('Escape').catch(error=>{if(!/Target page, context or browser has been closed/.test(error.message))throw error;});
 await page.waitForFunction(()=>document.activeElement?.id==='app-notifications'&&document.activeElement.getAttribute('aria-expanded')==='false');
 panel=await openPanel();
 await native((main,id)=>{
  const browser=main.getBrowser(),view=browser.get(id).view;
  browser.window.focus();
  view.webContents.focus();
  view.webContents.sendInputEvent({type:'mouseDown',x:12,y:12,button:'left',clickCount:1});
  view.webContents.sendInputEvent({type:'mouseUp',x:12,y:12,button:'left',clickCount:1});
 },browserTab.id);
 await page.waitForFunction(()=>document.querySelector('#app-notifications')?.getAttribute('aria-expanded')==='false');
 assert.deepEqual(await nativeState(),before);
 await page.reload();
 await notificationButton.waitFor();
 await native((main,_value,app)=>{app.focus({steal:true});main.getBrowser().window.focus();});
 panel=await openPanel();
 assert.equal(await panel.getByRole('button',{name:'Clear Synthetic completion 74'}).count(),0);
 assert.equal(await panel.getByRole('button',{name:'Clear Synthetic completion 73'}).count(),1);
 await panel.getByRole('button',{name:'Notification history'}).click();
 await page.getByText('Synthetic completion 74',{exact:true}).waitFor();
 await until(async()=>!(await nativeState()).visible);
 await notificationButton.click();await rendererPanel.waitFor();
 assert.equal(await nativePanelCount(),0,'A loaded but hidden browser does not require a native notification window');
 await rendererPanel.getByRole('button',{name:'Close notifications'}).click();
 console.log('PASS native notification overlay sits above the browser, preserves its bounds and draft, dismisses outside and with Escape, and clears only the selected row');

 const siteId=await native(async(main,url,app)=>{
  const browser=main.getBrowser(),service=main.getService();
  const tab=[...browser.tabs.values()].find(tab=>tab.view?.webContents.getURL()===url);
  await service.browserProfiles.handle({action:'notification-permission',id:tab.profileId,origin:new URL(url).origin,permission:'allow'});
  service.activity.preferences({inAppEnabled:true,systemEnabled:false});
  app.focus({steal:true});browser.window.focus();
  return tab.id;
 },siteURL);
 await until(()=>native((main,id)=>main.getBrowser().get(id).view.webContents.executeJavaScript('Notification.permission === "granted"'),siteId));
 const websiteAlert=(title,timestamp)=>native((main,{id,title,timestamp})=>
  main.getBrowser().get(id).view.webContents.executeJavaScript(
   '(()=>{const alert=new Notification('+JSON.stringify(title)+',{body:"Synthetic website event",timestamp:'+timestamp+'});alert.onclick=()=>document.querySelector("#draft").value="Original website handled the action";return true;})()'
  ),{id:siteId,title,timestamp});
 await websiteAlert('Yesterday website event',Date.now()-86400000);
 await until(()=>native(main=>main.getService().activity.notifications().items.some(item=>item.title.includes('Yesterday website event'))));
 assert.equal(await native((_main,_value,app)=>process.mainModule.require('electron').BrowserWindow.getAllWindows().filter(window=>window.webContents.getURL().endsWith('/notice.html')).length),0);
 await websiteAlert('New website event',Date.now());
 let notice;
 await until(()=>notice=app.windows().find(candidate=>candidate.url().endsWith('/notice.html')));
 await notice.getByText('New website event',{exact:false}).waitFor();
 assert.equal(await notice.getByRole('button',{name:'Open website',exact:true}).count(),1);
 await notice.getByRole('button',{name:'Open website',exact:true}).click();
 await until(()=>native((main,id)=>main.getBrowser().get(id).view.webContents.executeJavaScript('document.querySelector("#draft").value === "Original website handled the action"'),siteId));
 await until(()=>native((main,id)=>main.getBrowser().active===id,siteId));
 assert.equal(await native(main=>main.getService().activity.notifications().items.find(item=>item.title.includes('Yesterday website event')).readAt??null),null);
 console.log('PASS original website timestamp suppresses the old banner and the fresh alert activates its originating browser tab and website callback');
}finally{await app?.close();await new Promise(resolve=>site.close(resolve));fs.rmSync(home,{recursive:true,force:true});}
