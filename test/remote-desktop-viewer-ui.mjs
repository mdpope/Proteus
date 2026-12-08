import assert from 'node:assert/strict';
import {_electron as electron} from 'playwright';
import {closeTestElectron} from './electron-cleanup.mjs';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';

const fixture = await sidebarFixture();
let app, page;
try {
  app = await electron.launch({
    args: ['.'],
    env: {...process.env, PROTEUS_DESKTOP_PREVIEW: '1', PROTEUS_DESIGN_DEMO: '1',
      PROTEUS_PREVIEW_HOME: fixture.locations.root, PROTEUS_PREVIEW_AUTH: 'none', PORT: '0'},
  });
  page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  const addRemoteDesktop = async () => {
    await page.locator('#tab-add-menu summary').click();
    await page.locator('[data-new-tab-action]').filter({hasText: /^Remote Desktop$/}).click();
    await page.getByRole('heading', {name: 'Shared computers'}).waitFor();
    return page.locator('#main [data-remote-desktop-picker]').getAttribute('data-remote-desktop-picker');
  };
  const firstSession = await addRemoteDesktop();
  const tab = page.locator('#tabs button[data-tab]').filter({hasText: 'Remote Desktop'});
  const glyph = await tab.locator('[data-remote-desktop-icon]').innerHTML();
  assert.match(glyph, /m16 18 2-2/);
  assert.equal(await tab.locator('[data-remote-desktop-icon]').evaluate(node => getComputedStyle(node).color),
    await tab.locator('.preview-tab-icon').evaluate(node => getComputedStyle(node).color));
  await page.getByRole('button', {name: 'App tab overview', exact: true}).click();
  const overview = page.locator('[data-overview-select]').filter({hasText: 'Remote Desktop'});
  await overview.waitFor();
  assert.equal(await overview.locator('strong [data-remote-desktop-icon]').innerHTML(), glyph);
  await page.getByRole('button', {name: 'Done', exact: true}).click();

  await page.getByRole('button', {name: 'Connect', exact: true}).click();
  const stage = page.getByRole('region', {name: 'Remote Desktop Demo'});
  await stage.waitFor();
  assert.deepEqual(await stage.evaluate(node => {
    const {x, y, width, height} = node.getBoundingClientRect();
    const main = node.closest('#main').getBoundingClientRect();
    return [x - main.x, y - main.y, width - main.width, height - main.height];
  }), [0, 0, 0, 0], 'The viewer fills the tab edge to edge');
  const live = page.locator('#Desk');
  const status = page.locator('[data-demo-status]');
  const zoom = page.getByRole('button', {name: 'Zoom in'});
  const fit = page.getByRole('button', {name: 'Fit screen'});
  const toolbar = page.getByRole('toolbar', {name: 'Remote Desktop controls'});
  const monitor = toolbar.getByRole('combobox', {name: 'Monitor'});
  assert.equal(await toolbar.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(36, 49, 40)');
  assert.ok(await toolbar.evaluate(node => node.offsetHeight <= 32), 'The desktop header is at most 32 pixels');
  assert.equal(await toolbar.getByRole('button', {name: 'Disconnect', exact: true}).count(), 1);
  await monitor.selectOption('2');
  assert.match(await status.textContent(), /Monitor 2/);
  const fitWidth = await live.evaluate(canvas => canvas.clientWidth);
  await zoom.click();
  assert.equal(await fit.textContent(), '110%');
  await zoom.click();
  assert.equal(await fit.textContent(), '120%');
  await toolbar.getByRole('button', {name: 'Zoom out'}).click();
  assert.equal(await fit.textContent(), '110%');
  await page.waitForFunction(w => document.querySelector('#Desk').clientWidth > w, fitWidth);

  // Record native and touch-translated events once each. Drag release must
  // arrive on cancel, and a view-only canvas must never receive a press.
  await live.evaluate(canvas => {
    window.demoInput = [];
    for (const type of ['mousedown', 'mouseup', 'mousewheel']) canvas.addEventListener(type, event => {
      window.demoInput.push([type, event.isTrusted, event.button]);
    });
  });
  await live.click();
  assert.deepEqual(await page.evaluate(() => window.demoInput), [['mousedown', true, 0], ['mouseup', true, 0]]);
  await live.hover();
  await page.mouse.wheel(0, 80);
  await page.waitForFunction(() => window.demoInput.some(event => event[0] === 'mousewheel'));
  assert.deepEqual(await page.evaluate(() => window.demoInput.filter(event => event[0] === 'mousewheel')), [['mousewheel', false, 0]]);
  await fit.click();

  const trackpadPinch = (scale, x = 0, y = 0) => stage.evaluate((host, detail) => {
    host.dispatchEvent(new CustomEvent('proteus-desktop-trackpad-pinch', {bubbles: true, detail}));
  }, {scale, x, y});
  const toolbarBounds = await toolbar.boundingBox();
  await live.hover();
  await trackpadPinch(1.3);
  assert.equal(await fit.textContent(), '109%');
  await trackpadPinch(1 / 1.3);
  assert.equal(await fit.textContent(), 'Fit');
  await trackpadPinch(1.5, toolbarBounds.x + 5, toolbarBounds.y + 5);
  assert.equal(await fit.textContent(), 'Fit');
  assert.deepEqual(await toolbar.boundingBox(), toolbarBounds);
  assert.deepEqual(await page.evaluate(() => window.demoInput.filter(event => event[0] === 'mousewheel')), [['mousewheel', false, 0]]);

  const send = (type, positions, changed = positions) => live.evaluate((canvas, {type, positions, changed}) => {
    const rect = canvas.getBoundingClientRect();
    const encode = list => list.map(([x, y], identifier) => new Touch({identifier, target: canvas, clientX: rect.left + rect.width / 2 + x, clientY: rect.top + rect.height / 2 + y}));
    canvas.dispatchEvent(new TouchEvent(type, {targetTouches: encode(positions), touches: encode(positions), changedTouches: encode(changed), bubbles: true, cancelable: true}));
  }, {type, positions, changed});
  await page.evaluate(() => { window.demoInput = []; });
  await send('touchstart', [[0, 0]]);
  await send('touchend', [], [[0, 0]]);
  assert.deepEqual(await page.evaluate(() => window.demoInput), [['mousedown', false, 0], ['mouseup', false, 0]]);
  await send('touchstart', [[0, 0]]);
  await send('touchmove', [[26, 24]]);
  await send('touchcancel', []);
  assert.deepEqual(await page.evaluate(() => window.demoInput.slice(-2)), [['mousedown', false, 0], ['mouseup', false, 0]]);

  await page.evaluate(() => { window.demoInput = []; });
  await send('touchstart', [[-20, 0], [20, 0]]);
  await send('touchmove', [[-43, 0], [43, 0]]);
  await send('touchend', [], [[-43, 0], [43, 0]]);
  assert.ok(await live.evaluate(canvas => canvas.clientWidth) > fitWidth);
  assert.deepEqual(await page.evaluate(() => window.demoInput), []);
  await fit.click();
  const demoOptions = toolbar.getByLabel('Remote Desktop options');
  await demoOptions.click();
  await toolbar.getByRole('checkbox', {name: 'Remote input'}).uncheck();
  assert.equal(await page.locator('#DeskControl').isChecked(), false);
  await demoOptions.click();
  await send('touchstart', [[0, 0]]);
  await send('touchend', [], [[0, 0]]);
  assert.deepEqual(await page.evaluate(() => window.demoInput), []);
  const fullScreenButton = toolbar.getByRole('button', {name: 'Full Screen', exact: true});
  const grip = page.getByRole('button', {name: 'Show Remote Desktop controls'});
  const pane = await stage.elementHandle();
  await fullScreenButton.click();
  await grip.waitFor();
  assert.deepEqual(await pane.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    return [bounds.x, bounds.y, bounds.width, bounds.height, innerWidth, innerHeight];
  }), await page.evaluate(() => [0,0,innerWidth,innerHeight,innerWidth,innerHeight]));
  const gripBounds = await grip.boundingBox();
  const chevronBounds = await grip.locator('span').boundingBox();
  assert.ok(chevronBounds.y > gripBounds.y && chevronBounds.y + chevronBounds.height < gripBounds.y + gripBounds.height);
  assert.ok(chevronBounds.y + chevronBounds.height / 2 < gripBounds.y + gripBounds.height / 2);
  await page.mouse.move(gripBounds.x + gripBounds.width / 2, gripBounds.y + gripBounds.height / 2);
  await toolbar.getByRole('button', {name: 'Exit Full Screen'}).waitFor();
  await toolbar.getByRole('button', {name: 'Pin toolbar'}).click();
  assert.equal(await toolbar.getByRole('button', {name: 'Pin toolbar'}).getAttribute('aria-pressed'), 'true');
  await toolbar.getByRole('button', {name: 'Exit Full Screen'}).click();
  await fullScreenButton.waitFor();
  assert.ok(await pane.evaluate(node => node.isConnected));
  assert.equal(await live.evaluate(node => node === document.activeElement), true);

  // Keep more sessions connected than the normal browser retention budget.
  await zoom.click();
  await live.evaluate(canvas => { canvas.dataset.demoTestOriginal = 'true'; });
  const sessions = [firstSession];
  for (let i = 0; i < 7; i += 1) {
    const id = await addRemoteDesktop();
    sessions.push(id);
    await page.getByRole('button', {name: 'Connect', exact: true}).click();
    await stage.waitFor();
  }
  const selectSession = id => page.locator('#tabs button[data-tab="' + id + '"]').click();
  for (const id of sessions) {
    await selectSession(id);
    await stage.waitFor();
    const first = id === firstSession;
    assert.equal(await monitor.inputValue(), first ? '2' : '1');
    assert.equal(await fit.textContent(), first ? '110%' : 'Fit');
    assert.equal(await live.getAttribute('data-demo-test-original'), first ? 'true' : null);
  }
  await selectSession(firstSession);
  await page.getByRole('button', {name: 'Disconnect'}).click();
  await page.getByRole('heading', {name: 'Shared computers'}).waitFor();
  assert.equal(await page.locator('#main [data-remote-desktop-picker]').getAttribute('data-remote-desktop-picker'), firstSession);
  const reconnectComputer = page.locator('[data-last-connected]').getByRole('button', {name: 'Connect', exact: true});
  await reconnectComputer.waitFor();
  assert.equal(await reconnectComputer.evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('Enter');
  await stage.waitFor();
  assert.equal(await monitor.inputValue(), '1');
  await page.getByRole('button', {name: 'Disconnect'}).click();
  await page.getByRole('heading', {name: 'Shared computers'}).waitFor();
  await selectSession(sessions[1]);
  await stage.waitFor();
  const firstContainer = page.locator('#tabs [data-tab-container="' + firstSession + '"]');
  await firstContainer.getByRole('button', {name: 'Close Remote Desktop', exact: true}).click();
  await stage.waitFor();
  assert.equal(await firstContainer.count(), 0);

  await page.evaluate(async () => {
    const {installRemoteDesktopViewer} = await import('/features/remote-desktop/viewer.js');
    const host = document.body.appendChild(document.createElement('div'));
    host.id = 'desktop-connection-fixture';
    host.style.cssText = 'position:fixed;inset:16px auto auto 16px;width:270px;height:560px;z-index:10000';
    host.innerHTML = `<div><div id="DeskParent"><canvas id="Desk"></canvas></div></div>
      <div id="deskarea1" style="background:#bbb;width:640px;height:160px"><span id="connectbutton1span"><input id="connectbutton1" type="button" value="Connect" disabled></span>
      <input id="deskActionsSettings" type="button" value="Settings..."><span id="deskstatus">Disconnected</span></div>
      <div id="deskarea4" style="background:#bbb;width:640px"><span id="DeskTimer" hidden></span><select id="termdisplays" hidden></select>
      <label id="DeskControlSpan"><input id="DeskControl" type="checkbox" checked>Input</label>
      <input id="DeskType" type="button" value="Type" disabled><input id="DeskClip" type="button" value="Clipboard" hidden>
      <button id="DeskSaveImageButton"><img alt=""></button>
      <select id="deskkeys"><option value="10">Ctrl+Alt+Del</option></select><input id="DeskWD" type="button" value="Send">
      </div>`;
    host.firstElementChild.style.cssText = 'position:relative;height:100%';
    host.querySelector('#deskActionsSettings').onclick = () => { host.dataset.settings = 'opened'; };
    host.querySelector('#DeskWD').onclick = () => { host.dataset.sent = host.querySelector('#deskkeys').value; };
    const connect = host.querySelector('#connectbutton1');
    const source = host.querySelector('#connectbutton1span');
    const displays = host.querySelector('#termdisplays');
    host.dataset.attempts = '0';
    connect.onclick = () => {
      host.dataset.attempts = String(Number(host.dataset.attempts) + 1);
      source.hidden = true;
      host.querySelector('#deskstatus').textContent = 'Connecting';
    };
    host.dataset.reconnects = '0';
    const viewer = installRemoteDesktopViewer(location.origin, location.pathname, host, () => {}, {}, {
      reconnectSession: () => { host.dataset.reconnects = String(Number(host.dataset.reconnects) + 1); },
    });
    // Upstream enables Connect only once its own device page has initialized.
    connect.disabled = false;
    window.desktopConnected = () => {
      displays.replaceChildren(new Option('All Displays', '65535'), ...[1, 2, 3].map(i => new Option('Display ' + i, i)));
      displays.hidden = false;
    };
    window.desktopDropped = () => {
      displays.hidden = true;
      host.querySelector('#deskstatus').textContent = 'Disconnected';
      source.hidden = false;
    };
    window.desktopTouchFixture = () => {
      viewer.dispose();
      const viewport = host.querySelector('#DeskParent');
      viewport.style.cssText = 'position:absolute;inset:0';
      viewport.querySelector('canvas').width = 800;
      viewport.querySelector('canvas').height = 1200;
      window.desktopConnected();
      Object.defineProperty(navigator, 'maxTouchPoints', {configurable: true, value: 5});
      installRemoteDesktopViewer(location.origin, location.pathname, host, () => {});
    };
  });
  const connection = page.locator('#desktop-connection-fixture');
  const retry = connection.getByRole('toolbar').getByRole('button', {name: 'Connect', exact: true});
  await page.waitForFunction(() => document.querySelector('#desktop-connection-fixture').dataset.attempts === '1');
  assert.equal(await retry.isVisible(), false);
  await page.evaluate(() => window.desktopConnected());
  const published = connection.getByRole('toolbar').getByRole('combobox', {name: 'Monitor'});
  await published.waitFor();
  assert.deepEqual(await published.locator('option').allTextContents(), ['All Displays', 'Display 1', 'Display 2', 'Display 3']);
  assert.equal(await published.inputValue(), '1');
  assert.equal(await connection.locator('#termdisplays').inputValue(), '1');
  await published.selectOption('3');
  assert.equal(await connection.locator('#termdisplays').inputValue(), '3');
  await published.locator('option').first().evaluate(option => { option.dataset.originalOption = 'true'; });
  await page.evaluate(() => window.desktopConnected());
  await page.waitForFunction(() => document.querySelector('#desktop-connection-fixture select[aria-label="Monitor"]').value === '65535');
  assert.equal(await published.locator('option').first().getAttribute('data-original-option'), 'true');
  assert.equal(await connection.locator('#termdisplays').inputValue(), '65535');

  const optionsTrigger = connection.getByLabel('Remote Desktop options');
  await optionsTrigger.click();
  const options = connection.getByRole('group', {name: 'Desktop options'});
  await options.waitFor();
  assert.equal(await connection.locator('#deskarea1').isVisible(), false);
  assert.equal(await connection.locator('#deskarea4').isVisible(), false);
  assert.equal(await options.getByRole('checkbox', {name: 'Trackpad mode'}).count(), 0);
  assert.equal(await options.getByRole('button', {name: 'Clipboard'}).count(), 0);
  assert.equal(await options.getByRole('button', {name: 'Type text'}).isDisabled(), true);
  const [menu, header] = await Promise.all([options.boundingBox(), connection.getByRole('toolbar').boundingBox()]);
  assert.ok(menu.y >= header.y + header.height && menu.x >= header.x && menu.x + menu.width <= header.x + header.width,
    `Options ${JSON.stringify(menu)} must sit below toolbar ${JSON.stringify(header)}`);
  assert.equal(await options.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(36, 49, 40)');
  for (const control of [options.getByRole('button', {name: 'Save screenshot'}),
    options.getByRole('button', {name: 'Stream settings'}), options.getByRole('button', {name: 'Send', exact: true}),
    options.getByRole('combobox', {name: 'Keyboard shortcut'})]) {
    assert.deepEqual(await control.evaluate(node => {
      const style = getComputedStyle(node);
      return [style.appearance, style.backgroundColor, style.color];
    }), ['none', 'rgb(46, 60, 49)', 'rgb(237, 242, 236)']);
  }
  assert.equal(await options.locator('small').evaluate(node => getComputedStyle(node).color), 'rgb(237, 242, 236)');
  await options.getByRole('button', {name: 'Stream settings'}).click();
  assert.equal(await connection.getAttribute('data-settings'), 'opened');
  assert.equal(await options.isVisible(), false);
  await optionsTrigger.click();
  await options.getByRole('combobox', {name: 'Keyboard shortcut'}).selectOption('10');
  await options.getByRole('button', {name: 'Send', exact: true}).click();
  assert.equal(await connection.getAttribute('data-sent'), '10');
  await page.evaluate(() => window.desktopDropped());
  await retry.waitFor();
  assert.equal(await connection.getAttribute('data-attempts'), '1');
  assert.equal(await connection.getAttribute('data-reconnects'), '0');
  await retry.click();
  assert.equal(await connection.getAttribute('data-attempts'), '1');
  assert.equal(await connection.getAttribute('data-reconnects'), '1');
  assert.equal(await retry.isDisabled(), true);
  await page.evaluate(() => window.desktopTouchFixture());
  const mobileToolbar = connection.getByRole('toolbar');
  const mobileCanvas = connection.locator('canvas');
  const mobileFit = mobileToolbar.getByRole('button', {name: 'Fit screen'});
  const mobileGeometry = () => mobileCanvas.evaluate(canvas => {
    const viewport = canvas.parentElement;
    const cursor = viewport.querySelector('[aria-hidden=true]');
    return {left: canvas.offsetLeft, top: canvas.offsetTop, width: canvas.clientWidth,
      viewportWidth: viewport.clientWidth, cursor: cursor?.offsetLeft};
  });
  await mobileToolbar.getByRole('button', {name: 'Zoom in'}).evaluate(button => {
    for (let i = 0; i < 15; i++) button.click();
  });
  await mobileCanvas.evaluate(canvas => {
    window.mobileWheel = [];
    window.mobilePointer = [];
    canvas.addEventListener('mousewheel', event => window.mobileWheel.push(event.detail));
    for (const type of ['mousemove', 'mousedown', 'mouseup']) {
      canvas.addEventListener(type, ({button, buttons, clientX, clientY}) => {
        window.mobilePointer.push({type, button, buttons, clientX, clientY});
      });
    }
  });
  const mobileTouch = (type, positions, changed = positions) => mobileCanvas.evaluate((canvas, {type, positions, changed}) => {
    const bounds = canvas.parentElement.getBoundingClientRect();
    const encode = points => points.map(([x, y], identifier) => new Touch({identifier, target: canvas,
      clientX: bounds.left + bounds.width / 2 + x, clientY: bounds.top + bounds.height / 2 + y}));
    const touches = encode(positions);
    canvas.dispatchEvent(new TouchEvent(type, {targetTouches: touches, touches, changedTouches: encode(changed), bubbles: true, cancelable: true}));
  }, {type, positions, changed});
  const initialMobile = await mobileGeometry();
  await mobileTouch('touchstart', [[-20, 0], [20, 0]]);
  await mobileTouch('touchmove', [[-22, 26], [22, 26]]);
  await mobileTouch('touchmove', [[-29, 44], [29, 44]]);
  await mobileTouch('touchend', []);
  assert.equal(await mobileFit.textContent(), '250%');
  assert.deepEqual(await mobileGeometry(), initialMobile);
  const down = await page.evaluate(() => window.mobileWheel);
  assert.ok(down.length > 0 && down.every(step => step < 0), 'Zoomed two-finger slide sends wheel input');
  await mobileTouch('touchstart', [[-20, 0], [20, 0]]);
  await mobileTouch('touchmove', [[-20, -30], [20, -30]]);
  await mobileTouch('touchend', []);
  const scrolls = await page.evaluate(() => window.mobileWheel);
  assert.ok(scrolls.length > down.length && scrolls.slice(down.length).every(step => step > 0));
  await mobileTouch('touchstart', [[-20, 0], [20, 0]]);
  await mobileTouch('touchmove', [[10, 0], [50, 0]]);
  await mobileTouch('touchend', []);
  assert.deepEqual(await page.evaluate(() => window.mobileWheel), scrolls);
  assert.deepEqual(await mobileGeometry(), initialMobile);

  await mobileTouch('touchstart', [[-20, 0], [20, 0], [0, -20]]);
  await mobileTouch('touchmove', [[6, 32], [46, 32], [26, 12]]);
  await mobileTouch('touchend', []);
  const pannedMobile = await mobileGeometry();
  assert.equal(pannedMobile.left - initialMobile.left, 26);
  assert.equal(pannedMobile.top - initialMobile.top, 32);
  assert.deepEqual(await page.evaluate(() => window.mobileWheel), scrolls);

  await mobileToolbar.getByLabel('Remote Desktop options').click();
  await mobileToolbar.getByRole('checkbox', {name: 'Trackpad mode'}).check();
  await mobileToolbar.getByLabel('Remote Desktop options').click();
  await mobileTouch('touchstart', [[0, 0]]);
  await mobileTouch('touchmove', [[27, 0]]);
  const centeredCursor = await mobileGeometry();
  assert.ok(Math.abs(centeredCursor.left - pannedMobile.left + 27) <= 1);
  assert.ok(Math.abs(centeredCursor.cursor - centeredCursor.viewportWidth / 2) <= 1);
  await mobileTouch('touchmove', [[centeredCursor.width, 0]]);
  await mobileTouch('touchend', []);
  const edgeCursor = await mobileGeometry();
  assert.equal(edgeCursor.left, edgeCursor.viewportWidth - edgeCursor.width);
  assert.ok(edgeCursor.cursor >= edgeCursor.viewportWidth - 1);

  const cursorArrow = connection.locator('#DeskParent [aria-hidden=true] svg path');
  assert.equal(await cursorArrow.getAttribute('fill'), '#000');
  assert.equal(await cursorArrow.getAttribute('stroke'), '#fff');
  const readPointer = () => page.evaluate(() => window.mobilePointer.splice(0));
  const signature = events => events.map(event => [event.type, event.button, event.buttons]);
  assert.deepEqual(signature(await readPointer()), [['mousemove', 0, 0], ['mousemove', 0, 0]]);
  await mobileTouch('touchstart', [[0, 0]]);
  await page.waitForTimeout(550);
  await mobileTouch('touchmove', [[3, 0]]);
  assert.deepEqual(await readPointer(), [], 'Small motion during the hold leaves the cursor in place');
  await mobileTouch('touchmove', [[-35, 0]]);
  await mobileTouch('touchend', [], [[-35, 0]]);
  const drag = await readPointer();
  assert.deepEqual(signature(drag), [['mousemove', 0, 0], ['mousedown', 0, 1], ['mousemove', 0, 1], ['mouseup', 0, 0]]);
  assert.ok(drag[1].clientX - drag[2].clientX > 25, 'Drag starts at the pointer and moves with the finger');
  assert.equal(drag[2].clientX, drag[3].clientX, 'Release is at the cursor, even when it differs from the touch');

  await mobileTouch('touchstart', [[0, 0]]);
  await page.waitForTimeout(550);
  await mobileTouch('touchmove', [[-25, 0]]);
  await mobileTouch('touchstart', [[-25, 0], [25, 0]]);
  await mobileTouch('touchcancel', []);
  assert.deepEqual(signature(await readPointer()), signature(drag), 'Adding a finger releases the held button once');
  await mobileTouch('touchstart', [[0, 0]]);
  await page.waitForTimeout(550);
  await mobileTouch('touchend', [], [[0, 0]]);
  assert.deepEqual(signature(await readPointer()), [['mousemove', 0, 0], ['mousedown', 2, 2], ['mouseup', 2, 0]]);
  console.log('Verified eight demo sessions, zoomed touch scrolling, three-finger pan, cursor following and hold-to-drag, monitor selection and disconnect.');
} catch (error) {
  if (page && !page.isClosed()) {
    console.error(await page.locator('#main').innerText().catch(() => ''));
    console.error(await page.evaluate(() => window.demoInput).catch(() => []));
  }
  throw error;
} finally {
  if (app) await closeTestElectron(app, page);
  await fixture.cleanup();
}
