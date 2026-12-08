import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const moduleSource = fs.readFileSync(new URL('../public/features/settings/provider-auth.js', import.meta.url), 'utf8');
const origin = 'http://provider-auth.test';
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url === origin+'/features/settings/provider-auth.js') return route.fulfill({ contentType: 'text/javascript', body: moduleSource });
    if (url === origin+'/fixture.css') return route.fulfill({ contentType: 'text/css', body: '#auth{height:320px;overflow:auto} .spacer{height:640px}' });
    if (url === origin+'/') return route.fulfill({
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "default-src 'self'; script-src 'self'; connect-src 'self'" },
      body: '<!doctype html><html><head><link rel="stylesheet" href="/fixture.css"></head><body><div id="auth"></div></body></html>',
    });
    return route.abort();
  });
  await page.goto(origin+'/');
  await page.evaluate(async () => {
    const { renderProviderAuth } = await import('/features/settings/provider-auth.js');
    window.calls = []; window.opened = []; window.connected = 0;
    window.flow = { providerId: 'copilot', state: 'idle' };
    window.api = async (_route, body) => {
      window.calls.push(body.action);
      if (body.action === 'start') { window.flow = { providerId: body.providerId, state: 'waiting', url: window.unsafe ? 'https://github.com.evil.test/login/device' : 'https://github.com/login/device', message: '<img src=x onerror=alert(1)>secret-code' }; }
      else if (body.action === 'cancel') window.flow = { providerId: body.providerId, state: 'cancelled' };
      return window.flow;
    };
    window.mount = () => renderProviderAuth(document.querySelector('#auth'), 'copilot', { api: window.api, openExternal: url => window.opened.push(url), onConnected: () => { window.connected++; } });
    window.manager = window.mount();
  });
  await page.getByRole('button', { name: 'Connect / sign in' }).click();
  await page.getByRole('button', { name: 'Open sign-in page' }).waitFor();
  assert.equal(await page.getByText('secret-code').count(), 0, 'Raw provider text must never render');
  assert.equal(await page.evaluate(() => window.opened.length), 0, 'Start alone does not open an external page');
  await page.getByRole('button', { name: 'Open sign-in page' }).click();
  assert.deepEqual(await page.evaluate(() => window.opened), ['https://github.com/login/device']);
  await page.evaluate(() => { window.flow = { providerId: 'copilot', state: 'connected', message: 'secret-code', accountLabel: '<img src=x onerror=alert(1)> Connected account' }; });
  await page.getByText('GitHub Copilot is connected.').waitFor({ timeout: 7000 });
  await page.getByText('Account: <img src=x onerror=alert(1)> Connected account').waitFor();
  assert.equal(await page.locator('#auth img').count(), 0, 'Account label must be rendered as text');
  assert.equal(await page.evaluate(() => window.connected), 1);
  await page.evaluate(() => { window.manager.dispose(); window.flow = { providerId: 'copilot', state: 'idle' }; window.manager = window.mount(); });
  await page.getByRole('button', { name: 'Connect / sign in' }).click();
  await page.getByRole('button', { name: 'Cancel sign-in' }).click();
  await page.getByText('GitHub Copilot sign-in was cancelled.').waitFor();
  assert.equal(await page.evaluate(() => window.calls.filter(action => action === 'cancel').length), 1);
  await page.evaluate(() => { window.unsafe = true; });
  await page.getByRole('button', { name: 'Retry sign-in' }).click();
  await page.getByText('Finish GitHub Copilot sign-in on this computer. Checking automatically…').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Open sign-in page' }).count(), 0, 'Lookalike host must not open');
  assert.deepEqual(await page.evaluate(() => window.opened), ['https://github.com/login/device']);
  await page.evaluate(() => window.manager.dispose());
  await page.clock.install();
  await page.evaluate(async () => {
    const { renderProviderAuthPanels } = await import('/features/settings/provider-auth.js');
    const root = document.querySelector('#auth');
    const markup = '<div class="spacer"></div><section class="card"><h2>Claude</h2><div data-provider-auth="claude"></div></section><div class="spacer"></div>';
    const flow = window.claude = { status: { state: 'idle' }, calls: [], hostOpens: [], refreshed: [], attempt: 0 };
    const snapshot = () => ({ providerId: 'claude', ...flow.status });
    const options = {
      api: async (_route, body) => {
        flow.calls.push(body);
        if (body.action === 'setup-status') return { supported: true, mode: 'claude-code' };
        if (body.action === 'setup-select') throw Error('Unlock the login Keychain and check the Proteus Claude Setup Token item.');
        if (body.action === 'start') {
          flow.attempt++;
          flow.status = { state: 'starting' };
          return snapshot();
        }
        if (body.action === 'open-browser') {
          const attempt = flow.attempt;
          await new Promise(resolve => { flow.finishOpen = resolve; });
          if (!flow.rejectBrowser) flow.hostOpens.push(attempt);
          flow.status = { state: 'waiting', canOpenBrowser: true, browserOpened: !flow.rejectBrowser };
          return snapshot();
        }
        if (body.action === 'cancel') flow.status = { state: 'cancelled' };
        if (body.action === 'status' && flow.rejectStatus) throw Error('Transient failure');
        return snapshot();
      },
      providerStatuses: {},
      openExternal: url => window.opened.push(url),
      onConnected: providerId => flow.refreshed.push(providerId),
    };
    flow.ready = ({ opened = true } = {}) => {
      if (opened) flow.hostOpens.push(flow.attempt);
      flow.status = { state: 'waiting', canOpenBrowser: true, browserOpened: opened };
    };
    flow.render = () => renderProviderAuthPanels(root, markup, options);
    flow.refreshCatalog = (catalog, state) => {
      options.providerStatuses.claude = catalog;
      if (state) flow.status = { state };
      flow.render();
    };
    flow.remount = () => { root.replaceChildren(); flow.render(); };
    flow.remount();
  });
  const primary = page.getByRole('button', { name: 'Sign in to Claude' });
  const summary = page.locator('summary').filter({ hasText: 'Separate Claude setup token' });
  const disclosure = page.locator('details.claude-setup-token');
  const setup = page.getByRole('button', { name: 'Use setup token' });
  const calls = action => page.evaluate(action => window.claude.calls.filter(call => call.action === action).length, action);
  const advancePoll = () => page.clock.runFor(3000);
  const rerender = () => page.evaluate(() => window.claude.render());
  const isFocused = locator => locator.evaluate(node => document.activeElement === node);
  const isExpanded = () => disclosure.evaluate(node => node.open);

  await primary.waitFor();
  assert.equal(await primary.evaluate(node => node.classList.contains('primary')), true);
  assert.equal(await isExpanded(), false);
  await summary.press('Enter');
  assert.equal(await isExpanded(), true);
  assert.equal(await isFocused(summary), true);
  await primary.evaluate(node => { node.click(); node.click(); });
  await page.getByText('Preparing the Claude sign-in page on this computer…').waitFor();
  assert.equal(await calls('start'), 1, 'Rapid activation starts one owner attempt');

  await page.evaluate(() => window.claude.ready());
  await setup.focus();
  await advancePoll();
  await page.getByRole('button', { name: 'Reopen sign-in page' }).waitFor();
  await advancePoll();
  await page.locator('#auth').evaluate(node => { node.scrollTop = 510; });
  await page.evaluate(() => window.claude.refreshCatalog({ available: false, authenticationRequired: true, checkedAt: '2026-11-30T19:00:00Z' }));
  await rerender();
  await advancePoll();
  assert.ok(await calls('status') >= 4);
  assert.equal(await isExpanded(), true);
  assert.equal(await isFocused(setup), true, 'Polls and page refresh retain the focused child');
  assert.equal(await page.locator('#auth').evaluate(node => node.scrollTop), 510, 'Providers refresh retains scroll position');
  assert.deepEqual(await page.evaluate(() => window.claude.hostOpens), [1], 'Polling and refresh must not open more browser pages');
  assert.equal(await calls('open-browser'), 0);

  await summary.press('Space');
  await advancePoll();
  await rerender();
  assert.equal(await isExpanded(), false, 'User can close the disclosure while polling');
  assert.equal(await isFocused(summary), true);
  await summary.press('Enter');
  assert.equal(await isExpanded(), true);
  await page.evaluate(() => { window.claude.rejectBrowser = true; });
  await page.getByRole('button', { name: 'Reopen sign-in page' }).evaluate(node => { node.click(); node.click(); });
  assert.equal(await calls('open-browser'), 1, 'Repeated clicks in flight share one renderer request');
  await page.evaluate(() => window.claude.finishOpen());
  await page.getByText('Could not open the browser. Select Open sign-in page to continue.').waitFor();
  await advancePoll();
  await rerender();
  await page.getByText('Could not open the browser. Select Open sign-in page to continue.').waitFor();
  await page.evaluate(() => { window.claude.rejectBrowser = false; });
  await page.getByRole('button', { name: 'Open sign-in page' }).click();
  await page.evaluate(() => window.claude.finishOpen());
  await page.getByRole('button', { name: 'Reopen sign-in page' }).waitFor();
  assert.equal(await calls('start'), 1, 'Manual browser reopening continues the same owner attempt');
  assert.deepEqual(await page.evaluate(() => window.claude.hostOpens), [1, 1]);

  await page.evaluate(() => { window.claude.status = { state: 'verifying', canOpenBrowser: false }; });
  await advancePoll();
  await page.getByText('Checking the Claude connection…').waitFor();
  assert.equal(await page.getByRole('button', { name: /open sign-in page/i }).count(), 0);
  await page.evaluate(() => { window.claude.status = { state: 'connected', accountLabel: 'Synthetic account' }; });
  await advancePoll();
  await page.getByText('Connected · Claude login').waitFor();
  await page.getByText('Account: Synthetic account').waitFor();
  assert.deepEqual(await page.evaluate(() => window.claude.refreshed), ['claude']);
  assert.equal(await isExpanded(), true);
  await summary.focus();
  await page.evaluate(() => window.claude.refreshCatalog({ available: true, error: 'Model probe failed', attemptedAt: '2026-11-30T19:01:00Z' }, 'connected'));
  await page.getByText('Connected · Claude login').waitFor();
  assert.equal(await primary.count(), 0, 'A generic catalog failure leaves the owner’s connection status intact');
  await page.evaluate(() => window.claude.refreshCatalog({ available: false, authenticationRequired: true, attemptedAt: '2026-11-30T19:02:00Z' }, 'idle'));
  await primary.waitFor();
  assert.equal(await isExpanded(), true);
  assert.equal(await isFocused(summary), true, 'A confirmed account change preserves focus');
  await page.evaluate(() => window.claude.refreshCatalog({ available: true, checkedAt: '2026-11-30T19:03:00Z' }, 'connected'));
  await page.getByText('Connected · Claude login').waitFor();
  assert.equal(await primary.count(), 0, 'A later verified external sign-in updates the mounted panel');

  await page.evaluate(() => {
    window.claude.status = { state: 'waiting', canOpenBrowser: true, browserOpened: false, url: 'https://claude.ai/oauth/authorize?state=synthetic' };
    window.claude.remount();
  });
  await page.getByRole('button', { name: 'Open sign-in page' }).waitFor();
  assert.equal(await calls('start'), 1, 'Mounting observes an existing attempt');
  assert.equal(await calls('open-browser'), 2, 'Mounting an existing attempt does not reopen its browser page');
  await page.getByRole('button', { name: 'Cancel sign-in' }).click();
  await page.getByText('Claude sign-in was cancelled.').waitFor();
  await primary.click();
  await page.getByText('Preparing the Claude sign-in page on this computer…').waitFor();
  assert.equal(await calls('start'), 2, 'A fresh attempt starts only after the user retries');
  await page.evaluate(() => { window.claude.rejectStatus = true; });
  await advancePoll();
  await page.getByText('Could not check Claude sign-in. Proteus will try again automatically.').waitFor();
  await page.evaluate(() => {
    window.claude.rejectStatus = false;
    window.claude.status = { state: 'failed', message: '<img src=x onerror=alert(1)>private OAuth status' };
  });
  await advancePoll();
  await page.getByText('Claude sign-in did not complete. Try signing in again.').waitFor();
  await primary.waitFor();
  assert.equal(await page.getByText('private OAuth status').count(), 0);
  assert.deepEqual(await page.evaluate(() => window.opened), ['https://github.com/login/device'], 'Claude does not send URLs through the renderer');

  await summary.press('Enter');
  await setup.click();
  await page.getByRole('alert').getByText('Unlock the login Keychain and check the Proteus Claude Setup Token item.').waitFor();
  await rerender();
  assert.equal(await isFocused(setup), true);
  await summary.press('Space');
  await rerender();
  assert.equal(await isExpanded(), false, 'A setup error does not reopen the disclosure');
  await summary.press('Enter');
  await page.getByRole('alert').getByText('Unlock the login Keychain and check the Proteus Claude Setup Token item.').waitFor();

  assert.deepEqual(errors, []);
  console.log('Provider sign-in UI passed: Copilot safe URLs and Cancel; Claude owner start, reopen, verification, recovery, and keyboard disclosure state during polling and Providers refresh.');
} finally { await browser?.close(); }
