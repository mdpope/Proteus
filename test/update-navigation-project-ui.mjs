// Two legitimate navigations race on a disposable project. The fixture changes
// only their ordering. The real renderer, native tabs and owner SQLite store
// perform review, decision, restoration and cold reopen.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { _electron } from 'playwright';
import { sidebarFixture } from './preview-sidebar-fixture.mjs';
import { normalizeContentTabHistory } from '../public/models/content-tab-descriptor.js';

const fixture = await sidebarFixture();
let app;
const launch = () =>
  _electron.launch({
    ...(process.env.PROTEUS_TEST_EXECUTABLE
      ? { executablePath: process.env.PROTEUS_TEST_EXECUTABLE }
      : {}),
    args: [
      ...(process.env.PROTEUS_TEST_EXECUTABLE ? [] : ['.']),
      '--use-mock-keychain',
      '--user-data-dir=' + fixture.locations.userData
    ],
    env: {
      ...process.env,
      PROTEUS_DESKTOP_PREVIEW: '1',
      PROTEUS_PREVIEW_HOME: fixture.locations.root,
      PROTEUS_HOME: fixture.locations.home,
      CODEX_HOME: fixture.auth,
      PORT: '0'
    }
  });
const readOwner = () =>
  app.evaluate(async ({ app }, id) => {
    const service = process.mainModule.require(app.getAppPath() + '/desktop/main.cjs').getService();
    return service.contentTabs.getAsync('project', id, { historyLimit: 200 });
  }, fixture.project.id);
const close = async () => {
  if (!app) return;
  const timer = setTimeout(() => app.process().kill(), 10000);
  try {
    await app.close();
  } finally {
    clearTimeout(timer);
    app = null;
  }
};
try {
  app = await launch();
  const page = await app.firstWindow();
  page.setDefaultTimeout(20000);
  await page.route('**/app.js', async (route) => {
    const response = await route.fetch(),
      original = await response.text();
    const entry =
      "if(!scope.hostId)return api('/api/content-tabs',{action,scope:scope.scope,id:scope.id,...args});";
    assert.ok(original.includes(entry));
    const injected = [
      "if(!scope.hostId&&action==='mutate'&&window.fixtureRace){",
      "const op=args.operations?.find(o=>o.action==='browser-navigate'&&o.url===window.fixtureRace.pending);",
      "if(op){const r=window.fixtureRace;window.fixtureRace=null;await api('/api/content-tabs',{action:'mutate',scope:scope.scope,id:scope.id,operations:[{...op,operationId:crypto.randomUUID(),entryId:crypto.randomUUID(),url:r.saved,title:'Owner page'}]});}",
      '}',
      entry
    ].join('\n');
    await route.fulfill({
      response,
      body:
        original.replace(entry, injected) +
        '\nwindow.fixtureReview={contentTabSync,api,state,saveWorkspace};'
    });
  });
  await page.reload();
  await page
    .locator('[data-preview-workspace-expand="' + fixture.studio.id + '"]')
    .first()
    .click();
  await page
    .locator('[data-preview-project="' + fixture.project.id + '"]')
    .first()
    .click();
  const native = await page.evaluate(async () => {
    const rows = await window.desktop.browser({ action: 'list' });
    return rows.find((row) => row.url.endsWith('/favicon-tab')).id;
  });
  await page.locator('[data-chat-subtab="' + native + '"]').click();
  const pending = fixture.origin + '/pending-browser-decision',
    saved = fixture.origin + '/saved-browser-decision';
  let pendingEntryId;
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().endsWith('/api/content-tabs')) return;
    const operation = request.postDataJSON()?.operations?.find((op) => op.action === 'browser-navigate' && op.url === pending);
    if (operation) pendingEntryId ??= operation.entryId;
  });
  await page.evaluate(
    async ({ id, pending, saved, project }) => {
      await window.fixtureReview.contentTabSync.sync({ scope: 'project', id: project });
      window.fixtureRace = { pending, saved };
      await window.desktop.browser({ action: 'navigate', id, url: pending });
    },
    { id: native, pending, saved, project: fixture.project.id }
  );
  await page.waitForFunction(
    (project) => window.fixtureReview.contentTabSync.hasConflict({ scope: 'project', id: project }),
    fixture.project.id,
    { timeout: 30000 }
  );
  const review = await app.evaluate(async ({ app }) =>
    process.mainModule
      .require(app.getAppPath() + '/desktop/main.cjs')
      .getService()
      .reviewUpdateWindows()
  );
  const windowRow = review.find((row) => row.conflicts.some((c) => c.scopeId === fixture.project.id));
  assert.ok(windowRow, 'owner returned the originating project and window');
  assert.doesNotMatch(JSON.stringify(review), /saved-browser-decision|pending-browser-decision/);
  const conflict = windowRow.conflicts.find((c) => c.scopeId === fixture.project.id);
  const original = (await readOwner()).tabs.find((t) => t.id === conflict.tabId);
  assert.equal(original.url, saved);
  const nativeBefore = (await page.evaluate(() => window.desktop.browser({ action: 'list' }))).find((tab) => tab.id === native);
  const pendingHistory = normalizeContentTabHistory(nativeBefore.history);
  assert.ok(pendingEntryId && pendingHistory.entries.length > 1);
  const choice = {
    jobId: randomUUID(),
    jobRevision: 7,
    scope: 'project',
    scopeId: fixture.project.id,
    scopeRevision: conflict.scopeRevision,
    reviewDigest: conflict.reviewDigest,
    decision: 'preserve-both',
    operationId: randomUUID()
  };
  const decide = () =>
    app.evaluate(
      async ({ app }, { windowId, choice }) =>
        process.mainModule
          .require(app.getAppPath() + '/desktop/main.cjs')
          .getService()
          .decideUpdateConflict(windowId, choice),
      { windowId: windowRow.windowId, choice }
    );
  const receipt = await decide();
  assert.equal(receipt.copies, 2);
  assert.deepEqual(await decide(), receipt);
  await page.evaluate(() => window.fixtureReview.saveWorkspace());
  const copies = (tab) => tab.id.startsWith('history-copy:' + choice.operationId);
  const verify = (rows) => {
    assert.deepEqual(rows.find((t) => t.id === original.id).history, original.history);
    const recovered = rows.filter(copies);
    const savedHistory = normalizeContentTabHistory(original.history);
    const savedCopy = normalizeContentTabHistory(recovered.find((t) => t.url === saved).history);
    const pendingCopy = normalizeContentTabHistory(recovered.find((t) => t.url === pending).history);
    assert.deepEqual(savedCopy.entries, savedHistory.entries);
    assert.equal(savedCopy.currentEntryId, savedHistory.currentEntryId);
    assert.deepEqual(pendingCopy.entries, pendingHistory.entries);
    assert.equal(pendingCopy.currentEntryId, pendingEntryId);
    assert.deepEqual(
      rows
        .filter(copies)
        .map((t) => t.url)
        .sort(),
      [saved, pending].sort()
    );
    assert.ok(
      rows.filter(copies).every((t) => (t.profileId || 'default') === (original.profileId || 'default'))
    );
  };
  verify((await readOwner()).tabs);
  const placement = await page.evaluate(async () => window.desktop.browser({ action: 'list' }));
  for (const url of [saved, pending])
    assert.ok(placement.some((t) => t.url === url && t.parentId === fixture.parentId && !t.loaded));
  await close();
  app = await launch();
  const reopened = await app.firstWindow();
  await reopened.locator('#topbar-home').waitFor();
  verify((await readOwner()).tabs);
  console.log(
    'PASS project history conflict, redacted review, scoped unloaded copies, stable retry and cold owner reopen'
  );
} finally {
  await close();
  await fixture.cleanup();
}
