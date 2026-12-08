// Disposable owner and Chromium profile; no live app data or network service.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {_electron} from 'playwright';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
const {WorkspaceSession}=createRequire(import.meta.url)('../desktop/windows/workspace-session.cjs');
const fixture=await sidebarFixture(),store=new WorkspaceSession(fixture.locations.home,{projects:true});
const saved=store.get(),history={entries:[{id:'team-entry',url:fixture.origin+'/team',title:'Team saved'}],index:0,currentEntryId:'team-entry',revision:0};
store.save({...saved,team:{active:'team-view',tabs:[{id:'team-view',type:'browser',browserId:'stale-runtime',contentTabId:'team-logical',url:history.entries[0].url,history,navigationPending:true,title:'Team saved'}]}});
let app;
try{
 const executablePath=process.env.PROTEUS_TEST_EXECUTABLE;
 app=await _electron.launch({...(executablePath?{executablePath}:{}),args:[...(executablePath?[]:['.']),'--use-mock-keychain','--user-data-dir='+fixture.locations.userData],env:{...process.env,PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}});
 const page=await app.firstWindow();await page.locator('#topbar-home').waitFor();
 await page.waitForFunction(async()=>{const session=await window.desktop.workspaceSession({action:'get'});return session?.team?.tabs?.some(tab=>tab.id==='team-view'&&tab.browserId!=='stale-runtime');},null,{timeout:30000});
 const result=await page.evaluate(async()=>({session:await window.desktop.workspaceSession({action:'get'}),native:await window.desktop.browser({action:'list'})}));
 const tab=result.session.team.tabs.find(item=>item.id==='team-view'),native=result.native.find(item=>item.id===tab.browserId);
 assert.ok(native);assert.equal(native.group,'team');assert.equal(native.url,history.entries[0].url);assert.equal(native.history.entries[0].id,'team-entry');assert.equal(result.session.team.active,'team-view');
 console.log('PASS Team Tools stale runtime restoration and saved history');
}finally{if(app)await app.close();await fixture.cleanup();}
