import assert from 'node:assert/strict';
import { _electron as electron } from 'playwright';
import { sidebarFixture } from './preview-sidebar-fixture.mjs';

const fixture = await sidebarFixture();
let app;
try {
  app = await electron.launch({
    args: ['.', '--use-mock-keychain'],
    env: { ...process.env, PROTEUS_DESKTOP_PREVIEW: '1', PROTEUS_PREVIEW_HOME: fixture.locations.root, CODEX_HOME: fixture.auth, PORT: '0' },
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15000);
  const staleGuidance = 'Sign in to Claude Code on this computer with claude auth login. The Claude app account is separate.';
  let catalog = { available: false, error: staleGuidance, authenticationCommand: { executable: 'claude', args: ['auth', 'login'] } };
  let deepSeek = { available: false, credentialConfigured: false, models: [] };
  let openRouter = { available: false, credentialConfigured: false, modelCount: 0 };
  let status = { state: 'idle' };
  const calls = [];
  await page.route('**/api/state?summaries=1', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.providerStatuses.claude = catalog;
    json.providerStatuses.deepseek = deepSeek;
    json.providerStatuses.openrouter = openRouter;
    await route.fulfill({ response, json });
  });
  await page.route('**/api/provider', async route => {
    if (route.request().postDataJSON()?.provider === 'claude') await route.fulfill({ json: catalog });
    else await route.continue();
  });
  await page.route('**/api/provider-auth', async route => {
    const { providerId, action } = route.request().postDataJSON();
    if (providerId !== 'claude') { await route.fulfill({ json: { providerId, state: 'idle' } }); return; }
    calls.push(action);
    if (action === 'setup-status') { await route.fulfill({ json: { supported: true, mode: 'claude-code' } }); return; }
    if (action === 'start') status = { state: 'waiting', canOpenBrowser: true, browserOpened: true };
    if (action === 'cancel') status = { state: 'cancelled' };
    await route.fulfill({ json: { providerId, ...status } });
  });
  await page.route('**/api/deepseek/connection', async route => {
    const { action } = route.request().postDataJSON();
    const connected = action === 'connect';
    calls.push('deepseek:'+action);
    deepSeek = { available: connected, credentialConfigured: connected, models: connected ? [{
      id: 'fixture-deepseek', name: 'Fixture DeepSeek model',
      pricing: { period: 'peak', validUntil: new Date(Date.now()+60000).toISOString(), peak: { inputHit: .02, inputMiss: .2, output: .5 } },
      controls: { reasoningEfforts: ['low', 'high', 'max'] },
    }] : [] };
    await route.fulfill({ json: deepSeek });
  });

  await page.locator('[data-page=engine]').click();
  await page.locator('[data-engine-section=providers]').click();
  const card = page.locator('#main .card').filter({ has: page.getByRole('heading', { name: 'Claude', exact: true }) });
  const signIn = card.getByRole('button', { name: 'Sign in to Claude', exact: true });
  const summary = card.locator('details > summary');
  const refresh = card.getByRole('button', { name: 'Refresh connection & models' });
  await signIn.waitFor();
  assert.equal(await card.getByText(staleGuidance).count(), 0);
  assert.equal(await card.getByRole('button', { name: 'Copy sign-in command' }).count(), 0);
  assert.equal(await card.locator('pre').isVisible(), false);
  await signIn.click();
  await card.getByRole('button', { name: 'Reopen sign-in page' }).waitFor();
  assert.equal(calls.filter(action => action === 'start').length, 1);
  await summary.press('Enter');
  await card.getByRole('button', { name: 'Cancel sign-in' }).click();
  await signIn.waitFor();
  assert.equal(await card.locator('details').evaluate(node => node.open), true);

  status = { state: 'connected' };
  catalog = { available: true, checkedAt: new Date().toISOString(), models: [{ id: 'fixture-claude', name: 'Fixture Claude model' }] };
  await summary.focus();
  await refresh.evaluate(node => node.click());
  await card.getByText('Connected · Claude login', { exact: true }).waitFor();
  await card.getByText('Fixture Claude model', { exact: true }).waitFor();
  assert.equal(await signIn.count(), 0);
  assert.equal(await card.locator('details').evaluate(node => node.open), true);
  assert.equal(await summary.evaluate(node => document.activeElement === node), true);
  const deepSeekCard = page.locator('#main .card').filter({ has: page.getByRole('heading', { name: 'DeepSeek', exact: true }) });
  const deepSeekKey = deepSeekCard.getByLabel('API key');
  const openRouterCard = page.locator('#main .card').filter({ has: page.getByRole('heading', { name: 'OpenRouter', exact: true }) });
  const openRouterKey = openRouterCard.getByLabel('API key');
  const browse = openRouterCard.getByRole('button', { name: 'Browse models & favorites' });
  const openRouterDisconnect = openRouterCard.getByRole('button', { name: 'Remove saved key' });
  const refreshProviders = async marker => {
    catalog = { ...catalog, models: [{ id: 'fixture-claude', name: marker }] };
    await refresh.evaluate(node => node.click());
    await card.getByText(marker, { exact: true }).waitFor();
  };
  const assertDraft = async (locator, original, text) => {
    assert.equal(await locator.evaluate((node, original) => node === original && document.activeElement === node, original), true);
    assert.equal(await locator.inputValue(), text);
    assert.equal(await locator.getAttribute('value'), null, 'The draft stays in the live input property');
  };

  assert.equal(await browse.isDisabled(), true);
  assert.equal(await openRouterDisconnect.isVisible(), false);
  await openRouterKey.fill('synthetic-openrouter-draft');
  const originalOpenRouter = await openRouterKey.elementHandle();
  openRouter = { available: true, credentialConfigured: true, modelCount: 1 };
  await refreshProviders('Fixture Claude refreshed alongside OpenRouter');
  await assertDraft(openRouterKey, originalOpenRouter, 'synthetic-openrouter-draft');
  assert.equal(await browse.isEnabled(), true);
  assert.equal(await openRouterDisconnect.isVisible(), true);
  await deepSeekKey.fill('sk-synthetic-fixture-no-real-key');
  const originalDeepSeek = await deepSeekKey.elementHandle();
  await refreshProviders('Fixture Claude refreshed alongside DeepSeek');
  await assertDraft(deepSeekKey, originalDeepSeek, 'sk-synthetic-fixture-no-real-key');
  await deepSeekKey.evaluate(node => {
    node.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    node.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  await deepSeekCard.getByText('Fixture DeepSeek model', { exact: true }).waitFor();
  await deepSeekCard.getByText(/^Peak · .+ per 1M tokens/).waitFor();
  assert.equal(await deepSeekKey.inputValue(), '');
  await deepSeekCard.getByRole('button', { name: 'Remove saved key' }).click();
  await deepSeekCard.getByRole('button', { name: 'Remove saved key' }).waitFor({ state: 'hidden' });
  assert.deepEqual(calls.filter(action => action.startsWith('deepseek:')), ['deepseek:connect', 'deepseek:disconnect']);
  await deepSeekKey.fill('synthetic-deepseek-draft');
  await page.locator('[data-engine-section=setup]').click();
  assert.equal(await originalOpenRouter.evaluate(node => node.value), '');
  assert.equal(await originalDeepSeek.evaluate(node => node.value), '');
  await page.locator('[data-engine-section=providers]').click();
  assert.equal(await openRouterKey.inputValue(), '');
  assert.equal(await deepSeekKey.inputValue(), '');
  console.log('Desktop Providers UI passed with synthetic Claude sign-in, DeepSeek pricing, and API key draft retention and clearing.');
} finally {
  if (app) {
    const timer = setTimeout(() => app.process().kill('SIGKILL'), 15000);
    try { await app.close(); } finally { clearTimeout(timer); }
  }
  await fixture.cleanup();
}
