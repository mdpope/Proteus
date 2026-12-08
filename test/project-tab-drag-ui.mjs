import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
import {closeTestElectron} from './electron-cleanup.mjs';

const fixture=await sidebarFixture();
let app;
try{
  const executablePath=process.env.PROTEUS_TEST_EXECUTABLE;
  app=await electron.launch({executablePath,args:[...(executablePath?[]:['.']),'--use-mock-keychain'],
    env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,CODEX_HOME:fixture.auth,PORT:'0'}});
  const page=await app.firstWindow();
  const saved=()=>page.evaluate(()=>window.desktop.workspaceSession({action:'get'}));
  const standalone=await page.evaluate(url=>window.desktop.browser({action:'create',url}),fixture.origin+'/top-strip-drag');
  const mainTab=page.locator('[data-tab-container="'+standalone.id+'"]');
  await mainTab.click();
  await page.waitForFunction(async id=>(await window.desktop.browser({action:'list'})).some(row=>row.id===id&&row.loaded),standalone.id);
  await page.locator('[data-preview-workspace-expand="'+fixture.studio.id+'"]').click();
  await page.locator('[data-preview-project="'+fixture.project.id+'"]').first().click();
  const anchor=(await saved()).tabs.find(tab=>tab.parentId===fixture.parentId&&tab.type==='markdown');
  assert.ok(anchor);
  const anchorTab=page.locator('.chat-subtab-list .chat-subtab').filter({has:page.locator('[data-chat-subtab="'+anchor.id+'"]')});
  await anchorTab.waitFor();
  const runtime=()=>app.evaluate(({app},id)=>{
    const tab=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser().get(id);
    return {id:tab.id,profile:tab.profileId,webContents:tab.view?.webContents.id};
  },standalone.id);
  const before=await runtime();
  assert.ok(before.webContents);
  await mainTab.dragTo(anchorTab,{sourcePosition:{x:18,y:12},targetPosition:{x:5,y:12}});
  await mainTab.waitFor({state:'detached'});
  await page.locator('[data-chat-subtab="'+standalone.id+'"]').waitFor();
  assert.equal((await saved()).tabs.filter(tab=>tab.id===standalone.id&&tab.parentId===fixture.parentId).length,1);
  const order=await page.locator('.chat-subtab-list [data-chat-subtab]').evaluateAll(nodes=>nodes.map(node=>node.dataset.chatSubtab));
  assert.equal(order[order.indexOf(standalone.id)+1],anchor.id);
  assert.deepEqual(await runtime(),before);
  console.log('Project drop retained browser identity and inserted at the displayed anchor.');
}finally{if(app)await closeTestElectron(app);await fixture.cleanup();}
