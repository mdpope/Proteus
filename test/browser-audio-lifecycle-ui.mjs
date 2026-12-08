// Actual WebAudio and multiple native windows in a disposable owner.
import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import http from 'node:http';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';

const fixture=await sidebarFixture();
const server=http.createServer((_,response)=>response.end('<!doctype html><title>Audio lifecycle</title>'));
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const audioScript=`window.audio=new AudioContext();const oscillator=audio.createOscillator(),gain=audio.createGain();
gain.gain.value=0.01;oscillator.connect(gain).connect(audio.destination);oscillator.start();audio.resume();true`;
let app;
const launch=async()=>{app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+fixture.locations.userData],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}});};
const native=(fn,value)=>app.evaluate(({app,webContents},{code,value})=>new Function('main','value','webContents','return ('+code+')(main,value,webContents)')(process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),value,webContents),{code:fn.toString(),value});
const until=async(fn,label)=>{
 for(let count=0;count<200;count++){const result=await fn();if(result)return result;await new Promise(resolve=>setTimeout(resolve,50));}
 throw Error('Timed out: '+label);
};
const session=page=>page.evaluate(()=>window.desktop.workspaceSession({action:'get'}));
const inventory=page=>page.evaluate(()=>window.desktop.browser({action:'list'}));

try {
 await launch();
 const first=await app.firstWindow();
 await first.locator('#topbar-home').waitFor();
 const opened=app.waitForEvent('window');
 await native(main=>main.createWindow());
 const second=await opened;
 await second.locator('#topbar-home').waitFor();
 const secondId=await second.evaluate(()=>window.desktop.windowId);

 const survivor=await first.evaluate(url=>window.desktop.browser({action:'create',url,unloaded:true}),origin+'/keep');
 await until(async()=>(await session(first))?.tabs.some(tab=>tab.id===survivor.id),'saved tab in first window');
 const playing=await second.evaluate(url=>window.desktop.browser({action:'create',url}),origin+'/playing');
 const audioId=await native(async(main,{id,script})=>{
  const wc=main.getBrowser().get(id).view.webContents;
  await wc.executeJavaScript(script,true);
  return wc.id;
 },{id:playing.id,script:audioScript});
 await until(async()=>(await inventory(second)).some(tab=>tab.id===playing.id&&tab.audioPlaying),'second window reports real WebAudio');
 assert.ok(!(await inventory(first)).some(tab=>tab.audioPlaying),'first-window inventory is scoped to its own pages');

 const duplicate=await native(async(main,{id,url})=>{
  const browser=main.getBrowser();
  try {await browser.create(url,null,null,{id});return 'created';}
  catch(error){return error.message;}
 },{id:playing.id,url:origin+'/duplicate'});
 const duplicateResult=await native((main,{id,audioId},webContents)=>{
  const original=webContents.fromId(audioId);
  return {registered:main.getBrowser().tabs.get(id)?.view?.webContents.id,originalPlaying:original?.isCurrentlyAudible()};
 },{id:playing.id,audioId});
 assert.match(duplicate,/browser tab already exists/i,JSON.stringify(duplicateResult));
 assert.deepEqual(duplicateResult,{registered:audioId,originalPlaying:true});

 const race=await native(async(main,{url,windowId})=>{
  const browser=main.getBrowser();
  return main.getWindows().run(windowId,async()=>{
   const {id}=await browser.create(url,null,null,{unloaded:true});
   const store=browser.cookieStores.get('default'),ready=store.ready;
   let resume;
   store.ready=new Promise(resolve=>{resume=resolve;});
   const reload=browser.reload(id).then(()=>null,error=>error.message);
   try {await browser.close(id);}
   finally {store.ready=ready;resume();}
   return {id,error:await reload,registered:browser.tabs.has(id)};
  });
 },{url:origin+'/late',windowId:secondId});
 assert.equal(race.error,'This browser tab is closed.');
 assert.equal(race.registered,false);

 const playingTab=second.locator('[data-tab-container="'+playing.id+'"]');
 await playingTab.locator('[aria-label="Audio playing"]').waitFor();
 await playingTab.locator('.tabclose').click();
 await until(()=>native((_main,id,webContents)=>!webContents.fromId(id),audioId),'closing the audible tab destroys its renderer');
 await playingTab.waitFor({state:'detached'});
 assert.ok((await inventory(first)).some(tab=>tab.id===survivor.id));
 await until(async()=>!(await session(second))?.tabs.some(tab=>[playing.id,race.id].includes(tab.id)),'closed pages removed from saved session');

 await app.close();app=null;
 await launch();
 const restored=await until(async()=>{
  const pages=app.windows().filter(page=>page.url().startsWith('http'));
  if(pages.length!==2)return;
  const records=await Promise.all(pages.map(session));
  if(records.every(Boolean))return records;
 },'both windows restore the saved session');
 assert.ok(restored.some(record=>record.tabs.some(tab=>tab.url===origin+'/keep')));
 assert.ok(restored.every(record=>record.tabs.every(tab=>![origin+'/playing',origin+'/late'].includes(tab.url))));
 const audioAfterStartup=await native((_main,origin,webContents)=>webContents.getAllWebContents().some(wc=>wc.getURL().startsWith(origin)&&wc.isCurrentlyAudible()),origin);
 assert.equal(audioAfterStartup,false);
 console.log('PASS two windows, real WebAudio, duplicate ID rejection, close during reload, renderer destruction and quiet restart');
} finally {
 await app?.close().catch(()=>{});
 await new Promise(resolve=>server.close(resolve));
 await fixture.cleanup();
}
