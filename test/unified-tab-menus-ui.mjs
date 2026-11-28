// Native website stays painted while tab/context/Ghostery menus are open.
import {_electron as electron} from 'playwright';import assert from 'node:assert/strict';import {sidebarFixture} from './preview-sidebar-fixture.mjs';
const f=await sidebarFixture();let app,page;const errors=[];
const until=async(fn)=>{for(let n=0;n<150;n++){const value=await fn();if(value)return value;await new Promise(r=>setTimeout(r,100));}throw Error('Menu did not settle');};
try{
 app=await electron.launch({...(process.env.PROTEUS_PREVIEW_EXECUTABLE?{executablePath:process.env.PROTEUS_PREVIEW_EXECUTABLE,args:[]}:{args:['.']}),env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:f.locations.root,CODEX_HOME:f.auth,PORT:'0'}});page=await app.firstWindow();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.locator('body.window-design-preview').waitFor();await page.locator(`[data-preview-workspace-expand="${f.studio.id}"]`).click();await page.locator(`[data-preview-project="${f.project.id}"]`).first().click();
 const id=await page.evaluate(async()=>(await window.desktop.browser({action:'list'})).find(tab=>tab.url.endsWith('/favicon-tab')).id);await page.locator(`[data-chat-subtab="${id}"]`).click();await page.locator('#browser-url').waitFor();const native=tabId=>app.evaluate(({app},id)=>{const b=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser();return {visible:b.get(id).view?.getVisible(),overlays:b.overlays.size};},tabId);
 const popup=async(tabId=id)=>{const menu=await until(()=>app.windows().find(window=>window.url().endsWith('/browser-page-menu.html')));await menu.locator('#choices button').first().waitFor();assert.equal((await native(tabId)).visible,true);assert.equal((await native(tabId)).overlays,0);assert.equal(await menu.locator('.scale').isVisible(),false);return menu;};
 await page.locator('[data-browser-shield]').click();let menu=await popup();assert.match(await menu.locator('#choices').textContent(),/Ghostery/);await menu.keyboard.press('Escape').catch(()=>{});await until(()=>menu.isClosed());
 for(const side of ['right','left']){
  await page.locator(`[data-chat-subtab="${id}"]`).click({button:'right'});menu=await popup();await menu.getByRole('menuitem',{name:'Add tab to '+side,exact:true}).click();await page.locator('#browser-home-url').waitFor();assert.equal(app.windows().filter(window=>window.url().endsWith('/browser-page-menu.html')).length,0,'No second content type menu');const saved=await page.evaluate(()=>window.desktop.workspaceSession({action:'get'})),tabs=saved.tabs.filter(tab=>tab.parentId===f.parentId),anchor=tabs.findIndex(tab=>tab.id===id),newTab=tabs[tabs.findIndex(tab=>tab.id===saved.active)];assert.equal(tabs[anchor+(side==='right'?1:-1)].id,newTab.id);assert.equal(newTab.url,'');await page.locator(`[data-chat-subtab="${id}"]`).click();await page.locator('#browser-url').waitFor();
 }
 const hosting=await app.evaluate(async({app},{url,parentId})=>{
  const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),browser=main.getBrowser(),profiles=main.getService().browserProfiles;
  const profileId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  profiles.account={life:{api:{identity:()=>({origin:'https://synthetic.example',accountId:'synthetic-tab-owner'})}},request:async()=>({items:[{id:profileId,name:'Synthetic Hosting',revision:1,settings:{blockingEnabled:false}}]})};
  await profiles.handle({action:'enable',enabled:true});
  browser.blocker.ensure=async()=>{};
  return browser.command({action:'create',url,parentId,profileId});
 },{url:f.origin+'/hosting',parentId:f.parentId});
 const hostingTab=page.locator(`[data-chat-subtab="${hosting.id}"]`);
 await hostingTab.click();
 await page.waitForFunction(()=>document.querySelector('#browser-form [data-browser-profile-label]')?.textContent==='Synthetic Hosting');
 await hostingTab.click({button:'right'});menu=await popup(hosting.id);
 await menu.getByRole('menuitem',{name:'Add tab to right',exact:true}).click();
 await page.locator('#browser-home-url').waitFor();
 const inherited=await page.locator('#browser-form').getAttribute('data-tab-id');
 const list=()=>page.evaluate(()=>window.desktop.browser({action:'list'}));
 assert.equal((await list()).find(tab=>tab.id===inherited)?.profileId,hosting.profileId);
 await app.evaluate(({app})=>{
  const browser=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser(),create=browser.create;
  browser.create=async function(url,owner,history,descriptor){
   if(!url&&descriptor.profileId==='default'){
    browser.create=create;
    await new Promise(resolve=>{browser.releaseSyntheticDefault=resolve;});
   }
   return create.call(this,url,owner,history,descriptor);
  };
 });
 await page.getByRole('button',{name:'Browser - Default',exact:true}).click();
 await page.waitForFunction(()=>document.activeElement?.id==='pending-new-tab-address',null,{timeout:5000});
 const destination=f.origin+'/default-first-address';
 await page.keyboard.insertText(destination);
 await page.keyboard.press('Enter');
 assert.ok(!f.requests.includes('/default-first-address'),'The inherited profile must not receive the pending address.');
 await app.evaluate(({app})=>process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser().releaseSyntheticDefault());
 const navigated=await until(async()=>(await list()).find(tab=>tab.url===destination));
 assert.equal(navigated.profileId,'default');
 assert.notEqual(navigated.id,inherited);
 assert.equal(navigated.parentId,f.parentId);
 assert.ok(await app.evaluate(({app},id)=>{
  const browser=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser();
  return browser.get(id).view.webContents.session===browser.sessionFor('default');
 },navigated.id));
 await until(async()=>!(await list()).some(tab=>tab.id===inherited));
 const session=await until(async()=>{
  const saved=await page.evaluate(()=>window.desktop.workspaceSession({action:'get'}));
  return saved.active===navigated.id&&saved.tabs.some(tab=>tab.id===navigated.id&&tab.url===destination)?saved:null;
 });
 const siblings=session.tabs.filter(tab=>tab.parentId===f.parentId);
 assert.equal(siblings[siblings.findIndex(tab=>tab.id===hosting.id)+1].id,navigated.id);
 assert.equal(siblings.find(tab=>tab.id===navigated.id).profileId,'default');
 assert.equal(f.requests.filter(url=>url==='/default-first-address').length,1);
 await page.locator('#browser-form [data-browser-profile-label]').waitFor({state:'hidden'});
 await page.locator(`[data-chat-subtab="${id}"]`).click();
 // Mixed-case paths remain exact; only host normalization belongs to URL parsing.
 await page.locator('#browser-url').fill(f.origin+'/Story/AbC');await page.locator('#browser-url').press('Enter');await page.locator('#chat-subtabs .universal-tab-overview').click();await page.locator('dialog.browser-overview').waitFor();const url=page.locator(`[data-overview-select="${id}"] .note`);assert.equal(await url.textContent(),f.origin+'/Story/AbC');assert.equal(await url.evaluate(el=>getComputedStyle(el).textTransform),'none');await page.keyboard.press('Escape');
 await page.locator('[data-page="team"]').click();
 const teamHosting=await page.evaluate(async({url,profileId})=>{
  const {selectTeamBrowser,teamState,renderTeamTools}=await import('/features/tools/team-tools.js');
  const info=await window.desktop.browser({action:'create',url,profileId,group:'team'});
  selectTeamBrowser(info);renderTeamTools();
  return {rowId:teamState().active,browserId:info.id};
 },{url:f.origin+'/team-hosting',profileId:hosting.profileId});
 const teamAnchor=page.locator(`[data-team-tab="${teamHosting.rowId}"]`);
 await until(async()=>(await native(teamHosting.browserId)).visible);
 await teamAnchor.click({button:'right'});menu=await popup(teamHosting.browserId);
 await menu.getByRole('menuitem',{name:'Add tab to the right…',exact:true}).click();
 const teamAddress=page.locator('#team-browser-area #browser-home-url');
 await teamAddress.waitFor();
 const teamBlank=await until(async()=>(await list()).find(tab=>tab.group==='team'&&tab.url===''));
 assert.equal(teamBlank.profileId,hosting.profileId);
 await page.getByRole('button',{name:'Browser - Default',exact:true}).click();
 await until(async()=>(await list()).find(tab=>tab.group==='team'&&tab.profileId==='default'&&tab.url===''));
 await page.waitForFunction(()=>document.activeElement?.matches('#team-browser-area #browser-home-url'));
 await teamAddress.fill(f.origin+'/team-default-first-address');
 await teamAddress.press('Enter');
 const teamNavigated=await until(async()=>(await list()).find(tab=>tab.url===f.origin+'/team-default-first-address'));
 assert.equal(teamNavigated.profileId,'default');
 assert.equal(teamNavigated.group,'team');
 const teamTabs=await page.evaluate(async()=>(await import('/features/tools/team-tools.js')).teamState().tabs.map(tab=>tab.browserId));
 assert.equal(teamTabs[teamTabs.indexOf(teamHosting.browserId)+1],teamNavigated.id);
 const colors=await page.evaluate(()=>({bg:getComputedStyle(document.body).getPropertyValue('--proteus-bg').trim(),accent:getComputedStyle(document.body).getPropertyValue('--proteus-accent').trim()}));assert.equal(colors.bg,'#19231d');assert.equal(colors.accent,'#c2e8a0');assert.deepEqual(errors,[]);console.log('PASS native tab menus, adjacent placement, and Default profile for the first address in project tabs and Team Tools, plus URL case and preview palette');
}catch(error){console.error(errors);throw error;}finally{await app?.close();await f.cleanup();}
