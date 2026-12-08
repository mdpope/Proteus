// D02-09: Run setup launches the owner's private shell, then verifies and selects the token.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const moduleSource = fs.readFileSync(new URL('../public/features/settings/provider-auth.js', import.meta.url), 'utf8');
const origin = 'http://claude-setup.test';
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url === origin + '/provider-auth.js') return route.fulfill({ contentType: 'text/javascript', body: moduleSource });
    if (url === origin + '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="auth"></div>' });
    return route.abort();
  });
  await page.goto(origin + '/');
  await page.evaluate(async () => {
    const { renderProviderAuth } = await import('/provider-auth.js');
    window.calls = []; window.mode = 'claude-code'; window.saved = false; window.exitCode = 0;
    window.api = async (_route, body) => {
      window.calls.push(body.action);
      if (body.action === 'setup-status') return { supported: true, mode: window.mode, credentialState: window.saved ? 'present' : 'missing' };
      if (body.action === 'setup-select') { window.mode = body.mode; return { supported: true, mode: body.mode, connection: { providerId: 'claude', state: 'connected' } }; }
      return { providerId: 'claude', state: 'connected' };
    };
    window.runClaudeSetup = () => new Promise(resolve => { window.finishSetup = () => { window.saved = window.exitCode === 0; resolve({ exitCode: window.exitCode }); }; });
    renderProviderAuth(document.querySelector('#auth'), 'claude', { api: window.api, runClaudeSetup: window.runClaudeSetup });
  });
  await page.locator('summary', { hasText: 'Separate Claude setup token' }).click();
  await page.getByText('No setup token saved yet.').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Use setup token' }).isVisible(), false, 'Nothing to select before a token exists');
  assert.equal(await page.locator('pre').isVisible(), false, 'Proteus supplies the commands');

  // A cancelled setup keeps the working login.
  await page.evaluate(() => { window.exitCode = 130; });
  await page.getByRole('button', { name: 'Run setup' }).click();
  await page.getByText(/Complete both steps/).waitFor();
  await page.evaluate(() => window.finishSetup());
  await page.getByText(/Setup did not finish/).waitFor();
  assert.equal(await page.evaluate(() => window.calls.includes('setup-select')), false);

  // A successful run verifies the saved item, then selects it.
  await page.evaluate(() => { window.exitCode = 0; });
  await page.getByRole('button', { name: 'Run setup' }).click();
  await page.evaluate(() => window.finishSetup());
  await page.getByText('Connected · Setup token').waitFor();
  assert.equal(await page.evaluate(() => window.mode), 'setup-token');
  assert.deepEqual(errors, []);
  console.log('Claude Run setup UI passed: private shell launch, cancelled outcome, verification and selected mode.');
} finally { await browser.close(); }
