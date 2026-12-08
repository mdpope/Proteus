// Disposable two-window project checkpoint using the real owner and renderer.
import assert from 'node:assert/strict';
import {_electron} from 'playwright';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
const fixture=await sidebarFixture();let app;
try{
 const executablePath=process.env.PROTEUS_TEST_EXECUTABLE;
 app=await _electron.launch({...(executablePath?{executablePath}:{}),args:[...(executablePath?[]:['.']),'--use-mock-keychain','--user-data-dir='+fixture.locations.userData],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}});
 const first=await app.firstWindow();await first.locator('#topbar-home').waitFor();
 const created=app.waitForEvent('window');await app.evaluate(({app})=>process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').createWindow());const second=await created;await second.locator('#topbar-home').waitFor();
 for(const page of [first,second]){
  await page.locator('[data-preview-workspace-expand="'+fixture.studio.id+'"]').first().click();
  await page.locator('[data-preview-project="'+fixture.project.id+'"]').first().click();
  await page.waitForFunction(async id=>{const session=await window.desktop.workspaceSession({action:'get'});return session?.tabs?.some(tab=>tab.projectId===id);},fixture.project.id,{timeout:30000});
 }
 const review=await app.evaluate(({app})=>process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().reviewUpdateWindows());
 assert.equal(review.length,2);for(const row of review){assert.deepEqual(row.unavailable,[]);assert.deepEqual(row.conflicts,[]);}
 const ids=await Promise.all([first,second].map(page=>page.evaluate(()=>window.desktop.windowId)));assert.equal(new Set(ids).size,2);
 const verified=await app.evaluate(async({app},id)=>{
  const main=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs');
  const context=main.getWindows().contexts.get(id),service=main.getService();
  const before=await service.updateUIHealth();
  context.externalURLReady=false;
  const during=await service.updateUIHealth();
  context.externalURLReady=true;
  return {before,during,after:await service.updateUIHealth()};
 },ids[1]);
 assert.deepEqual(verified,{before:true,during:false,after:true});
 console.log('PASS two windows checkpoint the same project independently');
}finally{if(app)await app.close();await fixture.cleanup();}
