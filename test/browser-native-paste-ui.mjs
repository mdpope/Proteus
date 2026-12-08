// Exercise application-menu routing without reading or writing the system clipboard.
import assert from 'node:assert/strict';
import {_electron} from 'playwright';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';

if (process.platform !== 'darwin') process.exit(0);
const fixture = await sidebarFixture();
let desktop;
try {
  desktop = await _electron.launch({
    args: ['.', '--use-mock-keychain', '--user-data-dir=' + fixture.locations.userData],
    env: {...process.env, PROTEUS_DESKTOP_PREVIEW: '1', PROTEUS_PREVIEW_HOME: fixture.locations.root,
      PROTEUS_HOME: fixture.locations.home, CODEX_HOME: fixture.auth, PORT: '0'},
  });
  const shell = await desktop.firstWindow();
  await shell.locator('#topbar-home').waitFor();
  const tab = await shell.evaluate(url => window.desktop.browser({action: 'create', url}), fixture.origin + '/paste');
  await shell.locator('[data-tab-container="' + tab.id + '"]').click();

  const results = await desktop.evaluate(async ({app, BrowserWindow, Menu, webContents}, id) => {
    const browser = process.mainModule.require(app.getAppPath() + '/desktop/main.cjs').getBrowser();
    const page = browser.get(id).view.webContents;
    const window = BrowserWindow.getAllWindows()[0];
    app.focus({steal: true});
    window.focus();
    const settle = () => new Promise(resolve => setTimeout(resolve, 300));
    await settle();

    const recordPaste = `(() => {
      const input = document.createElement('input');
      input.id = 'paste-probe'; document.body.prepend(input);
      window.pasteEvents = 0;
      input.addEventListener('paste', event => { event.preventDefault(); window.pasteEvents++; });
      input.focus();
    })()`;
    await window.webContents.executeJavaScript('document.activeElement?.blur()');
    page.focus();
    await page.executeJavaScript(recordPaste);
    await settle();
    const menu = Menu.getApplicationMenu().getMenuItemById('focused-paste');
    const nativeFocus = BrowserWindow.getFocusedWindow() === window &&
      [window.webContents, page].includes(webContents.getFocusedWebContents());
    menu.click();
    await settle();
    const pagePastes = await page.executeJavaScript('window.pasteEvents');

    window.webContents.focus();
    await window.webContents.executeJavaScript(recordPaste);
    await settle();
    await menu.click();
    await settle();
    return {
      nativeFocus, pagePastes, finalPagePastes: await page.executeJavaScript('window.pasteEvents'),
      shellPastes: await window.webContents.executeJavaScript('window.pasteEvents'),
      fieldsEmpty: await page.executeJavaScript("document.getElementById('paste-probe').value === ''") &&
        await window.webContents.executeJavaScript("document.getElementById('paste-probe').value === ''"),
    };
  }, tab.id);
  assert.deepEqual(results, {nativeFocus: true, pagePastes: 1, finalPagePastes: 1, shellPastes: 1, fieldsEmpty: true});
  console.log('Verified macOS Edit → Paste reaches the active website or the focused shell editor.');
} finally {
  if (desktop) await desktop.close();
  await fixture.cleanup();
}
