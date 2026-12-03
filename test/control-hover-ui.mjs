import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
import {checkControlHover} from './control-hover-assertions.mjs';

const fixture=await sidebarFixture();
let app;
try{
 app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+fixture.locations.userData],env:{...process.env,
  PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,PROTEUS_HOME:fixture.locations.home,CODEX_HOME:fixture.auth,PORT:'0'}});
 const page=await app.firstWindow();page.setDefaultTimeout(12000);
 const root=['#app-notifications','#all-tabs-overview','#tab-add-menu > summary'];
 for(const theme of ['daylight','emerald-canopy','custom']){
  await page.evaluate(async theme=>{
   const {applyPalette,presetPalette}=await import('/shared/ui/palette.js');
   const palette=presetPalette(theme==='custom'?'emerald-canopy':theme);
   if(theme==='custom')palette.colors.hover='#694581';
   applyPalette(palette);
  },theme);
  await checkControlHover(page,root);
 }
 await page.keyboard.press('Tab');
 await page.locator('#all-tabs-overview').focus();
 assert.deepEqual(await page.locator('#all-tabs-overview').evaluate(node=>[node.matches(':focus-visible'),getComputedStyle(node).outlineWidth]),[true,'2px']);

 await page.locator('[data-preview-workspace="'+fixture.studio.id+'"]').click();
 await page.locator('[data-preview-project="'+fixture.project.id+'"]').first().click();
 const project=['#chat-subtabs .universal-tab-overview','#chat-subtabs .chat-tab-add > summary','#chat-subtabs [data-project-follow]'];
 await page.locator(project[0]).waitFor();
 await checkControlHover(page,project);
 const tabTitle='#chat-subtabs .chat-subtab:has([data-chat-child-close]) [data-chat-subtab]:visible';
 const tabClose='#chat-subtabs .chat-subtab:has([data-chat-child-close]) [data-chat-child-close]:visible';
 await checkControlHover(page,[tabTitle,tabClose]);
 console.log('PASS desktop root and project controls, with independent child-tab title and close targets');
 const browser=await page.evaluate(async url=>(await window.desktop.browser({action:'list'})).find(tab=>tab.url===url),fixture.origin+'/favicon-tab');
 assert.ok(browser,'synthetic project browser tab is available');
 await page.locator('#chat-subtabs [data-chat-subtab="'+browser.id+'"]').click();
 await checkControlHover(page,['#browser-reload','#browser-back']);
 await page.locator('[data-page="team"]').first().click();
 await checkControlHover(page,['#team-subtabs .universal-tab-overview','#team-subtabs .team-tab-add > summary']);
 console.log('PASS desktop hover in application, project, browser and feature controls, with custom palette, disabled controls and independent title/close targets');
}finally{await app?.close();await fixture.cleanup();}
