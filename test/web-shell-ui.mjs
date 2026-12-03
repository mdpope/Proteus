// Actual Laravel pages, disposable SQLite/storage and synthetic accounts only.
import {checkControlHover} from './control-hover-assertions.mjs';
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import net from 'node:net';import {randomBytes} from 'node:crypto';import {spawn,execFileSync} from 'node:child_process';import {chromium} from 'playwright';import assert from 'node:assert/strict';
const root=path.resolve(import.meta.dirname,'..'),home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-web-shell-')),storage=path.join(home,'storage');
for(const dir of ['app/private','framework/cache/data','framework/sessions','framework/views','framework/testing','logs'])fs.mkdirSync(path.join(storage,dir),{recursive:true});
const port=await new Promise(resolve=>{const server=net.createServer();server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(()=>resolve(p));});});const origin=`http://127.0.0.1:${port}`,db=path.join(home,'test.sqlite');fs.writeFileSync(db,'',{mode:0o600});
const env={...process.env,APP_ENV:'testing',APP_DEBUG:'false',APP_URL:origin,APP_KEY:'base64:'+randomBytes(32).toString('base64'),DB_CONNECTION:'sqlite',DB_DATABASE:db,DB_URL:'',LARAVEL_STORAGE_PATH:storage,CACHE_STORE:'array',SESSION_DRIVER:'file',QUEUE_CONNECTION:'sync',MAIL_MAILER:'array'};
let php,browser,page;const errors=[];
try{
 execFileSync('php',['artisan','migrate','--force','--no-interaction'],{cwd:path.join(root,'web'),env,stdio:'pipe'});
 const seed=path.join(home,'seed.php');fs.writeFileSync(seed,`<?php
require $argv[1].'/vendor/autoload.php';$app=require $argv[1].'/bootstrap/app.php';$app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap();
foreach(['one','two'] as $suffix){$workspace=App\\Models\\Workspace::factory()->create();$user=App\\Models\\User::factory()->create(['name'=>'Synthetic '.$suffix,'email'=>$suffix.'@example.test','password'=>'Synthetic-test-password-1','current_workspace_id'=>$workspace->id,'two_factor_confirmed_at'=>now(),'two_factor_secret'=>encrypt('JBSWY3DPEHPK3PXP'),'two_factor_recovery_codes'=>encrypt(json_encode(['synthetic-recovery-code']))]);App\\Models\\Membership::create(['workspace_id'=>$workspace->id,'user_id'=>$user->id,'role'=>'owner']);App\\Models\\Vehicle::factory()->create(['workspace_id'=>$workspace->id,'name'=>'Synthetic vehicle '.$suffix]);$food=App\\Models\\Food::factory()->create(['workspace_id'=>$workspace->id,'user_id'=>$user->id,'name'=>'Synthetic oats '.$suffix,'serving'=>'1 serving']);$version=App\\Models\\FoodVersion::factory()->create(['food_id'=>$food->id,'calories'=>150,'protein'=>5,'carbs'=>27,'fat'=>3]);$food->update(['current_version_id'=>$version->id]);foreach(['breakfast','lunch','dinner'] as $meal)App\\Models\\MealEntry::factory()->create(['workspace_id'=>$workspace->id,'user_id'=>$user->id,'food_version_id'=>$version->id,'date'=>'2026-10-01','meal'=>$meal,'qty'=>1,'unit'=>'1 serving']);}
`);execFileSync('php',[seed,path.join(root,'web')],{env,stdio:'pipe'});
 php=spawn('php',['-S',`127.0.0.1:${port}`,'-t','.',path.join(root,'web/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')],{cwd:path.join(root,'web/public'),env,stdio:['ignore','ignore','pipe']});php.stderr.on('data',()=>{});
 for(let i=0;i<100;i++){try{if((await fetch(origin+'/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,50));}
 browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'en-US',timezoneId:'America/Denver'});page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
 async function login(suffix){await page.goto(origin+'/home');await page.getByLabel('Email',{exact:true}).fill(suffix+'@example.test');await page.getByLabel('Password',{exact:true}).fill('Synthetic-test-password-1');await page.getByRole('button',{name:'Continue with password'}).click();await page.getByText('Use a recovery code',{exact:true}).click();await page.getByLabel('Recovery code',{exact:true}).fill('synthetic-recovery-code');await page.getByRole('button',{name:'Verify and sign in'}).click();await page.locator('#shell-tabs').waitFor();}
 await login('one');const account=await page.locator('body').getAttribute('data-browser-account'),storageKey='proteus.content-tabs.v1.'+account;
 await page.locator('#home-screen').getByRole('heading',{name:'Proteus',level:1,exact:true}).waitFor();assert.equal(await page.locator('#shell-tabs .shell-tab').count(),0);await page.screenshot({path:'/private/tmp/proteus-review-actual-web-home.png',fullPage:true});
 await page.goto(origin+'/browser-home');
 // Four local documents exercise selection and real rendering without a paired computer.
 for(const name of ['One','Two','Three','Four']){
  await page.locator('#shell-file-picker').setInputFiles({name:name+'.md',mimeType:'text/markdown',buffer:Buffer.from(name)});
  await page.getByRole('heading',{name:name+'.md',exact:true}).waitFor();
 }
 await page.locator('#shell-tabs').getByRole('link',{name:'Two.md',exact:true}).click();
 await page.getByRole('button',{name:'Close Two.md',exact:true}).click();
 await page.getByRole('heading',{name:'Three.md',exact:true}).waitFor();
 assert.equal(await page.locator('#shell-tabs a[aria-current=page]').textContent(),'Three.md');
 await page.getByRole('button',{name:'Close One.md',exact:true}).click();
 assert.equal(await page.locator('#shell-tabs a[aria-current=page]').textContent(),'Three.md');
 await page.locator('#shell-tabs').getByRole('link',{name:'Four.md',exact:true}).click();
 await page.getByRole('button',{name:'Close Four.md',exact:true}).click();
 await page.getByRole('heading',{name:'Three.md',exact:true}).waitFor();
 await page.getByRole('button',{name:'Close Three.md',exact:true}).click();await page.waitForURL('**/browser-home');
 console.log('WEB_ADJACENT_CLOSE passed selected, background and right edge');
 await page.locator('#shell-tabs .shell-tab-close').click();await page.waitForURL('**/home');
 const shellGeometry=await page.evaluate(()=>{const box=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};return {top:box('.shell-tabbar'),brand:box('.shell-tab-brand'),sidebar:box('.sidebar'),workspace:box('.shell-workspace')};});
 assert.equal(shellGeometry.top.y,0);assert.equal(shellGeometry.top.width,1440);assert.equal(shellGeometry.top.height,40);assert.equal(shellGeometry.brand.x,0);assert.equal(shellGeometry.sidebar.y,40);assert.equal(shellGeometry.workspace.y,40);
 const mainAdd=await page.evaluate(()=>{const bar=document.querySelector('.shell-tabbar').getBoundingClientRect(),summary=document.querySelector('#shell-add-menu summary').getBoundingClientRect();return {inside:summary.top>=bar.top&&summary.bottom<=bar.bottom,offset:Math.abs((summary.top+summary.bottom)/2-(bar.top+bar.bottom)/2),margin:getComputedStyle(document.querySelector('#shell-add-menu')).marginTop};});assert.equal(mainAdd.inside,true);assert.ok(mainAdd.offset<=1);assert.equal(mainAdd.margin,'0px');
 for(const name of ['chat','browser','markdown','terminal'])assert.ok((await page.locator(`#shell-add-menu .tab-create-icon.${name}`).evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).maskImage))).every(mask=>mask.includes('data:image/svg+xml')));
 await page.locator('.home-older').first().evaluate(node=>node.open=true);assert.equal(await page.locator('.home-older pre').count(),0);assert.ok(await page.locator('.home-prose h2').count()>0);assert.ok(await page.locator('.home-prose li').count()>0);
 const mainNavigation=page.locator('.shell-navigation a[data-shell-nav]');
 assert.equal(await mainNavigation.locator('.nav-icon svg').count(),await mainNavigation.count());assert.ok((await page.locator('.shell-tab-brand').evaluate(node=>parseFloat(getComputedStyle(node).fontSize)))>=17);
 for(const key of ['life','fuel','nutrition','chats','schedules','workspaces','team']){if(['fuel','nutrition'].includes(key))await page.goto(origin+'/'+key);else await page.locator(`[data-shell-nav=${key}]`).click();assert.equal(await page.locator('#shell-tabs .shell-tab').count(),0);}
 await page.goto(origin+'/nutrition');await page.getByRole('heading',{name:'Nutrition',exact:true}).waitFor();assert.equal(await page.locator('.nutrition-table').count(),1);await page.getByRole('heading',{name:'Daily averages',exact:true}).waitFor();
 await page.reload();assert.equal(await page.locator('#shell-tabs .shell-tab').count(),0);
 await page.locator('#shell-add-menu summary').click();await page.locator('[data-shell-create=browser]').click();await page.locator('#shell-tabs .shell-tab').waitFor();assert.equal(await page.locator('#shell-tabs .shell-tab').count(),1);
 // Overview dismisses via backdrop, X and selecting a content tab; inside clicks stay open.
 const overview=page.locator('dialog.shell-overview');
 await page.getByRole('button',{name:'Tab overview',exact:true}).click();await overview.getByRole('heading',{name:'Open tabs'}).click();assert.equal(await overview.evaluate(el=>el.open),true);
 await page.mouse.click(2,2);assert.equal(await overview.evaluate(el=>el.open),false);
 await page.getByRole('button',{name:'Tab overview',exact:true}).click();await overview.getByRole('button',{name:'Close tab overview',exact:true}).click();assert.equal(await overview.evaluate(el=>el.open),false);
 await page.getByRole('button',{name:'Tab overview',exact:true}).click();await overview.getByRole('link',{name:'Browse',exact:true}).click();await page.waitForURL('**/browser-home');assert.equal(await page.locator('dialog.shell-overview[open]').count(),0);
 const noticeHosts=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
 const noticeFixture=await page.evaluate(async hosts=>{
  const request=async (title,hostId)=>fetch('/app-api/notifications',{
   method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','X-CSRF-TOKEN':document.querySelector('meta[name="csrf-token"]').content,'X-Proteus-Account':document.body.dataset.browserAccount},
   body:JSON.stringify({eventId:crypto.randomUUID(),type:'chat.completed',title,hostId,chatId:'synthetic-notification-chat'})
  }).then(async response=>{if(!response.ok)throw Error(await response.text());return response.json();});
  return Promise.all([request('Clear this notification',hosts[0]),request('Open the second computer’s chat',hosts[1]),request('Mark this notice read',hosts[0])]);
 },noticeHosts);
 const notification=page.locator('.shell-tabbar > #app-notifications');
 for(const themeColor of ['#3b4c3e','#e0eae2','#694581']){
  await page.evaluate(color=>{document.body.style.setProperty('--proteus-control-hover',color);},themeColor);
  await checkControlHover(page,['#app-notifications','.shell-overview-button:not(#app-notifications)','#shell-add-menu > summary']);
 }

 const touchContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,storageState:await context.storageState()});
 try{
  const touchPage=await touchContext.newPage();
  await touchPage.goto(origin+'/browser-home');
  assert.equal(await touchPage.evaluate(()=>matchMedia('(any-hover: none)').matches),true);
  await checkControlHover(touchPage,['#app-notifications','.shell-overview-button:not(#app-notifications)','#shell-add-menu > summary'],{expectHover:false});
 }finally{await touchContext.close();}
 const notificationPanel=page.getByRole('dialog',{name:'Notifications',exact:true});
 assert.equal(await page.getByRole('button',{name:'Notifications',exact:true}).count(),1);
 assert.equal(await notification.evaluate(node=>node.nextElementSibling.getAttribute('aria-label')),'Tab overview');
 const browserAddress=page.locator('#browser-open [name=query]');await browserAddress.fill('Unsent browser address');
 const mainBounds=await page.locator('#main-content').boundingBox();
 await notification.click();await notificationPanel.getByText('Clear this notification',{exact:true}).waitFor();
 assert.deepEqual(await page.locator('#main-content').boundingBox(),mainBounds);
 assert.equal(await browserAddress.inputValue(),'Unsent browser address');
 await notificationPanel.getByRole('button',{name:'Clear Clear this notification',exact:true}).click();
 await notificationPanel.getByText('Clear this notification',{exact:true}).waitFor({state:'detached'});
 const marking=page.waitForResponse(response=>response.url().endsWith('/notifications/'+noticeFixture[2].id)&&response.request().method()==='PATCH');
 await notificationPanel.locator('article').filter({hasText:'Mark this notice read'}).getByRole('button',{name:'Mark read'}).click();
 assert.equal((await marking).ok(),true);
 await page.keyboard.press('Escape');assert.equal(await notification.evaluate(node=>node===document.activeElement),true);
 await notification.click();await notificationPanel.getByText('Open the second computer’s chat',{exact:true}).waitFor();
 await browserAddress.click();assert.equal(await notification.getAttribute('aria-expanded'),'false');
 assert.equal(await browserAddress.inputValue(),'Unsent browser address');
 await page.reload();await notification.click();await notificationPanel.getByText('Open the second computer’s chat',{exact:true}).waitFor();
 assert.equal(await notificationPanel.getByText('Clear this notification',{exact:true}).count(),0);
 assert.equal(await notificationPanel.getByText('Mark this notice read',{exact:true}).count(),0);
 await notificationPanel.locator('article').filter({hasText:'Open the second computer’s chat'}).getByRole('button',{name:'Open chat'}).click();
 await page.waitForURL('**/remote?view=chats&host='+noticeHosts[1]+'&chat=synthetic-notification-chat');
 await page.goto(origin+'/engine-room?tab=notifications');await page.getByText('Clear this notification',{exact:true}).waitFor();
 await page.goto(origin+'/browser-home');
 console.log('WEB_NOTIFICATIONS_PANEL passed top-bar placement, unchanged browser geometry and draft, Escape and outside dismissal, targeted read, correct computer routing, and clear persistence');
 const remembered=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey);assert.deepEqual(remembered,[{type:'browser'}]);await page.reload();assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey),remembered);
 assert.equal(await page.locator('#shell-tabs .shell-tab').count(),1);assert.equal(await page.locator('#shell-tabs').evaluate(node=>getComputedStyle(node).scrollbarWidth),'none');
 await page.goto(origin+'/nutrition');assert.equal(await page.locator('#shell-tabs .shell-tab').count(),1);await page.locator('#shell-tabs .shell-tab button').click();assert.equal(await page.locator('#shell-tabs .shell-tab').count(),0);
 await page.goto(origin+'/nutrition?tab=day&date=2026-10-01');assert.ok(await page.locator('form input[name=_token]').count()>0);assert.equal(await page.locator('meta[name=csrf-token]').count(),1);
 await page.goto(origin+'/nutrition');await page.screenshot({path:'/private/tmp/proteus-web-shell-desktop.png',fullPage:true});
 // Only content descriptors survive reload; malformed and duplicate records disappear.
 await page.evaluate(key=>localStorage.setItem(key,JSON.stringify([{type:'browser'},{type:'browser'},{type:'file',id:'bad',name:'Private'},{type:'feature',name:'nutrition'}])),storageKey);await page.reload();assert.deepEqual(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storageKey),[{type:'browser'}]);
 // Host-scoped chat titles survive section navigation and reload; legacy IDs remain readable.
 const hostA='11111111-1111-4111-8111-111111111111',hostB='22222222-2222-4222-8222-222222222222',sharedId='same-synthetic-run',chatKey='proteus.chat-tabs.v1.'+account;
 await page.evaluate(({storageKey,chatKey,hostA,hostB,sharedId})=>{localStorage.setItem(chatKey,JSON.stringify([{hostId:hostA,id:sharedId,title:'First\n  Mac'},{hostId:hostB,id:sharedId,title:'Second Mac'}]));localStorage.setItem(storageKey,JSON.stringify([{type:'browser'},{type:'chat',hostId:hostA,id:sharedId,title:'First Mac'},{type:'chat',hostId:hostA,id:sharedId,title:'Duplicate'},{type:'chat',hostId:hostB,id:sharedId,title:'Second Mac'}]));},{storageKey,chatKey,hostA,hostB,sharedId});
 await page.reload();assert.equal(await page.locator('[data-shell-chat]').count(),2);assert.equal(await page.locator(`[data-shell-chat-host="${hostA}"] a`).innerText(),'First Mac');assert.equal(await page.locator(`[data-shell-chat-host="${hostB}"] a`).innerText(),'Second Mac');
 await page.goto(origin+'/engine-room');assert.equal(await page.locator(`[data-shell-chat-host="${hostA}"] a`).innerText(),'First Mac');await page.reload();assert.equal(await page.locator(`[data-shell-chat-host="${hostB}"] a`).innerText(),'Second Mac');
 await page.evaluate(({hostA,sharedId})=>document.dispatchEvent(new CustomEvent('proteus:chat-tabs',{detail:{tabs:[{hostId:hostA,id:sharedId,title:'Renamed from Mac'}]}})),{hostA,sharedId});assert.equal(await page.locator(`[data-shell-chat-host="${hostA}"] a`).innerText(),'Renamed from Mac');assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key))[0].title,chatKey),'Renamed from Mac');
 await page.evaluate(({storageKey,chatKey,hostA,sharedId})=>{localStorage.setItem(chatKey,JSON.stringify([{hostId:hostA,id:sharedId}]));localStorage.setItem(storageKey,JSON.stringify([{type:'chat',hostId:hostA,id:sharedId}]));},{storageKey,chatKey,hostA,sharedId});await page.reload();assert.equal(await page.locator(`[data-shell-chat-host="${hostA}"] a`).innerText(),'Chat');
 await page.evaluate(({storageKey,chatKey})=>{localStorage.setItem(chatKey,'[]');localStorage.setItem(storageKey,JSON.stringify([{type:'browser'}]));},{storageKey,chatKey});await page.reload();
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.equal(await page.locator('.sidebar').evaluate(node=>node.getBoundingClientRect().top),40);assert.equal(await page.locator('.shell-tab-brand span').last().isVisible(),true);await page.locator('#shell-rail-toggle').click();
 await page.getByRole('button',{name:'Sign out',exact:true}).waitFor({state:'visible'});
 assert.equal(await page.locator('.account-name').innerText(),'Synthetic one');await page.screenshot({path:'/private/tmp/proteus-web-shell-mobile.png',fullPage:true});
 await page.setViewportSize({width:1440,height:1000});await page.goto(origin+'/team');await page.locator('#team-form').waitFor();await checkControlHover(page,['[data-team-tab=overview]','#team-add-menu > summary']);await page.locator('#team-form [name=name]').fill('Synthetic standup');await page.locator('#team-form [name=instructions]').fill('One useful update');await page.locator('#team-form [name=members]').fill('! Alex\nSam\nJordan');await page.locator('#team-form button[type=submit],#team-form button.primary').click();await page.getByRole('button',{name:'Synthetic standup · 3'}).waitFor();
 await page.locator('#standup-link-form [name=title]').fill('Shared board');await page.locator('#standup-link-form [name=url]').fill('https://example.test/shared-board');await page.locator('#standup-link-form button').click();await page.locator('.standup-link-row').waitFor();
 const originalLinkID=await page.locator('[data-standup-edit]').getAttribute('data-standup-edit');
 await page.locator('[data-standup-edit]').click();await page.locator('dialog [name=title]').fill('Updated shared board');await page.locator('dialog [type=submit]').click();await page.getByRole('cell',{name:'Updated shared board',exact:true}).waitFor();
 assert.equal(await page.locator('[data-standup-edit]').getAttribute('data-standup-edit'),originalLinkID);assert.equal(await page.locator('.standup-link-url').innerText(),'https://example.test/shared-board');
 await page.locator('#team-form [name=instructions]').fill('Updated agenda');await page.locator('#team-form button.primary').click();await page.getByRole('cell',{name:'Updated shared board',exact:true}).waitFor();assert.equal(await page.locator('[data-standup-edit]').getAttribute('data-standup-edit'),originalLinkID);
 await page.reload();await page.getByRole('cell',{name:'Updated shared board',exact:true}).waitFor();
await page.locator('[data-team-tab=standup]').click();await page.locator('.standup-panel li').first().waitFor();assert.equal(await page.locator('.standup-panel li').count(),3);assert.match(await page.locator('.standup-panel li').first().innerText(),/Alex/);await page.locator('#standup-dock').click();assert.equal(await page.locator('.standup-docked').count(),1);assert.equal(await page.locator('[data-standup-edit]').getAttribute('data-standup-edit'),originalLinkID);await page.screenshot({path:'/private/tmp/proteus-web-team.png',fullPage:true});await page.locator('[data-standup-remove]').click();await page.getByText('No links saved for this list.',{exact:true}).waitFor();
 await page.goto(origin+'/browser-home');await page.waitForFunction(()=>document.activeElement?.name==='query');await page.locator('#browser-open [name=query]').press('Escape');await page.locator('#browser-save-link [name=title]').fill('Synthetic docs');await page.locator('#browser-save-link [name=url]').fill('https://example.test/docs?view=team');await page.locator('#browser-save-link button').click();await page.locator('#browser-links a').waitFor();assert.equal(await page.locator('#browser-links a').getAttribute('target'),'_blank');assert.equal(await page.locator('#browser-links a').getAttribute('href'),'https://example.test/docs?view=team');await page.screenshot({path:'/private/tmp/proteus-web-browser-home.png',fullPage:true});
 // A signed-in browser with no default computer can open a URL, while history stays on its owner.
 const address = page.locator('#browser-open [name=query]');
 await page.locator('#browser-history').getByText('Choose a Default computer in Engine Room.',{exact:true}).waitFor();
 await address.click();
 await page.locator('.browser-recents').getByText('Recent sites are unavailable. You can still enter a website or search.').waitFor();
 await address.press('Escape');
 await context.route('https://example.test/**', route => route.fulfill({contentType:'text/html',body:'Synthetic browser target'}));
 await address.fill('https://example.test/local-visit');
 const opened = context.waitForEvent('page');
 await page.locator('#browser-open button').click();
 const popup = await opened;
 await popup.getByText('Synthetic browser target').waitFor();
 await popup.close();
 await page.goto(origin+'/engine-room?tab=setup');await page.locator('#preferences-form').waitFor();await page.locator('#preferences-form [name=timezone]').fill('America/Denver');await page.locator('#preferences-form [name=allowanceDisplay]').selectOption('collapsed');await page.locator('#preferences-form button').click();await page.locator('#shell-rail-toggle').focus();await page.locator('[data-engine-tab=notifications]').click();await page.getByRole('heading',{name:'Notifications',exact:true}).waitFor();await page.screenshot({path:'/private/tmp/proteus-web-engine-room.png',fullPage:true});await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'/private/tmp/proteus-web-engine-room-mobile.png',fullPage:true});await page.goto(origin+'/nutrition');
 // Current route still works without JS; section links/forms are ordinary Laravel requests.
 const plain=await browser.newContext({javaScriptEnabled:false,storageState:await context.storageState()});const plainPage=await plain.newPage();await plainPage.goto(origin+'/nutrition');assert.equal(await plainPage.getByRole('heading',{name:'Nutrition',exact:true}).count(),1);assert.equal(await plainPage.getByRole('link',{name:'Life',exact:true}).count(),1);await plain.close();
 await page.evaluate(account=>localStorage.setItem('proteus-remote-ui:'+account,JSON.stringify({selectedHost:'synthetic'})),account);
 await page.locator('#shell-rail-toggle').focus();await page.getByRole('button',{name:'Sign out',exact:true}).click();await page.waitForURL('**/login');assert.equal(await page.evaluate(key=>localStorage.getItem(key),storageKey),null);assert.equal(await page.evaluate(account=>localStorage.getItem('proteus-remote-ui:'+account),account),null);
 // Account separation is enforced even if an old account record exists in this browser.
 await page.evaluate(key=>localStorage.setItem(key,JSON.stringify([{type:'browser'}])),storageKey);await login('two');const second=await page.locator('body').getAttribute('data-browser-account');assert.notEqual(account,second);assert.deepEqual(await page.evaluate(account=>JSON.parse(localStorage.getItem('proteus.content-tabs.v1.'+account)||'[]'),second),[]);assert.equal(await page.locator('#shell-tabs .shell-tab').count(),0);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,checks:24,screenshots:['/private/tmp/proteus-web-shell-desktop.png','/private/tmp/proteus-web-shell-mobile.png']}));
}catch(error){console.error(JSON.stringify({error:error.message,url:page?.url(),errors,body:await page?.locator('body').innerText().catch(()=>null)}));throw error;}finally{await browser?.close();php?.kill('SIGTERM');if(php&&php.exitCode===null)await new Promise(resolve=>php.once('exit',resolve));fs.rmSync(home,{recursive:true,force:true});}
