import {_electron as electron} from 'playwright';import assert from 'node:assert/strict';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
const fixture=await sidebarFixture();let app,page;const errors=[];
try{
 app=await electron.launch({...(process.env.PROTEUS_TEST_EXECUTABLE?{executablePath:process.env.PROTEUS_TEST_EXECUTABLE}:{}),args:[...(process.env.PROTEUS_TEST_EXECUTABLE?[]:['.']),'--use-mock-keychain'],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,CODEX_HOME:fixture.auth,PORT:'0'}});page=await app.firstWindow();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));
 await page.locator('[data-preview-workspace-expand="'+fixture.studio.id+'"]').click();await page.locator('[data-preview-project="'+fixture.project.id+'"]').first().click();await page.locator('[data-preview-project-page="tabs"]').click();
 const session=()=>page.evaluate(()=>window.desktop.workspaceSession({action:'get'})),before=await session(),sources=before.tabs.filter(tab=>tab.parentId===fixture.parentId&&['browser','markdown','run'].includes(tab.type));
 const dismiss=async(menu,action)=>{try{await action();}catch(error){if(!menu.isClosed())throw error;}};
 const nativeMenu=async action=>{
   const prior=new Set(app.windows());
   await action();
   for(let attempt=0;attempt<150;attempt++){
     const menu=app.windows().find(win=>!prior.has(win)&&!win.isClosed()&&win.url().endsWith('/browser-page-menu.html'));
     if(menu)return menu;
     await new Promise(resolve=>setTimeout(resolve,50));
   }
   throw Error('The native destination menu did not open.');
 };
 const types=new Set();
 for(const source of sources){if(types.has(source.type))continue;types.add(source.type);
  const open=()=>page.locator('[data-managed-tab="'+source.id+'"] [data-action="move"]').click();
  if(source.type==='browser'){
    const menu=await nativeMenu(open);await menu.getByRole('menuitem',{name:fixture.personal.name+' ›'}).waitFor();
    await dismiss(menu,()=>menu.keyboard.press('Escape'));continue;
  }
  await open();const menu=page.locator('[data-move-destination]');await menu.waitFor();
  assert.equal(await menu.count(),1);assert.equal(await menu.inputValue(),source.type==='run'?fixture.project.id:fixture.parentId);assert.equal(await page.locator('#dialog-submit').isDisabled(),true);
  const labels=await menu.locator('optgroup').evaluateAll(nodes=>nodes.map(node=>node.label));assert.ok(labels.includes(fixture.studio.name));assert.ok(labels.includes(fixture.personal.name));await page.locator('#close-dialog').click();
 }
 assert.deepEqual([...types].sort(),['browser','markdown','run']);
 await page.locator('[data-bulk-select]').click();for(const source of sources.filter(tab=>tab.type!=='run').slice(0,2))await page.locator('[data-select-tab="'+source.id+'"]').check();await page.locator('[data-bulk-action="move"]').click();assert.equal(await page.locator('[data-move-destination]').inputValue(),fixture.parentId);await page.locator('#close-dialog').click();
 assert.deepEqual((await session()).tabs.map(tab=>({id:tab.id,parentId:tab.parentId})),before.tabs.map(tab=>({id:tab.id,parentId:tab.parentId})));assert.deepEqual(errors,[]);
 const destination=fixture.projects.find(project=>project.workspaceId===fixture.personal.id),root='workspace:local:'+destination.workspaceId,project='project:local:'+destination.id;
 const rootButton=page.locator('#tabs [data-tab="'+root+'"]');
 await page.locator('[data-preview-workspace-expand="'+fixture.personal.id+'"]').click();
 await page.locator('[data-preview-project="'+destination.id+'"]').first().click();
 const browser=sources.find(item=>item.type==='browser'&&!item.hidden),doc=sources.find(item=>item.type==='markdown'),chat=sources.find(item=>item.type==='run');
 await page.locator('[data-preview-project="'+fixture.project.id+'"]').first().click();
 await page.locator('[data-chat-subtab="'+browser.id+'"]').click();
 const identity=()=>app.evaluate(({app},id)=>{
   const b=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser(),tab=b.get(id);
   return {id:tab.id,contents:tab.view?.webContents.id,profile:tab.profileId,history:tab.view?.webContents.navigationHistory.getAllEntries().map(e=>e.url)};
 },browser.id);
 const original=await identity();assert.ok(original.contents);
 await page.locator('[data-chat-subtab="'+fixture.parentId+'"]').click();
 await page.locator('[data-preview-project-page="tabs"]').click();
 await page.locator('#tabs [data-close="'+root+'"]').click();await rootButton.waitFor({state:'detached'});
 const active=(await session()).active;
 const sourceRow=id=>page.locator('[data-managed-tab="'+id+'"] [data-action="move"]');
 const cancelled=await nativeMenu(()=>sourceRow(browser.id).click());await cancelled.getByRole('menuitem').first().waitFor();await dismiss(cancelled,()=>cancelled.keyboard.press('Escape'));
 assert.equal(await rootButton.count(),0,'Cancelling a move keeps the destination closed');
 const stale=await app.evaluate(async({app},{id,project})=>{
   const s=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService(),row=s.contentTabs.list().find(t=>t.id===id);
   try{await s.tabManagement.handle({action:'move',scope:row.scope,id:row.scopeId,tabId:id,expectedRevision:-1,destination:{scope:'project',id:project,expectedRevision:0}});}catch(error){return error.message;}
 },{id:browser.contentTabId||browser.id,project:destination.id});
 assert.match(stale,/changed|revision/i);assert.equal(await rootButton.count(),0);
 async function move(row,target){
   if(row.type==='browser'){
     const groups=await nativeMenu(()=>sourceRow(row.id).click());
     const projects=await nativeMenu(()=>dismiss(groups,()=>groups.getByRole('menuitem',{name:fixture.personal.name+' ›'}).click()));
     await dismiss(projects,()=>projects.getByRole('menuitem',{name:destination.name,exact:true}).click());
   }else{
     await sourceRow(row.id).click();
     await page.locator('[data-move-destination]').selectOption(target);
     await page.locator('#dialog-submit').click();
   }
   await rootButton.waitFor();
   await page.waitForFunction(async({id,project})=>(await window.desktop.workspaceSession({action:'get'})).tabs.some(tab=>tab.id===id&&tab.parentId===project),{id:row.id,project});
   assert.equal(await rootButton.count(),1);
   assert.equal((await session()).active,active,'Moving an unselected tab preserves the source selection');
 }
 await move(browser,project);assert.deepEqual(await identity(),original);
 await move(doc,project);
 await page.locator('#tabs [data-close="'+root+'"]').click();await rootButton.waitFor({state:'detached'});
 await move(chat,destination.id);
 const saved=await session();assert.equal(saved.tabs.filter(t=>t.id===root).length,1);
 // The tab-strip command starts with the browser selected. Its replacement
 // belongs to the source project even after the owner reparents the live view.
 await page.locator('[data-preview-project="'+destination.id+'"]').first().click();
 const movedBrowser=page.locator('[data-chat-subtab="'+browser.id+'"]');await movedBrowser.click();
 const live=await identity();
 const siblings=await page.locator('.chat-subtab-list [data-chat-subtab]').evaluateAll(nodes=>nodes.map(node=>node.dataset.chatSubtab));
 const index=siblings.indexOf(browser.id),next=siblings[index+1]||siblings[index-1]||project;
 const tabMenu=await nativeMenu(()=>movedBrowser.click({button:'right'}));
 const groups=await nativeMenu(()=>dismiss(tabMenu,()=>tabMenu.getByRole('menuitem',{name:'Move to…',exact:true}).click()));
 const list=await nativeMenu(()=>dismiss(groups,()=>groups.getByRole('menuitem',{name:fixture.studio.name+' ›'}).click()));
 await dismiss(list,()=>list.getByRole('menuitem',{name:fixture.project.name,exact:true}).click());
 await page.waitForFunction(async({id,parent,next})=>{
   const saved=await window.desktop.workspaceSession({action:'get'});
   return saved.active===next&&saved.tabs.find(tab=>tab.id===id)?.parentId===parent;
 },{id:browser.id,parent:fixture.parentId,next});
 assert.deepEqual(await identity(),live);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,sharedMenuBrowserChatDocument:true,currentProjectInitiallySelected:true,bulkUsesSameMenu:true,cancelPreservesPlacement:true,closedWorkspaceRevealed:true,openWorkspaceReused:true,staleMovePreservedVisibility:true,liveBrowserAndHistoryPreserved:true,activeMoveKeepsSourceNeighbor:true}));
}catch(error){await page?.screenshot({path:process.cwd()+'/.runtime-tests/shared-move-menu-failure.png'}).catch(()=>{});throw error;}finally{await app?.close();await fixture.cleanup();}
