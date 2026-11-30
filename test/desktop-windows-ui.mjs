// Disposable synthetic profiles only; never connects a model or a live app home.
import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
const ozonePlatform=process.platform==='linux'?process.env.PROTEUS_TEST_OZONE_PLATFORM:undefined;
if(ozonePlatform&&!['x11','wayland'].includes(ozonePlatform))throw Error('Choose x11 or wayland for PROTEUS_TEST_OZONE_PLATFORM.');
const fixture=await sidebarFixture();let app,nativeWayland=false;
const errors=[];
const until=async(fn,label)=>{for(let n=0;n<150;n++){if(await fn())return;await new Promise(resolve=>setTimeout(resolve,100));}throw Error('Timed out: '+label);};
const main=(fn,value)=>app.evaluate(async({app},{code,value})=>new Function('main','value','return ('+code+')(main,value)')(process.mainModule.require(app.getAppPath()+'/desktop/main.cjs'),value),{code:fn.toString(),value});
// xdg-toplevel assigns global placement to the compositor. Its logical size is observable.
const comparableBounds=bounds=>nativeWayland?{width:bounds.width,height:bounds.height}:bounds;
// Wait for compositor acknowledgement instead of recording cached setter bounds.
const stableBounds=async label=>{
 let prior='',repeats=0;
 await until(async()=>{
  const rows=await main(main=>[...main.getWindows().contexts.values()].map(ctx=>({id:ctx.id,bounds:ctx.window.getNormalBounds()})));
  const signature=JSON.stringify(rows);repeats=signature===prior?repeats+1:0;prior=signature;return repeats>=5;
 },label);
};
const ready=async page=>{page.on('pageerror',error=>errors.push(error.message));await page.locator('#topbar-home').waitFor();return page;};
const launch=async()=>{
 const executablePath=process.env.PROTEUS_TEST_EXECUTABLE;
 const args=executablePath?[]:['.'];
 if(ozonePlatform)args.push('--ozone-platform='+ozonePlatform);
 args.push('--use-mock-keychain','--user-data-dir='+fixture.locations.userData);
 app=await electron.launch({
  executablePath,args,
  env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}
 });
 await ready(await app.firstWindow());
 const backend=await app.evaluate(({app})=>app.commandLine.getSwitchValue('ozone-platform'));
 if(ozonePlatform)assert.equal(backend,ozonePlatform);
 nativeWayland=process.platform==='linux'&&backend==='wayland';
};
const pages=()=>app.windows().filter(page=>{try{return new URL(page.url()).pathname==='/'&&page.url().startsWith('http');}catch{return false;}});
const command=(page,value)=>page.evaluate(value=>window.desktop.browser(value),value);
try{
 await launch();const first=app.windows()[0];
 const created=app.waitForEvent('window');await main(main=>main.createWindow());const second=await ready(await created);
 const ids=await Promise.all([first,second].map(page=>page.evaluate(()=>window.desktop.windowId)));
 assert.equal(ids[0],'main');assert.notEqual(ids[0],ids[1]);
 const a=await command(first,{action:'create',url:fixture.origin+'/window-a'}),b=await command(second,{action:'create',url:fixture.origin+'/window-b'});
 assert.deepEqual((await command(first,{action:'list'})).map(tab=>tab.id).filter(id=>id===b.id),[]);
 assert.equal((await command(second,{action:'list'})).some(tab=>tab.id===a.id),false);
 await assert.rejects(command(second,{action:'close',id:a.id}),/window/);
 await main((main,ids)=>{const registry=main.getWindows();registry.contexts.get(ids[0]).window.setBounds({x:110,y:140,width:1050,height:720});registry.contexts.get(ids[1]).window.setBounds({x:220,y:180,width:1000,height:740});},ids);
 // Exercise the same renderer pin toggle a person uses before an update.
 await second.locator('#sidebar-toggle').click();
 const collapsed=page=>page.evaluate(()=>document.body.classList.contains('sidebar-minimized'));
 assert.equal(await collapsed(first),false);assert.equal(await collapsed(second),true);
 await until(async()=>await second.evaluate(async()=>(await window.desktop.workspaceSession({action:'get'}))?.sidebarMinimized===true),'per-window sidebar persisted');
 // Distinct main scopes and reading positions cannot overwrite a sibling.
 for(const [index,page]of [first,second].entries())await page.evaluate(async index=>{await window.desktop.viewPositions({action:'set',key:'document:shared',position:[['root',{top:100+index,left:0}]]});const saved=await window.desktop.workspaceSession({action:'get'});await window.desktop.workspaceSession({action:'save',session:{...saved,page:index?'context':'engine'}});},index);
 await stableBounds('settled pre-Quit compositor bounds');
 const before=await main(main=>[...main.getWindows().contexts.values()].map(ctx=>({id:ctx.id,bounds:ctx.window.getNormalBounds()})));
 await app.close();app=null;await launch();
 await until(()=>pages().length===2,'both windows restored');
 for(const page of pages())await ready(page);
 await stableBounds('settled restored compositor bounds');
 for(const page of pages()){
  const id=await page.evaluate(()=>window.desktop.windowId);
  await until(async()=>await collapsed(page)===(id===ids[1]),'restored sidebar for '+id);
 }
 const restored=await main(main=>[...main.getWindows().contexts.values()].map(ctx=>({id:ctx.id,bounds:ctx.window.getNormalBounds()})));
 assert.deepEqual(restored.map(row=>[row.id,comparableBounds(row.bounds)]),before.map(row=>[row.id,comparableBounds(row.bounds)]));
 for(const page of pages()){const id=await page.evaluate(()=>window.desktop.windowId),index=ids.indexOf(id);const rows=await page.evaluate(()=>window.desktop.viewPositions({action:'get'}));assert.equal(rows.find(([key])=>key==='document:shared')[1][0][1].top,100+index);}
 const resized={x:200,y:150,width:980,height:700};
 await main((main,{id,bounds})=>main.getWindows().contexts.get(id).window.setBounds(bounds),{id:ids[1],bounds:resized});
 await stableBounds('normal bounds after deliberate resize');
 const state=()=>main((main,id)=>{
  const target=main.getWindows().contexts.get(id)?.window;
  return target&&{bounds:target.getNormalBounds(),maximized:target.isMaximized(),minimized:target.isMinimized()};
 },ids[1]);
 assert.deepEqual(comparableBounds((await state()).bounds),comparableBounds(resized));
 await main((main,id)=>main.getWindows().contexts.get(id).window.maximize(),ids[1]);
 await until(async()=>(await state()).maximized,'second window maximized');
 await main((main,id)=>main.getWindows().contexts.get(id).window.minimize(),ids[1]);
 await until(async()=>(await state()).minimized,'second window minimized');
 const windowsWithIds=await Promise.all(pages().map(async page=>({page,id:await page.evaluate(()=>window.desktop.windowId)})));
 const named=await windowsWithIds.find(row=>row.id===ids[0]).page.evaluate(async id=>{
  const list=await window.desktop.windowLayouts({action:'list'});
  const saved=await window.desktop.windowLayouts({action:'save',id,expectedRevision:list.revision,name:'Window geometry fixture'});
  return saved.layouts.find(row=>row.windowId===id&&row.kind==='named');
 },ids[1]);
 assert.equal(named.maximized,true);
 assert.deepEqual(comparableBounds(named.bounds),comparableBounds(resized));
 await app.close();app=null;
 const retained=JSON.parse(fs.readFileSync(path.join(fixture.locations.home,'desktop-windows.json'),'utf8')).windows.find(row=>row.id===ids[1]);
 assert.equal(retained.maximized,true);
 assert.deepEqual(comparableBounds(retained.bounds),comparableBounds(resized));
 await launch();await until(()=>pages().length===2,'both windows restored after minimized Quit');
 await until(async()=>(await state())?.maximized,'maximized state restored');
 assert.deepEqual(comparableBounds((await state()).bounds),comparableBounds(resized));
 await main((main,id)=>main.getWindows().contexts.get(id).window.close(),ids[1]);
 await until(()=>main(main=>main.getWindows().contexts.size===1),'one window explicitly closed');
 assert.equal((await command(pages()[0],{action:'list'})).some(tab=>tab.url===fixture.origin+'/window-a'),true);
 await app.close();app=null;await launch();
 assert.equal(pages().length,1);assert.equal(await pages()[0].evaluate(()=>window.desktop.windowId),'main');
 assert.deepEqual(errors,[]);
 const saved=JSON.parse(fs.readFileSync(path.join(fixture.locations.home,'desktop-windows.json'),'utf8'));assert.deepEqual(saved.windows.map(row=>row.id),['main']);
 console.log('PASS two-window IPC, independent sidebar pins and reading positions, visible and minimized Quit geometry, named snapshot and explicit Close');
}catch(error){console.error(error);throw error;}finally{await app?.close();await fixture.cleanup();}
