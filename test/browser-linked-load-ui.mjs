import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-linked-tab-')));
fs.writeFileSync(path.join(home,'settings.json'),JSON.stringify({
 schemaVersion:1,provider:'rehearsal',timezone:'UTC',workspace:{cwd:home,additionalDirectories:[]},skillDirectories:[],mcpServers:{}
}));
let releaseResponse;
const server=http.createServer((req,res)=>{
 res.setHeader('content-type','text/html');
 if(req.url==='/pending'){releaseResponse=()=>res.end('<title>Loaded link target</title><p>Finished</p>');return;}
 res.end('<title>Source tab</title><a href="/pending">Pending link</a>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const site='http://127.0.0.1:'+server.address().port;
let app;
try{
 app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+path.join(home,'electron')],env:{...process.env,PROTEUS_HOME:home,PORT:'0'}});
 const page=await app.firstWindow();
 await page.locator('#topbar-home').waitFor();
 const browser=options=>page.evaluate(args=>window.desktop.browser(args),options);
 const first=await browser({action:'create',url:site});
 await page.locator(`[data-tab="${first.id}"]`).click();
 await app.evaluate(({app},{id,url})=>{
  const owner=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser();
  owner.actions.menu(owner.get(id),{linkURL:url,linkText:'Pending link'}).items[0].click();
 },{id:first.id,url:site+'/pending'});
 const start=performance.now();
 const placeholder=await page.waitForFunction(async url=>{
  const tab=(await window.desktop.browser({action:'list'})).find(row=>row.url===url);
  return tab&&tab.loading&&document.querySelector('.tabitem.selected [data-tab]')?.dataset.tab===tab.id?tab:null;
 },site+'/pending',{timeout:3000});
 const tab=await placeholder.jsonValue();
 assert.notEqual(tab.id,first.id);
 const visibleMs=Math.round(performance.now()-start);
 const deadline=Date.now()+3000;
 while(!releaseResponse&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,25));
 assert.ok(releaseResponse,'The tab became visible while the site still withheld its response');
 releaseResponse();
 await page.waitForFunction(async id=>(await window.desktop.browser({action:'list'})).some(tab=>tab.id===id&&!tab.loading&&tab.title==='Loaded link target'),tab.id);
 assert.equal((await browser({action:'list'})).filter(item=>item.url===site+'/pending').length,1);
 console.log(JSON.stringify({visibleMs,summary:'Right-click opened one adjacent tab before the site returned its first response'}));
}finally{
 releaseResponse?.();
 await app?.close();
 await new Promise(resolve=>server.close(resolve));
 fs.rmSync(home,{recursive:true,force:true});
}
