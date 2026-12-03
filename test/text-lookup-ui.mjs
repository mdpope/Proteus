// Disposable real Electron owner and guest. Lookup and Search requests use fixtures.
import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright';
import { sidebarFixture } from './preview-sidebar-fixture.mjs';

const fixture=await sidebarFixture();
let app;
async function until(fn,label){
  for(let count=0;count<160;count++){
    if(await fn())return;
    await new Promise(resolve=>setTimeout(resolve,75));
  }
  throw Error('Timed out: '+label);
}

try{
  app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+fixture.locations.userData],
    env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_AUTH:'none',PROTEUS_PREVIEW_HOME:fixture.locations.root,
      PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}});
  const page=await app.firstWindow();
  await page.locator('#topbar-home').waitFor();
  await page.route('**/app.js',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:(await response.text())+'\nwindow.lookupFixture={state,openTab};'});
  });
  await page.reload();
  await page.waitForFunction(()=>!!window.lookupFixture);

  const dictionary=[];
  let finishPending;
  await app.context().route('https://api.dictionaryapi.dev/api/v2/entries/en/**',async route=>{
    dictionary.push(route.request().url());
    if(route.request().url().endsWith('/ice%20cream'))await new Promise(resolve=>{finishPending=resolve;});
    await route.fulfill({headers:{'access-control-allow-origin':'*'},json:[{meanings:[{partOfSpeech:'noun',definitions:[{definition:'A portable light.'}]}],
      sourceUrls:['https://en.wiktionary.org/wiki/lantern'],license:{name:'CC BY-SA 3.0'}}]});
  });
  const one=await page.evaluate(async url=>{
    const info=await window.desktop.browser({action:'create',url,incognito:true});
    window.lookupFixture.openTab({id:info.id,type:'browser',label:'Source',info});return info;
  },fixture.origin+'/lookup-source');
  const withBrowser=(action,args)=>app.evaluate(({app,Menu,BrowserWindow,webContents},{source,args})=>{
    const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');
    return new Function('browser','Menu','BrowserWindow','webContents','args','return ('+source+')(browser,Menu,BrowserWindow,webContents,args)')(main.getBrowser(),Menu,BrowserWindow,webContents,args);
  },{source:action.toString(),args});
  await until(()=>withBrowser((browser,_menu,_window,_contents,id)=>{const view=browser.get(id).view;return view?.getVisible()&&!view.webContents.isLoading();},one.id),'Incognito browser visible');
  await withBrowser(async(browser,Menu,_window,_contents,id)=>{
    const contents=browser.get(id).view.webContents;
    await contents.executeJavaScript("document.querySelector('h1').outerHTML='<p id=words style=\"font:20px monospace\">lantern and \u0022Café &amp; crème\u0022</p>'");
    globalThis.lookupNativeMenu=null;
    Menu.prototype.popup=function(){globalThis.lookupNativeMenu=this;};
    globalThis.lookupSearchURLs=[];
    contents.session.webRequest.onBeforeRequest({urls:['https://www.google.com/search*']},(details,callback)=>{
      globalThis.lookupSearchURLs.push(details.url);callback({cancel:true});
    });
  },one.id);

  const counts=()=>withBrowser((browser,_menu,BrowserWindow,webContents,id)=>({windows:BrowserWindow.getAllWindows().length,contents:webContents.getAllWebContents().length,visible:browser.get(id).view?.getVisible(),cpu:process.cpuUsage()}),one.id);
  const before=await counts();
  async function open(phrase){
    const requestsBefore=dictionary.length;
    await withBrowser(async(browser,_menu,_window,_contents,{id,phrase})=>{
      const view=browser.get(id).view, contents=view.webContents;
      const point=await contents.executeJavaScript(`(() => {
        const node=document.querySelector('#words').firstChild,range=document.createRange(),selected=window.getSelection();
        selected.removeAllRanges();range.setStart(node,${phrase?12:0});range.setEnd(node,${phrase?'node.length':7});
        if(${phrase})selected.addRange(range);
        const rect=range.getBoundingClientRect();return {x:Math.round(rect.left+8),y:Math.round((rect.top+rect.bottom)/2)};
      })()`);
      globalThis.lookupNativeMenu=null;
      contents.sendInputEvent({type:'mouseDown',button:'right',clickCount:1,...point});
      contents.sendInputEvent({type:'mouseUp',button:'right',clickCount:1,...point});
    },{id:one.id,phrase});
    await until(()=>withBrowser(()=>globalThis.lookupNativeMenu?.items.some(item=>item.label.startsWith('Lookup '))),'native Lookup menu');
    assert.equal(dictionary.length,requestsBefore,'opening the context menu alone makes no dictionary request');
    const label=await withBrowser(()=>{const item=globalThis.lookupNativeMenu.items.find(item=>item.label.startsWith('Lookup '));item.click();return item.label;});
    assert.match(label,phrase?/Café/:/^Lookup lantern$/);
    let popup;
    await until(()=>{popup=app.windows().find(window=>window.url().endsWith('/lookup.html'));return !!popup;},'Lookup window');
    await popup.getByRole('button',{name:'Search Google'}).waitFor();
    return popup;
  }
  for(let index=0;index<6;index++){
    assert.equal(dictionary.length,index);
    const popup=await open(false);
    await popup.getByText('A portable light.').waitFor();
    assert.equal((await counts()).visible,true);
    await popup.keyboard.press('Escape').catch(error=>{if(!popup.isClosed())throw error;});
    await until(()=>popup.isClosed(),'Escape dismissal');
  }
  const after=await counts();
  assert.equal(after.windows,before.windows);
  assert.equal(after.contents,before.contents);
  assert.equal(dictionary.length,6);
  const phrase=await open(true);
  await phrase.getByRole('button',{name:'Search Google'}).click();
  let opened;
  await until(async()=>{
    opened=await page.evaluate(id=>{const tabs=window.lookupFixture.state.tabs, at=tabs.findIndex(tab=>tab.id===id);return tabs[at+1]?.info?.id===window.lookupFixture.state.tab?tabs[at+1].info:null;},one.id);
    return !!opened;
  },'one adjacent selected results tab');
  assert.equal(opened.profileId,one.profileId);
  assert.equal(opened.incognito,true);
  const google=await withBrowser(()=>globalThis.lookupSearchURLs);
  assert.equal(google.length,1);
  assert.equal(new URL(google[0]).searchParams.get('q'),'"Café & crème"');

  await page.locator('#sidebar [data-page=home]').first().click();
  await page.evaluate(()=>{
    const draft=document.createElement('textarea');draft.id='lookup-fixture-draft';draft.value='ice cream unsent';
    Object.assign(draft.style,{position:'fixed',zIndex:9999,left:'220px',top:'160px',width:'250px',font:'20px monospace'});
    document.querySelector('#main').append(draft);draft.focus();draft.setSelectionRange(0,9);
  });
  await withBrowser(()=>{globalThis.lookupNativeMenu=null;});
  await page.locator('#lookup-fixture-draft').click({button:'right',position:{x:22,y:12}});
  await until(()=>withBrowser(()=>globalThis.lookupNativeMenu?.items.some(item=>item.label==='Lookup ice cream')),'native draft editor Lookup menu');
  const hasEdit=await withBrowser(()=>{const items=globalThis.lookupNativeMenu.items;items.find(item=>item.label==='Lookup ice cream').click();return items.some(item=>item.role==='copy');});
  assert.equal(hasEdit,true);
  const lookup=page.getByRole('dialog',{name:'Lookup'});
  await lookup.getByText('Looking up…').waitFor();
  await until(()=>!!finishPending,'pending dictionary request entered service');
  await page.keyboard.press('Escape');
  await lookup.waitFor({state:'detached'});
  finishPending();
  assert.deepEqual(await page.locator('#lookup-fixture-draft').evaluate(draft=>({value:draft.value,start:draft.selectionStart,end:draft.selectionEnd,focused:document.activeElement===draft})),
    {value:'ice cream unsent',start:0,end:9,focused:true});
  assert.equal(await lookup.count(),0);
  console.log(JSON.stringify({cycles:6,dictionaryRequests:dictionary.length,googleRequests:google.length,
    windows:[before.windows,after.windows],contents:[before.contents,after.contents],
    mainCPUms:(after.cpu.user+after.cpu.system-before.cpu.user-before.cpu.system)/1000}));
}finally{
  try{await app?.close();}finally{await fixture.cleanup();}
}
