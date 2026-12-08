// The real Electron request pipeline with synthetic HTTPS responses only.
import {_electron as electron} from 'playwright';import assert from 'node:assert/strict';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
import {closeTestElectron} from './electron-cleanup.mjs';
const f=await sidebarFixture();let app;
const host=(fn,value)=>app.evaluate(({app},{code,value})=>new Function('main','value','return ('+code+')(main,value)')(process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),value),{code:fn.toString(),value});
const until=async fn=>{for(let i=0;i<250;i++){const value=await fn();if(value)return value;await new Promise(resolve=>setTimeout(resolve,100));}throw Error('Synthetic Fox filtering did not settle');};
try{
 app=await electron.launch({executablePath:process.env.PROTEUS_TEST_EXECUTABLE,args:[...(process.env.PROTEUS_TEST_EXECUTABLE?[]:['.']),'--use-mock-keychain'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:f.locations.root,CODEX_HOME:f.auth,PORT:'0'}});
 await (await app.firstWindow()).locator('#topbar-home').waitFor();
 await host(main=>{
  const browser=main.getBrowser();
  const {ElectronBlocker}=process.mainModule.require(process.cwd()+'/node_modules/@ghostery/adblocker-electron');
  browser.blocker.engine=ElectronBlocker.parse('');
  browser.blocker.updatedAt=new Date().toISOString();
  const scripts={'/assets/js/synthetic/ems.js':'window.oldLoader=true',
   '/files/hcppuzlh1/d5l.js':'window.currentLoader=true',
   '/static/js/n788j14hc/kj':'window.rotatedLoader=true',
   '/openads/img/admr.js':'var admrlLoaded=true',
   '/article.js':`setTimeout(()=>{
     const seed=Math.random().toString(36).slice(2);
     const wall=document.createElement('div'),notice=document.createElement('div');
     wall.className='wall-'+seed;
     wall.style.cssText='position:fixed;inset:0;z-index:2147483647';
     wall.innerHTML='It looks like you are using an ad blocker. Our journalism is supported through advertising. <a href="https://getadmiral.com/">Powered By</a>';
     notice.className='notice-'+seed;
     notice.style.cssText='position:fixed;bottom:0;z-index:2147483638';
     notice.textContent='You are seeing this message because ad or script blocking software is interfering with this page. Disable any ad or script blocking software, then reload this page.';
     document.body.append(wall,notice);
     document.documentElement.style.overflow=document.body.style.overflow='hidden';
     const dialog=document.querySelector('dialog');
     if(location.search.includes('dialog'))dialog.showModal();
     window.walls={wall,notice};
   },100);`};
  browser.sessionFor('default').protocol.handle('https',request=>{
   const script=scripts[new URL(request.url).pathname];
   if(script)return new Response(script,{headers:{'Content-Type':'application/javascript'}});
   return new Response(`<!doctype html><main style="min-height:4200px"><h1>Synthetic article</h1></main><dialog>Ordinary site dialog</dialog>
    <script src="https://woodstockcustom.com/assets/js/synthetic/ems.js"></script>
    <script src="https://succeedscene.com/files/hcppuzlh1/d5l.js"></script>
    <script src="https://doeeyeddear.com/static/js/n788j14hc/kj"></script>
    <script src="https://doeeyeddear.com/openads/img/admr.js"></script>
    <script src="/article.js"></script>`,{headers:{'Content-Type':'text/html'}});
  });
 });
 const fox='https://www.foxnews.com/synthetic-article';
 const inspect=id=>host((main,id)=>main.getBrowser().get(id).view.webContents.executeJavaScript(`window.walls?({
   article:document.querySelector('h1').textContent,bait:window.admrlLoaded,
   loaders:[!!window.oldLoader,!!window.currentLoader,!!window.rotatedLoader],
   prompts:Object.values(window.walls).map(node=>getComputedStyle(node).display==='none'),
   lock:[document.documentElement,document.body].map(node=>node.style.overflow),wall:window.walls.wall.className}):null`),id);
 async function verify(id,blocked,unlocked){
  const result=await until(async()=>{
   const state=await inspect(id);
   return state?.prompts.every(hidden=>hidden===blocked)&&state.lock.every(value=>value===(unlocked?'':'hidden'))&&state;
  });
  assert.equal(result.article,'Synthetic article');
  assert.equal(result.bait,true);
  assert.deepEqual(result.loaders,Array(3).fill(!blocked));
  return result.wall;
 }
 for(const scenario of [
  {url:fox,enabled:true,blocked:true,unlocked:true,reload:true},
  {url:fox+'?dialog',enabled:true,blocked:true,unlocked:false,dialog:true},
  {url:fox,enabled:false,blocked:false,unlocked:false},
  {url:fox,enabled:true,exceptions:['https://www.foxnews.com'],blocked:false,unlocked:false},
  {url:'https://foxnews.com.example.com/synthetic-article',enabled:true,blocked:false,unlocked:false},
 ]){
  const {blocked,unlocked}=scenario;
  const id=await host(async(main,{url,enabled,exceptions=[]})=>{
   await main.getService().browserProfiles.handle({action:'settings',id:'default',settings:{blockingEnabled:enabled,exceptions}});
   return (await main.getBrowser().create(url)).id;
  },scenario);
  if(!blocked)await new Promise(resolve=>setTimeout(resolve,250));
  const first=await verify(id,blocked,unlocked);
  if(scenario.reload){
   await host(async(main,id)=>{const wc=main.getBrowser().get(id).view.webContents;await wc.loadURL(wc.getURL());},id);
   assert.notEqual(await verify(id,true,true),first,'the regenerated wall is hidden after reload');
   await host(async(main,id)=>{
    const wc=main.getBrowser().get(id).view.webContents;
    if(!wc.debugger.isAttached())wc.debugger.attach('1.3');
    await wc.debugger.sendCommand('Input.dispatchMouseEvent',{type:'mouseWheel',x:40,y:100,deltaX:0,deltaY:680});
   },id);
   await until(()=>host((main,id)=>main.getBrowser().get(id).view.webContents.executeJavaScript('scrollY>100'),id));
  }
  if(scenario.dialog){
   await host((main,id)=>main.getBrowser().get(id).view.webContents.executeJavaScript("document.querySelector('dialog').close()"),id);
   await verify(id,true,true);
  }
  await host((main,id)=>main.getBrowser().close(id),id);
 }
 console.log('PASS Fox loaders, rotating overlay and banner, reload and wheel scrolling, ordinary dialog, profile toggle, site exception and origin scope');
}finally{if(app)await closeTestElectron(app);await f.cleanup();}
