// Real renderer input in a disposable app. Feed AppKit boundary messages separately
// so this test also runs on machines without a trackpad or the native Mac component.
import {_electron as electron} from 'playwright';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';

const fixture = await sidebarFixture();
let app, page;
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
function agent(args) {
  const message = {jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'proteus_navigation',arguments:args}};
  const raw = execFileSync(process.execPath,['src/proteus-mcp.cjs'],{
    input:JSON.stringify(message)+'\n',encoding:'utf8',env:{...process.env,PROTEUS_HOME:fixture.locations.home}
  });
  const {result} = JSON.parse(raw);
  assert.ok(!result.isError,result.content[0].text);
  return JSON.parse(result.content[0].text);
}
try {
  app = await electron.launch({args:['.','--use-mock-keychain'],env:{...process.env,
    PROTEUS_DESKTOP_PREVIEW:'1',PROTEUS_PREVIEW_HOME:fixture.locations.root,CODEX_HOME:fixture.auth,PORT:'0'}});
  page = await app.firstWindow(); page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror',e => errors.push(e.message));
  const openSettings = async () => {
    await page.locator('[data-page="engine"]').click();
    await page.locator('[data-engine-section="navigation"]').click();
    await page.locator('#tab-swipe-pause').waitFor();
  };
  const selectBrowser = info => app.evaluate(({app},info) => {
    process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser().actions.send({type:'select-tab',info});
  },info);
  const currentURL = url => page.waitForFunction(url => document.querySelector('#browser-url')?.value === url,url);
  const first = fixture.origin+'/first', second = fixture.origin+'/second';
  await page.locator('[data-page="engine"]').waitFor();
  const info = await page.evaluate(url => window.desktop.browser({action:'create',url}),first);
  await selectBrowser(info); await currentURL(first);
  await page.evaluate(({id,url}) => window.desktop.browser({action:'navigate',id,url}),{id:info.id,url:second});
  await currentURL(second);

  await openSettings();
  const input = page.getByLabel('Pause before lifting (ms)');
  assert.equal(await input.inputValue(),'100');
  for (const value of ['49','401','50.5']) {
    await input.fill(value); assert.equal(await input.evaluate(el => el.checkValidity()),false);
  }
  await input.fill('400'); await page.getByRole('button',{name:'Save pause'}).click();
  await page.waitForFunction(() => document.querySelector('#tab-swipe-pause')?.disabled === false &&
    document.querySelector('#engine-content button[type=submit]')?.disabled === true);
  assert.equal(agent({action:'get'}).tabSwipePauseMs,400);

  await selectBrowser(info); await currentURL(second);
  async function pageGesture(delta,quietMs,kind='contact') {
    await sleep(950);
    await app.evaluate(async({app},{id,delta,quietMs,kind}) => {
      const browser = process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser();
      const tab = browser.get(id), wc = tab.view.webContents;
      app.focus({steal:true}); browser.withTabWindow(tab,()=>browser.window.focus()); wc.focus();
      const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
      if (kind === 'contact') wc.send('proteus:tab-swipe-contact',{phase:'begin'});
      wc.sendInputEvent({type:'mouseWheel',x:100,y:90,deltaX:delta,deltaY:0,canScroll:true});
      await wait(quietMs);
      if (kind === 'contact') wc.send('proteus:tab-swipe-contact',{phase:'end',quietMs});
      if (kind === 'enter') {
        wc.sendInputEvent({type:'keyDown',keyCode:'Enter'}); wc.sendInputEvent({type:'keyUp',keyCode:'Enter'});
      }
      if (kind === 'nudge') wc.sendInputEvent({type:'mouseWheel',x:100,y:90,deltaX:Math.sign(delta)*6,deltaY:0,canScroll:true});
    },{id:info.id,delta,quietMs,kind});
  }
  await pageGesture(180,180); await sleep(200); await currentURL(second);
  const saved = agent({action:'get'});
  assert.equal(agent({action:'set',tabSwipePauseMs:50,expectedRevision:saved.revision}).tabSwipePauseMs,50);
  await pageGesture(180,180); await currentURL(first);
  await pageGesture(-180,180); await currentURL(second);
  await pageGesture(180,450,'wheel'); await currentURL(second);
  await pageGesture(180,180,'nudge'); await currentURL(first);
  await pageGesture(-180,180,'enter'); await currentURL(second);
  await pageGesture(180,180); await currentURL(first);
  await pageGesture(180,180,'nudge');
  await page.waitForFunction(async id => !(await window.desktop.workspaceSession({action:'get'})).tabs.some(tab => tab.id===id),info.id);
  await sleep(950);
  await page.locator('#main').hover({position:{x:30,y:60}});
  await page.mouse.wheel(180,0); await sleep(180); await page.mouse.wheel(6,0);
  await currentURL(first);

  // Browse a project chat, preserving a real unsent draft through close and reopen.
  const workspace = page.locator('[data-preview-workspace-expand="'+fixture.studio.id+'"]');
  if (await workspace.getAttribute('aria-expanded') !== 'true') await workspace.click();
  await page.locator('[data-preview-project="'+fixture.project.id+'"]').first().click();
  await page.locator('.chat-index-row').first().click();
  const draft = page.locator('#followup'); await draft.fill('Unsaved gesture test draft');
  await draft.hover(); await page.mouse.wheel(-180,0); await sleep(180);
  assert.equal(await draft.inputValue(),'Unsaved gesture test draft');
  const session = () => page.evaluate(() => window.desktop.workspaceSession({action:'get'}));
  const chatId = (await session()).active;
  const point = {position:{x:90,y:70}};
  await page.locator('#conversation').click(point);
  await page.mouse.wheel(-65,0); await sleep(250); assert.equal((await session()).active,chatId);
  await page.mouse.wheel(-180,0); await sleep(180); assert.equal((await session()).active,chatId);
  await page.keyboard.press('Enter');
  await page.waitForFunction(async id => !(await window.desktop.workspaceSession({action:'get'})).tabs.some(tab => tab.id===id),chatId);
  await sleep(950);
  await page.locator('#main').click({position:{x:30,y:60}});
  await page.mouse.wheel(180,0); await sleep(180); await page.keyboard.press('Enter');
  await draft.waitFor(); assert.equal(await draft.inputValue(),'Unsaved gesture test draft');
  await openSettings(); assert.equal(await input.inputValue(),'50');
  assert.deepEqual(errors,[]);
  console.log('Passed Engine Room and agent read/write, live 400/50 ms changes, both history directions, wheel-only confirmation, browser close/reopen, and project chat close/reopen with its draft.');
} finally {
  try { await app?.close(); } finally { await fixture.cleanup(); }
}
