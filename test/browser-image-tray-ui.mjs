// Real Chromium context events and native view stacking, with disposable local data.
import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';

const fixture=await sidebarFixture(),png=await fs.readFile(new URL('../desktop/icon.png',import.meta.url));
const server=http.createServer((request,response)=>{
  if(request.url==='/image.png'){response.setHeader('Content-Type','image/png');response.end(png);return;}
  response.setHeader('Content-Type','text/html');
  response.end('<title>Local image fixture</title><style>img{display:block;width:80px;height:80px}</style><button onclick="this.textContent=\'Clicked\'">Page control</button><img id="plain" src="/image.png"><a href="/landing"><img id="linked" src="/image.png"></a><img id="inline" src="data:image/png;base64,'+png.toString('base64')+'"><canvas id="canvas" width="40" height="40"></canvas>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let app;
async function until(read,message) {
  for(let n=0;n<150;n++){const result=await read();if(result)return result;await new Promise(resolve=>setTimeout(resolve,80));}
  throw Error(message);
}
try {
  app=await electron.launch({args:['.','--use-mock-keychain'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,CODEX_HOME:fixture.auth,PORT:'0'}});
  const shell=await app.firstWindow(),cmd=value=>shell.evaluate(args=>window.desktop.browser(args),value);
  await shell.locator('#topbar-home').waitFor();
  await shell.locator('[data-preview-workspace-expand="'+fixture.studio.id+'"]').click();
  await shell.locator('[data-preview-project="'+fixture.project.id+'"]').first().click();
  const tab=(await cmd({action:'list'})).find(item=>item.url.endsWith('/favicon-tab'));
  await shell.locator('[data-chat-subtab="'+tab.id+'"]').click();
  await cmd({action:'navigate',id:tab.id,url:origin+'/board'});
  const output=path.join(fixture.temporary,'saved-image.png');
  await app.evaluate(({app,Menu,dialog,clipboard},{id,output})=>{
    const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'), b=main.getBrowser(), tab=b.get(id), contents=tab.view.webContents;
    globalThis.imageFixture={b,tab,contents,main};
    Menu.prototype.popup=function(){imageFixture.menu=this;};
    clipboard.writeText=text=>{imageFixture.copied=text;};
    contents.copyImageAt=(x,y)=>{imageFixture.pixels=[x,y];};
    dialog.showSaveDialog=async(_window,options)=>{imageFixture.saveOptions=options;return {canceled:false,filePath:output};};
  },{id:tab.id,output});
  const rightClick=async selector=>{
    const point=await app.evaluate(async(_electron,selector)=>{
      const {contents}=imageFixture;
      const box=await contents.executeJavaScript('document.querySelector('+JSON.stringify(selector)+').getBoundingClientRect().toJSON()');
      const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
      imageFixture.menu=null;
      contents.sendInputEvent({type:'mouseMove',x,y});
      for(const type of ['mouseDown','mouseUp'])contents.sendInputEvent({type,button:'right',clickCount:1,x,y});
      return [x,y];
    },selector);
    const labels=await until(()=>app.evaluate(()=>imageFixture.menu?.items.map(item=>item.label)),'Chromium image menu did not open');
    return {labels,point};
  };
  const clickMenu=label=>app.evaluate((_electron,label)=>imageFixture.menu.items.find(item=>item.label===label).click(),label);
  const plain=await rightClick('#plain');
  for(const label of ['Open Image in New Tab','Save Image As…','Copy Image','Copy Image Address','Inspect Element'])assert.ok(plain.labels.includes(label),label);
  await clickMenu('Copy Image');assert.deepEqual(await app.evaluate(()=>imageFixture.pixels),plain.point);
  const linked=await rightClick('#linked');assert.ok(linked.labels.includes('Copy Link'));
  await clickMenu('Copy Link');assert.equal(await app.evaluate(()=>imageFixture.copied),origin+'/landing');
  await clickMenu('Copy Image Address');assert.equal(await app.evaluate(()=>imageFixture.copied),origin+'/image.png');
  await clickMenu('Save Image As…');
  await until(async()=>(await fs.stat(output).catch(()=>null))?.size===png.length,'Image download did not complete');
  assert.deepEqual(await fs.readFile(output),png);
  assert.equal(path.basename(await app.evaluate(()=>imageFixture.saveOptions.defaultPath)),'image.png');
  const inline=await rightClick('#inline');assert.ok(inline.labels.includes('Copy Image'));
  assert.ok(!inline.labels.includes('Open Image in New Tab'));assert.ok(!inline.labels.includes('Copy Image Address'));
  const ordinary=await rightClick('button');assert.ok(!ordinary.labels.includes('Copy Image'));
  await rightClick('#plain');await clickMenu('Open Image in New Tab');
  const opened=await until(async()=>(await cmd({action:'list'})).find(item=>item.id!==tab.id&&item.url===origin+'/image.png'),'New image tab did not open');
  assert.equal(opened.profileId,tab.profileId);assert.equal(opened.parentId,tab.parentId);
  await shell.locator('[data-chat-subtab="'+tab.id+'"]').click();
  if(process.platform==='darwin'){
    const inspect=()=>app.evaluate(()=>{
      const {b,tab}=imageFixture;
      const views=b.window.contentView.children, overlay=views.find(v=>v.webContents?.getURL().endsWith('/screenshot-share/tray.html'));
      return {page:tab.view.getBounds(),visible:tab.view.getVisible(),overlay:overlay?.getVisible()?overlay.getBounds():null,top:!!overlay&&views.at(-1)===overlay};
    });
    const before=await until(async()=>{const s=await inspect();return s.visible&&s;},'Source website did not return');
    await app.evaluate(async(_electron,bytes)=>{
      const bridge=imageFixture.main.getScreenshotShare(),{port,token}=await bridge.start();
      const response=await fetch('http://127.0.0.1:'+port+'/screenshot',{method:'POST',headers:{authorization:'Bearer '+token,'x-proteus-screenshot':process.mainModule.require('node:crypto').randomUUID(),'content-type':'image/png'},body:Buffer.from(bytes,'base64')});
      if(!response.ok)throw Error('Synthetic share failed');
    },png.toString('base64'));
    const expanded=await until(async()=>{const s=await inspect();return s.overlay&&s.top&&s;},'Floating screenshot tray did not appear');
    assert.deepEqual(expanded.page,before.page);assert.ok(expanded.overlay.width<expanded.page.width/2);
    assert.ok(expanded.overlay.x+expanded.overlay.width<=expanded.page.x+expanded.page.width);
    assert.ok(expanded.overlay.y>expanded.page.y);
    const clicked=await app.evaluate(async()=>{
      const {contents}=imageFixture;
      const point=await contents.executeJavaScript('(()=>{const r=document.querySelector("button").getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()');
      for(const type of ['mouseDown','mouseUp'])contents.sendInputEvent({type,button:'left',clickCount:1,...point});
      return point;
    });
    assert.ok(expanded.page.x+clicked.x<expanded.overlay.x);
    await until(()=>app.evaluate(()=>imageFixture.contents.executeJavaScript('document.querySelector("button").textContent==="Clicked"')),'The page control outside the tray was unresponsive');
    const overlayClick=label=>app.evaluate(async(_electron,label)=>{
      const overlay=imageFixture.b.window.contentView.children.find(v=>v.webContents?.getURL().endsWith('/screenshot-share/tray.html'));
      const point=await overlay.webContents.executeJavaScript('(()=>{const b=[...document.querySelectorAll("button")].find(b=>!b.hidden&&(b.getAttribute("aria-label")||b.textContent)==='+JSON.stringify(label)+');const r=b.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()');
      for(const type of ['mouseDown','mouseUp'])overlay.webContents.sendInputEvent({type,button:'left',clickCount:1,...point});
    },label);
    await overlayClick('Hide screenshot tray');
    const collapsed=await until(async()=>{const s=await inspect();return s.overlay&&s.overlay.width<expanded.overlay.width&&s;},'Tray did not collapse to its pill');
    assert.deepEqual(collapsed.page,before.page);
    await overlayClick('Screenshots 1');
    await until(async()=>(await inspect()).overlay?.width===expanded.overlay.width,'Tray did not reopen');
    await overlayClick('Preview screenshot 1');
    const viewer=shell.locator('#attachment-image-preview');
    await viewer.locator('img').waitFor();await until(async()=>!(await inspect()).overlay,'A floating tray remained above its modal preview');
    await viewer.getByRole('button',{name:'Close attachment'}).click();
    await until(async()=>(await inspect()).overlay?.width===expanded.overlay.width,'Floating tray did not return to the browser');
    await overlayClick('Remove screenshot 1');
    await until(async()=>!(await inspect()).overlay,'Empty overlay remained visible');
    assert.deepEqual((await inspect()).page,before.page);
  }
  console.log(JSON.stringify({passed:true,actualImageContextMenu:true,linkedImage:true,verifiedDownload:true,profileAndProject:true,floatingTray:process.platform==='darwin'}));
}finally{
  await app?.close().catch(()=>{});await new Promise(resolve=>server.close(resolve));await fixture.cleanup();
}
