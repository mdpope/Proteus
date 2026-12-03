// Disposable Electron owner, including an older mirrored tab descriptor.
import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright';
import { sidebarFixture } from './preview-sidebar-fixture.mjs';

const fixture=await sidebarFixture();
let app;
try{
  app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+fixture.locations.userData],
    env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_AUTH:'none',PROTEUS_PREVIEW_HOME:fixture.locations.root,
      PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}});
  await (await app.firstWindow()).locator('#topbar-home').waitFor();
  const secondReady=app.waitForEvent('window');
  await app.evaluate(({app})=>{const {getBrowser}=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');return getBrowser().options.newWindow().then(()=>true);});
  const second=await secondReady;
  await second.locator('#topbar-home').waitFor();
  const result=await app.evaluate(async({app},{projectId,workspaceId,origin})=>{
    const {getBrowser,getService,getWindows}=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');
    const browser=getBrowser(), service=getService(), windows=getWindows(), second=[...windows.contexts.values()].at(-1);
    const scope={scope:'project',id:projectId}, parentId='project:local:'+projectId;
    const get=()=>service.contentTabs.get(scope.scope,scope.id);
    const mutate=operations=>service.contentTabs.mutate({...scope,expectedRevision:get().revision,operations});
    const vanished=tab=>new Promise(resolve=>{
      const wc=tab.view.webContents;
      wc.once('destroyed',resolve);wc.close();
    });
    return windows.run(second.id,async()=>{
      const neighbor=await browser.create(origin+'/neighbor',null,null,{parentId});
      const neighborPage=browser.get(neighbor.id).view.webContents;
      await neighborPage.executeJavaScript("const draft=document.createElement('textarea');draft.value='unfinished form';document.body.append(draft)");
      const portable={id:'ios-project-browser',type:'browser',url:origin+'/mirrored',title:'Mirrored from iPhone'};
      mutate([{action:'open',tab:portable}]);
      const ghost=await browser.create(portable.url,null,null,{parentId,contentTabId:portable.id});
      const tab=browser.get(ghost.id);
      const saved=second.session.get();
      second.session.save({...saved,schemaVersion:1,active:'overview',page:'home',tabs:[
        ...(saved?.tabs||[]).filter(item=>item.id!==parentId&&item.id!==ghost.id),
        {id:parentId,type:'workspace',label:'General fixture',workspaceId,projectId},
        // Legacy saved shells sometimes have the runtime ID but omit contentTabId.
        {id:ghost.id,type:'browser',label:'New Tab',parentId,url:'',unloaded:true}
      ]});
      await vanished(tab);
      const recovered=browser.state(tab,true);
      const exact=await service.tabManagement.handle({action:'list',type:'browser',tabId:ghost.id});
      const revision=mutate([{action:'close',id:portable.id}]).revision;
      await browser.close(ghost.id);await browser.close(ghost.id);
      const repeated=get().revision;
      const older=mutate([{action:'open',tab:portable}]);

      const rejected=await browser.create('',null,null,{parentId,contentTabId:'rejected-blank'});
      await vanished(browser.get(rejected.id));
      const close=browser.options.closeLogicalTab;
      browser.options.closeLogicalTab=async item=>{
        if(item.id===rejected.id)throw Error('Synthetic owner rejected Close');
        return close(item);
      };
      let rejection;
      try{await browser.close(rejected.id);}catch(error){rejection=error.message;}
      finally{browser.options.closeLogicalTab=close;}
      const rejectionPreserved=browser.tabs.has(rejected.id);
      await browser.close(rejected.id);
      const unloaded=await browser.create('',null,null,{parentId,unloaded:true,contentTabId:'normally-unloaded'});
      await browser.close(unloaded.id);
      return {secondWindow:second.id,ghostId:ghost.id,identity:exact.tabs[0],matches:exact.tabs.length,
        identities:exact.tabs.map(({id,scope,scopeId,windowId,location})=>({id,scope,scopeId,windowId,location})),
        url:recovered.url,history:recovered.history?.entries.map(entry=>entry.url),loaded:recovered.loaded,
        revision,repeated,olderStillClosed:!older.tabs.some(row=>row.id===portable.id)&&!!older.closed[portable.id],
        ghostGone:!browser.tabs.has(ghost.id),unloadedGone:!browser.tabs.has(unloaded.id),rejection,rejectionPreserved,
        draft:await neighborPage.executeJavaScript("document.querySelector('textarea').value")};
    });
  },{projectId:fixture.project.id,workspaceId:fixture.studio.id,origin:fixture.origin});
  assert.equal(result.matches,1,JSON.stringify(result.identities));
  assert.equal(result.identity.id,'ios-project-browser');
  assert.equal(result.identity.runtimeId,result.ghostId);
  assert.equal(result.identity.windowId,result.secondWindow);
  assert.equal(result.identity.scopeId,fixture.project.id);
  assert.equal(result.loaded,false);
  assert.equal(result.url,fixture.origin+'/mirrored');
  assert.deepEqual(result.history,[result.url]);
  assert.equal(result.revision,result.repeated);
  assert.equal(result.olderStillClosed,true);
  assert.equal(result.ghostGone,true);
  assert.equal(result.unloadedGone,true);
  assert.equal(result.rejection,'Synthetic owner rejected Close');
  assert.equal(result.rejectionPreserved,true);
  assert.equal(result.draft,'unfinished form');
  console.log('PASS second-window closed-page cleanup, mixed-version identity, idempotent owner tombstone, rejection, unloaded Close and untouched neighbor draft');
}finally{
  try{await app?.close();}finally{await fixture.cleanup();}
}
