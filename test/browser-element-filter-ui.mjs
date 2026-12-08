import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
import {closeTestElectron} from './electron-cleanup.mjs';

const fixture=await sidebarFixture();
let app,tab;
const host=(fn,value)=>app.evaluate(({app},{code,value,id})=>{
 const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),browser=main.getBrowser();
 const contents=id&&browser.get(id).view.webContents;
 return new Function('browser','contents','value','main','return ('+code+')(browser,contents,value,main)')(browser,contents,value,main);
},{id:tab?.id,code:fn.toString(),value});
const until=async(fn,label)=>{
 for(let i=0;i<120;i++){
  const result=await fn();if(result)return result;
  await new Promise(resolve=>setTimeout(resolve,50));
 }
 throw Error('Timed out: '+label);
};
const menu=async title=>until(async()=>{
 for(const page of app.windows())if(page.url().endsWith('/browser-page-menu.html')&&await page.title()===title)return page;
 return false;
},title);
const choose=async(title,label)=>(await menu(title)).getByRole('menuitem',{name:label,exact:true}).click();
const pageMenu='Proteus context menu',picker='Block this element';
const previewHTML='<style>section{margin:12px;padding:18px;background:#abc}</style><section class="promo-card"><a class="ad-link" href="/outbound-ad"><span class="xyZmQq">One offer</span></a></section><section class="promo-card"><span>Other offer</span></section><h1>Article</h1>';

async function launch(){
 app=await electron.launch({executablePath:process.env.PROTEUS_TEST_EXECUTABLE,args:[...(process.env.PROTEUS_TEST_EXECUTABLE?[]:['.']),'--use-mock-keychain','--user-data-dir='+fixture.locations.userData],env:{...process.env,
  PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}});
 const shell=await app.firstWindow();await shell.locator('#topbar-home').waitFor();
 await app.evaluate(({app,BrowserWindow})=>{app.focus({steal:true});BrowserWindow.getAllWindows()[0].focus();});
 return shell;
}

try{
 let shell=await launch();
 tab=await shell.evaluate(url=>window.desktop.browser({action:'create',url}),fixture.origin+'/element-filter');
 await shell.locator('[data-tab-container="'+tab.id+'"]').click();
 await host(async(_browser,wc,html)=>{
  await wc.executeJavaScript('document.body.innerHTML='+JSON.stringify(html));
  if(!wc.debugger.isAttached())wc.debugger.attach('1.3');
 },previewHTML);
 const right=selector=>host(async(_browser,wc,selector)=>{
  const point=await wc.executeJavaScript(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{...point,type:'mousePressed',button:'right',buttons:2,clickCount:1});
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{...point,type:'mouseReleased',button:'right',buttons:0,clickCount:1});
 },selector);
 const hidden=async()=>host((_browser,wc)=>wc.executeJavaScript(`[...document.querySelectorAll('.promo-card')].filter(node=>getComputedStyle(node).display==='none').length`));
 await right('.xyZmQq');
 const linkMenu=await menu(pageMenu);
 await linkMenu.getByRole('menuitem',{name:/^Lookup /}).waitFor();
 const rows=await linkMenu.locator('[role="menu"] > *').evaluateAll(nodes=>nodes.map(node=>node.matches('hr')?'---':node.textContent));
 const lookupRow=rows.findIndex(label=>label.startsWith('Lookup '));
 assert.equal(lookupRow,rows.findLastIndex(label=>label.startsWith('Open Link in '))+2);
 assert.deepEqual(rows.slice(lookupRow-1,lookupRow+3),['---',rows[lookupRow],'---','Copy Link']);
 assert.ok(rows.indexOf('Block this element')>rows.indexOf('Copy Link'));
 assert.ok(rows.indexOf('Block this element')<rows.indexOf('Inspect Element'));
 await choose(pageMenu,'Block this element');
 await choose(picker,'Select enclosing element');
 assert.equal(await (await menu(picker)).getByRole('menuitem',{name:'Save for this site'}).isEnabled(),true);
 await choose(picker,'Hide once');
 await until(()=>host((_browser,wc)=>wc.executeJavaScript("getComputedStyle(document.querySelector('.ad-link')).display==='none'")),'linked ad hidden');
 assert.ok((await host((_browser,wc)=>wc.getURL())).endsWith('/element-filter'),'picker does not follow the ad link');
 await right('h1');await choose(pageMenu,'Undo element block');
 await until(()=>host((_browser,wc)=>wc.executeJavaScript("getComputedStyle(document.querySelector('.ad-link')).display!=='none'")),'linked ad restored');
 const pick=async()=>{
  await right('.xyZmQq');await choose(pageMenu,'Block this element');
  assert.equal(await (await menu(picker)).getByRole('menuitem',{name:'Save for this site'}).isDisabled(),true);
  await choose(picker,'Select enclosing element');
  await choose(picker,'Select enclosing element');
 };
 await pick();
 await choose(picker,'Preview hiding 2 elements');
 await until(async()=>await hidden()===2,'preview hides both reviewed matches');
 await choose(picker,'Cancel');
 await until(async()=>await hidden()===0,'cancel restores all matches');
 await pick();await choose(picker,'Hide once');
 await until(async()=>await hidden()===1,'only selected element is hidden once');
 await right('h1');await choose(pageMenu,'Undo element block');
 await until(async()=>await hidden()===0,'undo restores hidden element');
 await pick();await choose(picker,'Preview hiding 2 elements');
 await until(async()=>await hidden()===2,'preview is applied before navigation');
 const previewWindow=await menu(picker);
 await host(async(_browser,wc,url)=>wc.loadURL(url),fixture.origin+'/element-filter-next');
 await until(()=>previewWindow.isClosed(),'navigation closes the picker');
 await host((_browser,wc,html)=>wc.executeJavaScript('document.body.innerHTML='+JSON.stringify(html)),previewHTML);
 await until(async()=>await hidden()===0,'new document is not affected by the previous preview');
 await pick();await choose(picker,'Hide once');
 await until(async()=>await hidden()===1,'temporary rule applied before reload');
 await host(async(_browser,wc,url)=>wc.loadURL(url),fixture.origin+'/element-filter');
 await host((_browser,wc,html)=>wc.executeJavaScript('document.body.innerHTML='+JSON.stringify(html)),previewHTML);
 await until(async()=>await hidden()===0,'one-time hide clears with the previous document');
 await pick();await choose(picker,'Save for this site');
 await until(async()=>await hidden()===2,'saved filter applies immediately');
 const getRules=action=>shell.evaluate(input=>window.desktop.browser(input),action);
 const [rule]=await getRules({action:'element-filters-list'});
 assert.equal(rule.selector,'section.promo-card');
 await host((_browser,wc)=>wc.reload());await until(()=>host((_browser,wc)=>!wc.isLoading()),'reload');
 await host((_browser,wc,html)=>wc.executeJavaScript('document.body.innerHTML='+JSON.stringify(html)),previewHTML);
 await until(async()=>await hidden()===2,'saved filter survives reload');
 const alternateOrigin=fixture.origin.replace('127.0.0.1','localhost');
 const isolated=await host(async(browser,_wc,{url,alternateOrigin,html},main)=>{
  const profiles=main.getService().browserProfiles;
  profiles.account={life:{api:{identity:()=>({origin:'https://synthetic.example',accountId:'filter-test'})}},
   request:async()=>({items:[{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',name:'Alternate',revision:1,settings:{}}]})};
  await profiles.handle({action:'enable',enabled:true});
  const sameSiteOtherProfile=await browser.create(url,null,null,{profileId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'});
  const otherSite=await browser.create(alternateOrigin+'/element-filter');
  const visibility=[];
  for(const candidate of [sameSiteOtherProfile,otherSite]){
   const wc=browser.get(candidate.id).view.webContents;
   await wc.executeJavaScript('document.body.innerHTML='+JSON.stringify(html));
   visibility.push(await wc.executeJavaScript("getComputedStyle(document.querySelector('.promo-card')).display!=='none'"));
  }
  return visibility;
 },{url:fixture.origin+'/element-filter',alternateOrigin,html:previewHTML});
 assert.deepEqual(isolated,[true,true],'rules are scoped to the reviewed site and browser profile');
 await closeTestElectron(app);app=null;tab=null;
 shell=await launch();
 tab=await shell.evaluate(url=>window.desktop.browser({action:'create',url}),fixture.origin+'/element-filter');
 await shell.locator('[data-tab-container="'+tab.id+'"]').click();
 await host((_browser,wc,html)=>wc.executeJavaScript('document.body.innerHTML='+JSON.stringify(html)),previewHTML);
 await until(async()=>await hidden()===2,'saved filter survives owner restart');
 await getRules({action:'element-filters-enable',id:rule.id,enabled:false});
 await until(async()=>await hidden()===0,'disable restores matches');
 await getRules({action:'element-filters-remove',id:rule.id});
 assert.deepEqual(await getRules({action:'element-filters-list'}),[]);
 const framePoint=await host(async(_b,wc,url)=>{
  wc.on('context-menu',(_event,params)=>{wc.testMenuFrame={x:params.x,y:params.y,url:params.frame?.url};});
  await wc.executeJavaScript('document.body.insertAdjacentHTML("beforeend",'+JSON.stringify('<iframe id="cross-frame" src="'+url+'"></iframe>')+')');
  if(!wc.debugger.isAttached())wc.debugger.attach('1.3');
  for(let attempt=0;attempt<40;attempt++){
   const frame=wc.mainFrame.frames.find(child=>child.url===url&&!child.detached);
   if(frame&&await frame.executeJavaScript('!!document.body')){
    await frame.executeJavaScript("document.body.innerHTML='<button id=\"frame-button\" style=\"margin:16px;width:110px;height:40px\">Frame offer</button>'; window.addEventListener('contextmenu',e=>window.testContext={trusted:e.isTrusted,tag:e.target?.tagName,x:e.clientX,y:e.clientY});");
    return wc.executeJavaScript("(()=>{const r=document.querySelector('#cross-frame').getBoundingClientRect();return {x:r.x+55,y:r.y+40};})()");
   }
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  return null;
 },alternateOrigin+'/fixture-frame');
 assert.ok(framePoint,'cross-origin frame loaded');
 await host(async(_b,wc,point)=>{
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{...point,type:'mousePressed',button:'right',buttons:2,clickCount:1});
  await wc.debugger.sendCommand('Input.dispatchMouseEvent',{...point,type:'mouseReleased',button:'right',buttons:0,clickCount:1});
 },framePoint);
 const observedMenu=await menu(pageMenu);
 if(!await observedMenu.getByRole('menuitem',{name:'Block this element',exact:true}).count()){
  const evidence=await host(async(b,wc)=>({event:wc.testMenuFrame,frame:await wc.mainFrame.frames[0].executeJavaScript('window.testContext'),
   rules:b.elementFilter.frameRules(b.get(b.tabForContents(wc).id),wc.mainFrame.frames[0])}));
  throw Error('Clicked frame did not offer element filtering '+JSON.stringify(evidence));
 }
 await choose(pageMenu,'Block this element');
 await choose(picker,'Hide once');
 await until(()=>host((_browser,wc)=>wc.mainFrame.frames[0].executeJavaScript("getComputedStyle(document.querySelector('#frame-button')).display==='none'")),'hide in clicked frame');
 assert.equal(await hidden(),0,'frame action leaves main-frame cards visible');
 console.log('PASS native picker, unstable target, multiple matches, preview, cancel, hide once, Undo, save, reload and rule management');
}finally{if(app)await closeTestElectron(app);await fixture.cleanup();}
