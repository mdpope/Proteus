import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTabSynchronizer } from '../public/models/content-tab-sync.js';
import { RemoteHost } from '../src/services/remote/remote.js';
import {
  updateNavigationReview,
  controllerNavigationReview
} from '../src/services/updates/navigation-review.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function fixture({ sameDestination = false } = {}) {
  const scope = { scope: 'project', id: 'project-id' },
    index = JSON.stringify(['', scope.scope, scope.id]);
  const first = { id: 'first', title: 'First', url: 'https://example.test/owner-private' };
  const later = { id: 'later', title: 'Later', url: sameDestination ? first.url : 'https://example.test/local-private' };
  const owner = {
    id: 'browser-id',
    type: 'browser',
    title: first.title,
    url: first.url,
    profileId: randomUUID(),
    history: { entries: [first], index: 0, currentEntryId: first.id, revision: 1 }
  };
  const operation = {
    action: 'browser-navigate',
    tabId: owner.id,
    entryId: later.id,
    url: later.url,
    title: later.title,
    operationId: randomUUID(),
    visitedAt: new Date().toISOString(),
    baseRevision: 0
  };
  let local = [
    {
      ...owner,
      title: later.title,
      url: later.url,
      navigationPending: true,
      history: { entries: [first, later], index: 1, currentEntryId: later.id, revision: 1 }
    }
  ];
  let remote = { revision: 3, tabs: [owner] },
    interrupt = false,
    guard,
    remaining = [];
  const map = new Map([['proteus.navigation.pending:' + index, JSON.stringify([operation])]]);
  const storage = {
    getItem: (key) => map.get(key),
    setItem: (key, s) => map.set(key, s),
    removeItem: (key) => map.delete(key)
  };
  const options = {
    scopes: () => [scope],
    pendingStorage: storage,
    readLocal: async () => structuredClone(local),
    navigation: true,
    request: async (s, action, args) => {
      assert.deepEqual(s, scope);
      if (action === 'get') return structuredClone(remote);
      if (args.operations.some((op) => op.action.startsWith('browser-')))
        throw Object.assign(Error('Conflict on owner'), { code: 'NAVIGATION_CONFLICT' });
      if (args.navigationGuard) {
        guard = args.navigationGuard;
        assert.equal(args.expectedRevision, remote.revision);
        remote = {
          revision: remote.revision + 1,
          tabs: [...remote.tabs, ...args.operations.map((op) => op.tab)]
        };
        if (interrupt) {
          interrupt = false;
          throw Error('lost copy acknowledgement');
        }
      } else remaining.push(...args.operations);
      return structuredClone(remote);
    },
    apply: async (s, rows, _captured, flags = {}) => {
      if (flags.preservedNavigationIds?.includes(owner.id)) return;
      local = structuredClone(rows);
    }
  };
  return {
    scope,
    owner,
    later,
    map,
    options,
    remote: () => remote,
    selectLocalHistory(entries, index) {
      const entry = entries[index];
      local[0] = { ...local[0], url: entry.url, title: entry.title,
        history: { ...local[0].history, entries, index, currentEntryId: entry.id } };
    },
    remaining,
    interrupt: () => {
      interrupt = true;
    },
    guard: () => guard,
    mutateScope: () => remote.revision++
  };
}
test('unavailable update review identifies the scope and pending tab without exposing failure URLs',async()=>{
 const f=fixture(),original=f.options.request;
 f.options.scopeLabel=()=> 'General';
 f.options.request=async(scope,action,args)=>{if(action==='mutate')throw Error('Browser tab is closed or unavailable. https://private.test/secret');return original(scope,action,args);};
 const sync=createTabSynchronizer(f.options),review=await sync.reviewConflicts();
 assert.equal(review.unavailable.length,1);const issue=review.unavailable[0];
 assert.equal(issue.scopeName,'General');assert.equal(issue.reason,'browser-view-unavailable');
 assert.equal(issue.tabs[0].id,f.owner.id);assert.deepEqual(issue.tabs[0].operations,['browser-navigate']);
 assert.doesNotMatch(JSON.stringify(review),/private\.test|secret/);
});
test('a failed native apply identifies its tab even when the outbox is empty',async()=>{
 const scope={scope:'team',id:'team'},local=[{id:'tab',type:'browser',title:'Saved'}];
 const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>local,request:async()=>({revision:1,tabs:local}),apply:async()=>{throw Object.assign(Error('Browser tab is closed or unavailable.'),{tabSyncIssue:{id:'tab',operation:'apply-history'}});}});
 const review=await sync.reviewConflicts();assert.deepEqual(review.unavailable[0].tabs,[{id:'tab',title:'Saved',operations:['apply-history']}]);
});
test('explicit retry keeps the pending operation and repeats only its original receipt',async()=>{
 const f=fixture(),original=f.options.request,seen=[];let failing=true;
 f.options.request=async(scope,action,args,receipt)=>{
  if(action==='mutate'&&args.operations.some(op=>op.action.startsWith('browser-'))){seen.push(receipt.id);if(failing)throw Error('Temporary unavailable view');}
  return original(scope,action,args,receipt);
 };
 const sync=createTabSynchronizer(f.options);await sync.reviewConflicts();assert.equal(seen.length,1);
 failing=false;await sync.retrySync(f.scope);assert.equal(seen.length,2);assert.equal(seen[1],seen[0]);
 await assert.rejects(sync.retrySync({scope:'project',id:'different'}),/no longer open/);
});
test('update retry is scoped to the current job and owning window',async()=>{
 const job={id:randomUUID(),runId:randomUUID(),revision:4,phase:'prepared',file:'/synthetic/job.json'},windowId=randomUUID(),calls=[];
 const service={retryUpdateWindow:async(...args)=>calls.push(args),reviewUpdateWindows:async()=>[{windowId,conflicts:[],unavailable:[{scope:'project',scopeId:'general'}]}]};
 const controller={job:()=>job,owns:()=>true,service},value={action:'retry-navigation',id:job.id,expectedRevision:4,windowId,scope:'project',scopeId:'general'};
 assert.equal((await updateNavigationReview(controller,value,job.runId)).state,'unavailable');
 assert.deepEqual(calls,[[windowId,{scope:'project',scopeId:'general'}]]);
 await assert.rejects(updateNavigationReview(controller,{...value,expectedRevision:3},job.runId),/changed/);
 await assert.rejects(updateNavigationReview(controller,value,randomUUID()),/original/);
});
test('update navigation choices bind to a private window review and retire exactly the selected action', async () => {
  for (const decision of ['preserve-both', 'keep-saved', 'defer']) {
    const f = fixture(),
      sync = createTabSynchronizer(f.options),
      { conflicts, unavailable } = await sync.reviewConflicts();
    assert.equal(conflicts.length, 1);
    assert.deepEqual(unavailable, []);
    const review = conflicts[0];
    assert.equal(review.destinations, 2);
    assert.doesNotMatch(JSON.stringify(review), /example\.test/);
    const value = {
      ...review,
      jobId: randomUUID(),
      jobRevision: 7,
      decision,
      operationId: randomUUID()
    };
    if (decision === 'preserve-both') {
      f.interrupt();
      await assert.rejects(sync.decideConflict(f.scope, value), /lost copy/);
      assert.equal(f.remote().tabs.length, 3);
    }
    const result = await sync.decideConflict(f.scope, value);
    assert.deepEqual(await sync.decideConflict(f.scope, value), result);
    assert.doesNotMatch(JSON.stringify(result), /example\.test/);
    await assert.rejects(sync.decideConflict(f.scope, { ...value, jobRevision: 8 }), /belongs/);
    if (decision === 'defer') {
      assert.equal(sync.hasConflict(f.scope), true);
      assert.equal(f.remote().tabs.length, 1);
      continue;
    }
    assert.deepEqual(await sync.settle(), { settled: true, scopes: 1 });
    assert.deepEqual(f.remote().tabs[0], f.owner);
    const journal = JSON.parse(f.map.get('proteus.navigation.decision:' + value.operationId));
    assert.equal(journal.pending.url, f.later.url);
    assert.equal(journal.saved.url, f.owner.url);
    if (decision === 'preserve-both') {
      assert.deepEqual(
        f
          .remote()
          .tabs.slice(1)
          .map((row) => row.url),
        [f.owner.url, f.later.url]
      );
      assert.ok(f.remote().tabs.every((row) => row.profileId === f.owner.profileId));
      assert.deepEqual(f.remote().tabs[2].history.entries, [f.owner.history.entries[0], f.later]);
      assert.equal(f.remote().tabs[2].history.currentEntryId, f.later.id);
      assert.equal(f.guard().tabId, f.owner.id);
    } else assert.equal(f.remote().tabs.length, 1);
  }
});
test('preserve-both copies the reviewed entry and its full branch after Back, including a repeat visit to the saved URL', async () => {
  for (const sameDestination of [false, true]) {
    const f = fixture({ sameDestination });
    const first = f.owner.history.entries[0];
    f.selectLocalHistory([first, f.later], 0);
    const sync = createTabSynchronizer(f.options);
    const [review] = (await sync.reviewConflicts()).conflicts;
    const decision = { ...review, jobId: randomUUID(), jobRevision: 7, decision: 'preserve-both', operationId: randomUUID() };
    const result = await sync.decideConflict(f.scope, decision);
    assert.equal(result.copies, sameDestination ? 1 : 2);
    assert.deepEqual(f.remote().tabs[0], f.owner);
    assert.deepEqual(f.remote().tabs.at(-1).history, { entries: [first, f.later], index: 1, currentEntryId: f.later.id });
    assert.deepEqual(await sync.decideConflict(f.scope, decision), result);
  }
});
test('preserve-both retains the outbox if the reviewed entry is missing or a durable copy is incomplete', async () => {
  for (const missing of ['pending entry', 'copied history']) {
    const f = fixture(), first = f.owner.history.entries[0];
    if (missing === 'pending entry') f.selectLocalHistory([first, { ...f.later, id: 'different-visit' }], 1);
    const sync = createTabSynchronizer(f.options);
    const [review] = (await sync.reviewConflicts()).conflicts;
    const decision = { ...review, jobId: randomUUID(), jobRevision: 7, decision: 'preserve-both', operationId: randomUUID() };
    const pendingKey = [...f.map.keys()].find(key => key.startsWith('proteus.navigation.pending:'));
    const before = f.map.get(pendingKey);
    if (missing === 'copied history') {
      f.interrupt();
      await assert.rejects(sync.decideConflict(f.scope, decision), /lost copy/);
      f.remote().tabs.at(-1).history = { entries: [f.later], index: 0, currentEntryId: f.later.id };
    }
    await assert.rejects(sync.decideConflict(f.scope, decision), /full history|changed/);
    assert.equal(f.remote().tabs.length, missing === 'pending entry' ? 1 : 3);
    assert.deepEqual(f.remote().tabs[0], f.owner);
    assert.equal(f.map.get(pendingKey), before);
    assert.ok(sync.hasConflict(f.scope));
  }
});
test('only the reviewed tab’s captured navigation transfers to its verified copy', async () => {
  const f = fixture();
  const pendingKey = [...f.map.keys()].find((key) => key.startsWith('proteus.navigation.pending:'));
  const [firstAction] = JSON.parse(f.map.get(pendingKey));
  const last = { id: 'last', title: 'Last', url: 'https://example.test/last' };
  const followup = { ...firstAction, entryId: last.id, url: last.url, operationId: randomUUID() };
  const unrelated = { ...followup, tabId: 'another-tab', operationId: randomUUID() };
  const metadata = { action: 'open', updateOnly: true, tab: f.owner };
  f.map.set(pendingKey, JSON.stringify([firstAction, unrelated, followup, metadata]));
  f.selectLocalHistory([f.owner.history.entries[0], f.later, last], 2);
  const sync = createTabSynchronizer(f.options);
  const [review] = (await sync.reviewConflicts()).conflicts;
  assert.equal(review.pendingActions, 2);
  const decision = { ...review, jobId: randomUUID(), jobRevision: 7, decision: 'preserve-both', operationId: randomUUID() };
  f.interrupt();
  await assert.rejects(sync.decideConflict(f.scope, decision), /lost copy/);
  await sync.decideConflict(f.scope, decision);
  assert.deepEqual(JSON.parse(f.map.get(pendingKey)), [unrelated, metadata]);
  assert.deepEqual(f.remote().tabs[0], f.owner);
  const copy = f.remote().tabs.at(-1);
  assert.deepEqual(copy.history.entries, [f.owner.history.entries[0], f.later, last]);
  assert.equal(copy.history.currentEntryId, f.later.id);
});
test('changed scope revision retains the pending action and original tabs', async () => {
  const f = fixture(),
    sync = createTabSynchronizer(f.options),
    [review] = (await sync.reviewConflicts()).conflicts;
  f.mutateScope();
  await assert.rejects(
    sync.decideConflict(f.scope, { ...review, decision: 'keep-saved', operationId: randomUUID() }),
    /changed/
  );
  assert.equal(sync.hasConflict(f.scope), true);
  assert.equal(f.remote().tabs.length, 1);
});
test('chat approval is bound to the prepared job, stale choices are refused, verified receipts replay across restart', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proteus-review-'));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const f = fixture(),
    sync = createTabSynchronizer(f.options),
    chat = randomUUID(),
    windowId = randomUUID(),
    job = {
      id: randomUUID(),
      revision: 7,
      runId: chat,
      phase: 'prepared',
      file: path.join(dir, 'job.json')
    };
  let answer = 'deny',
    asked = 0,
    calls = 0,
    checkpoints = 0;
  const turn = { controller: new AbortController() },
    service = {
      engine: {
        getRun: () => ({}),
        running: new Map([[chat, turn]]),
        ask: async (_run, req) => {
          assert.equal(req.details.managedApprovalRequired, true);
          assert.doesNotMatch(req.question, /example\.test/);
          asked++;
          return answer;
        }
      },
      reviewUpdateWindows: async () => [{ windowId, ...(await sync.reviewConflicts()) }],
      prepareUpdateCheckpoint: async () => {
        checkpoints++;
        await sync.settle();
      },
      decideUpdateConflict: async (id, value) => {
        assert.equal(id, windowId);
        calls++;
        return sync.decideConflict(f.scope, value);
      }
    };
  const controller = { service, job: () => job, owns: () => true };
  const base = { id: job.id, expectedRevision: 7 };
  const observed = await updateNavigationReview(
    controller,
    { ...base, action: 'review-navigation' },
    chat
  );
  const v = {
    ...observed.windows[0].conflicts[0],
    ...base,
    operationId: randomUUID(),
    windowId,
    decision: 'preserve-both',
    action: 'decide-navigation'
  };
  await assert.rejects(updateNavigationReview(controller, v, randomUUID()), /original/);
  await assert.rejects(updateNavigationReview(controller, v, chat), /approval/);
  assert.equal(calls, 0);
  answer = 'approve';
  const receipt = await updateNavigationReview(controller, v, chat);
  assert.equal(asked, 2);
  assert.deepEqual(await updateNavigationReview({ ...controller }, v, chat), receipt);
  assert.equal(calls, 1);
  assert.equal(
    (await updateNavigationReview(controller, { ...base, action: 'review-navigation' }, chat)).state,
    'clear'
  );
  assert.equal(checkpoints, 1);
  job.revision = 8;
  await assert.rejects(
    updateNavigationReview(controller, { ...v, operationId: randomUUID() }, chat),
    /changed/
  );
});

test('only the originating enabled pairing can submit an approved controller decision and replay its receipt', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'proteus-controller-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const hostId = randomUUID(),
    peerId = randomUUID(),
    chat = randomUUID(),
    windowId = randomUUID(),
    f = fixture();
  const sync = createTabSynchronizer(f.options),
    peer = { device: { id: peerId } },
    route = Object.create(RemoteHost.prototype);
  const job = {
    id: randomUUID(),
    file: path.join(directory, 'job.json'),
    runId: randomUUID(),
    revision: 7,
    phase: 'prepared'
  };
  route.config = { devices: [{ id: peerId, updateReviewAccess: false }] };
  const session = { controllerDeviceId: peerId },
    engine = { getRun: () => ({ schedule: { updateSession: session } }) };
  const service = {
    engine,
    remote: { identity: () => ({ hostId }) },
    reviewUpdateWindows: async () => [{ windowId, ...(await sync.reviewConflicts()) }],
    prepareUpdateCheckpoint: () => sync.settle(),
    decideUpdateConflict: (_window, value) => sync.decideConflict(f.scope, value)
  };
  service.updates = { service, job: () => job, owns: () => true };
  route.service = service;
  let approved = false,
    questions = 0;
  const turn = { controller: new AbortController() },
    control = {
      peers: {
        request: (id, method, args) => {
          assert.equal(id, hostId);
          return route.execute(peer, method, args);
        }
      },
      engine: {
        running: new Map([[chat, turn]]),
        getRun: () => ({}),
        ask: async (_run, question) => {
          questions++;
          assert.equal(question.details.managedApprovalRequired, true);
          assert.doesNotMatch(JSON.stringify(question), /example\.test/);
          return approved ? 'approve' : 'deny';
        }
      }
    };
  const request = { id: job.id, expectedRevision: 7, hostId, action: 'review-navigation' };
  await assert.rejects(controllerNavigationReview(control, request, chat), /Enable review/);
  route.config.devices[0].updateReviewAccess = true;
  session.controllerDeviceId = randomUUID();
  await assert.rejects(controllerNavigationReview(control, request, chat), /did not initiate/);
  session.controllerDeviceId = peerId;
  const review = await controllerNavigationReview(control, request, chat);
  assert.doesNotMatch(JSON.stringify(review), /example\.test/);
  const value = {
    ...request,
    ...review.windows[0].conflicts[0],
    windowId,
    action: 'decide-navigation',
    decision: 'preserve-both',
    operationId: randomUUID()
  };
  await assert.rejects(controllerNavigationReview(control, value, chat), /approval/);
  assert.equal(f.remote().tabs.length, 1);
  approved = true;
  const receipt = await controllerNavigationReview(control, value, chat);
  assert.equal(receipt.copies, 2);
  assert.deepEqual(await controllerNavigationReview(control, value, chat), receipt);
  assert.equal(questions, 2);
  route.config.devices[0].updateReviewAccess = false;
  await assert.rejects(controllerNavigationReview(control, value, chat), /Enable review/);
});
