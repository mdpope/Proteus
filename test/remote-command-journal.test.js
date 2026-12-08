import {assertPrivate} from './helpers/permissions.js';
import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { RemoteCommandStore } from '../src/services/remote/remote-command-store.js';
import { RemoteCommandJournal } from '../src/services/remote/remote-command-journal.js';
import { RemoteHost } from '../src/services/remote/remote.js';
import { withChatStartBoundary } from '../src/services/chats/new-chat-context.js';

const now = () => new Date().toISOString();
const homeCleanups = new Map();
function home(t) {
  const dir = privateTemporaryDirectory(path.join(os.tmpdir(), 'proteus-journal-')), closers = [];
  homeCleanups.set(dir, closers);
  t.after(async () => { for (const close of closers) await close(); fs.rmSync(dir, { recursive: true, force: true }); homeCleanups.delete(dir); });
  return dir;
}
function closeBeforeRemove(dir, close) { homeCleanups.get(dir).push(close); }
function trackedJournal(dir) {
  const journal = new RemoteCommandJournal(dir); closeBeforeRemove(dir, () => journal.close()); return journal;
}
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function host(t, dir) {
  const engine = new EventEmitter(); const remote = new RemoteHost({ home: dir, engine, attachments: { base: dir } });
  const device = { id: 'synthetic-device', resourceAccess: true, documentAccess: true }; remote.config.devices.push(device);
  const peer = { device }; closeBeforeRemove(dir, () => remote.close());
  return { remote, peer, message: { id: randomUUID(), method: 'context.mode', args: { mode: 'manual' }, issuedAt: now() } };
}

test('legacy migration is atomic, preserves bytes/unknown fields and never reimports stale JSON', async t => {
  const dir = home(t), file = path.join(dir, 'remote-commands.json'), at = Date.now();
  const legacy = { old: { digest: 'd', result: { text: 'synthetic' }, at, extension: { version: 2 } }, uncertain: { digest: 'u', pending: true, at: at - 48 * 3600_000 } };
  const bytes = JSON.stringify(legacy, null, 2); fs.writeFileSync(file, bytes);
  let journal = trackedJournal(dir); await journal.ready;
  assert.deepEqual((await journal.claim('old', 'd', 'expired')).previous, legacy.old);
  await journal.claim('new', 'n', now()); await journal.complete('new', 'n', { result: { ok: true } }); await journal.close();
  assert.equal(fs.readFileSync(file, 'utf8'), bytes);
  journal = trackedJournal(dir); await journal.ready;
  assert.deepEqual((await journal.claim('new', 'n', 'expired')).previous.result, { ok: true });
  assert.equal((await journal.claim('uncertain', 'u', 'expired')).previous.pending, true);
  assert.equal((await journal.diagnostics()).records, 3);
  for (const suffix of ['', '-wal', '-shm']) assertPrivate(path.join(dir, 'remote-commands.sqlite' + suffix),0o600);
  await journal.close();
});

test('invalid migration rolls back all entries and can retry safely after legacy repair', t => {
  const dir = home(t), file = path.join(dir, 'remote-commands.json');
  fs.writeFileSync(file, JSON.stringify({ valid: { digest: 'd', at: Date.now(), result: 1 }, invalid: { result: 2 } }));
  assert.throws(() => new RemoteCommandStore(dir), /Invalid legacy/);
  fs.writeFileSync(file, JSON.stringify({ valid: { digest: 'd', at: Date.now(), result: 1 } }));
  const store = new RemoteCommandStore(dir); assert.equal(store.diagnostics().records, 1); store.close();
});

test('byte and count admission preserve full 24h retry results and indefinitely uncertain claims', t => {
  const dir = home(t), store = new RemoteCommandStore(dir, { maxRecords: 3, maxBytes: 1024 }); closeBeforeRemove(dir, () => store.close());
  const at = Date.now(); store.claim('pending', 'p', new Date(at).toISOString(), at);
  store.claim('large', 'l', new Date(at).toISOString(), at); store.complete('large', 'l', { result: 'x'.repeat(2048) }, at);
  assert.ok(store.diagnostics().bytes > 1024);
  assert.throws(() => store.claim('blocked', 'b', new Date(at).toISOString(), at), /history is busy/);
  assert.equal(store.claim('large', 'l', 'expired', at + 23 * 3600_000).previous.result.length, 2048);
  const later = at + 25 * 3600_000;
  store.claim('after-expiry', 'a', new Date(later).toISOString(), later);
  assert.equal(store.diagnostics().records, 2);
  assert.equal(store.claim('pending', 'p', 'expired', later).previous.pending, true);
  assert.throws(() => store.claim('pending', 'changed', 'expired', later), /already used/);
  assert.throws(() => store.claim('stale', 's', new Date(later - 300001).toISOString(), later), /expired/);
  assert.throws(() => store.claim('future', 'f', new Date(later + 300001).toISOString(), later), /expired/);
});

test('count budget refuses protected receipts instead of compacting them after ten minutes', t => {
  const dir = home(t), store = new RemoteCommandStore(dir, { maxRecords: 1 }); closeBeforeRemove(dir, () => store.close());
  const at = Date.now(); store.claim('k', 'd', new Date(at).toISOString(), at); store.complete('k', 'd', { result: 1 }, at);
  const later = at + 660000;
  assert.throws(() => store.claim('n', 'd', new Date(later).toISOString(), later), /history is busy/);
  assert.equal(store.claim('k', 'd', 'expired', later).previous.result, 1);
});

test('transaction write failure retains the durable claim and rolls back counters', t => {
  const dir = home(t), store = new RemoteCommandStore(dir); store.claim('k', 'd', now());
  store.db.exec("CREATE TRIGGER synthetic_failure BEFORE UPDATE ON receipts BEGIN SELECT RAISE(ABORT,'synthetic disk failure'); END;");
  assert.throws(() => store.complete('k', 'd', { result: 2 }), /synthetic disk/);
  assert.equal(store.diagnostics().pending, 1); store.close();
  const restarted = new RemoteCommandStore(dir); closeBeforeRemove(dir, () => restarted.close());
  assert.equal(restarted.claim('k', 'd', 'expired').previous.pending, true);
});

test('concurrent duplicates share one durable claim/effect, mismatches reject, and errors replay', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir), gate = deferred(), entered = deferred(); let effects = 0;
  remote.execute = async () => { effects++; entered.resolve(); await gate.promise; return { ok: true }; };
  const first = remote.command(peer, message), duplicate = remote.command(peer, message); await entered.promise;
  await assert.rejects(remote.command(peer, { ...message, args: { mode: 'other' } }), /already used/);
  gate.resolve(); assert.deepEqual(await first, await duplicate); assert.equal(effects, 1);
  assert.deepEqual(await remote.command(peer, { ...message, issuedAt: 'expired' }), { ok: true });
  remote.execute = async () => { effects++; throw new Error('synthetic execution failure'); };
  const failed = { ...message, id: randomUUID() };
  await assert.rejects(remote.command(peer, failed), /synthetic execution/);
  await assert.rejects(remote.command(peer, failed), /synthetic execution/); assert.equal(effects, 2);
  const diagnostics = await remote.commandDiagnostics(); assert.equal(diagnostics.records, 2); assert.equal(diagnostics.methods['context.mode'], 6);
  assert.equal(Object.hasOwn(remote, 'ledger'), false);
});

test('New Chat receipt recovery distinguishes durable legacy, pre-create and uncertain outcomes', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir);
  const otherPeer = { device: { id: 'other-synthetic-device' } };
  remote.config.devices.push(otherPeer.device);
  const start = { ...message, method: 'chat.start', args: { provider: 'rehearsal' } };
  const status = (requestId, caller = peer) => remote.command(caller, { method: 'chat.start.status', args: { requestId } });
  const staleMessage = 'Instructions changed. Refresh context before starting: Shared instructions';
  const writeReceipt = async (method, outcome) => {
    const id = randomUUID(), key = `${peer.device.id}:${id}`;
    await remote.commandJournal.claim(key, 'synthetic-digest', now(), method);
    if (outcome) await remote.commandJournal.complete(key, 'synthetic-digest', outcome);
    return id;
  };
  const legacy = await writeReceipt('chat.start', { error: staleMessage });
  assert.deepEqual(await status(legacy), { status: 'context-stale', sourceName: 'Shared instructions' });
  assert.deepEqual(await status(legacy, otherPeer), { status: 'unknown' });
  assert.deepEqual(await status(await writeReceipt('schedule.save', { error: staleMessage })), { status: 'unknown' });
  assert.deepEqual(await status(await writeReceipt('chat.start')), { status: 'unknown' });

  const execute = remote.execute.bind(remote);
  let effects = 0;
  remote.execute = (caller, method, args) => method === 'chat.start' ? withChatStartBoundary(beginCreate => {
    if (args.provider === 'invalid') throw Error('Choose a provider.');
    beginCreate(); effects++;
    throw Error(staleMessage);
  }) : execute(caller, method, args);
  const rejected = { ...start, id: randomUUID(), args: { provider: 'invalid' } };
  await assert.rejects(remote.command(peer, rejected), { code: 'CHAT_START_REJECTED' });
  assert.deepEqual(await status(rejected.id), { status: 'rejected', message: 'Choose a provider.' });
  for (let retry = 0; retry < 2; retry++) {
    await assert.rejects(remote.command(peer, start), error => error.message === staleMessage && !error.code);
    assert.deepEqual(await status(start.id), { status: 'unknown' });
  }
  assert.equal(effects, 1);
});

test('paired New Chat refresh returns only the scoped source picker metadata', async t => {
  const { remote, peer } = host(t, home(t));
  remote.service.refreshNewChatContext = async (args, options) => {
    assert.deepEqual(options, { paired: true });
    assert.deepEqual(args, { workspaceId: 'default', selectedIds: ['selected'] });
    return { workspaceId: 'default', refreshed: true, issues: [], catalog: {
      workspaceId: 'default', defaultWorkspaceId: 'default', file: '/PRIVATE_FILE',
      workspaces: [{ id: 'default', cwd: '/visible', defaults: {}, approvals: { private: '/PRIVATE_APPROVAL' } }, { id: 'unscoped', cwd: '/PRIVATE_WORKSPACE' }],
      errors: [{ path: '/PRIVATE_ROOT', message: 'PRIVATE_ERROR' }], rootStatus: { '/PRIVATE_SCAN_ROOT': {} },
      entries: [{ id: 'selected', kind: 'mcp', path: '/visible/.mcp.json', hash: 'updated-hash', content: 'PRIVATE_CONTENT', definition: { env: { TOKEN: 'PRIVATE_ENV' } } }],
    } };
  };
  const result = await remote.command(peer, { method: 'chat.context.refresh', args: {
    workspaceId: 'default', selectedIds: ['selected'], workspace: { cwd: '/PRIVATE_WORKSPACE' }, relatedRoots: ['/PRIVATE_ROOT'], scanRoots: ['/PRIVATE_ROOT'],
  } });
  assert.deepEqual(result.catalog.workspaces, [{ id: 'default', cwd: '/visible', defaults: {} }]);
  assert.deepEqual(result.catalog.entries, [{ id: 'selected', kind: 'mcp', path: '/visible/.mcp.json', hash: 'updated-hash' }]);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_/);
});

test('worker crash after an effect leaves uncertain receipt on restart and never reexecutes', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir), entered = deferred(), gate = deferred(); let effects = 0;
  remote.execute = async () => { effects++; entered.resolve(); await gate.promise; return { done: true }; };
  const task = remote.command(peer, message); await entered.promise; await remote.commandJournal.worker.terminate(); gate.resolve();
  await assert.rejects(task, /outcome is uncertain/); await remote.close();
  const next = host(t, dir); next.remote.execute = async () => { effects++; };
  await assert.rejects(next.remote.command(next.peer, message), /previous command outcome is uncertain/); assert.equal(effects, 1);
});

test('result serialization failure leaves uncertain claim instead of storing a false execution error', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir); let effects = 0;
  remote.execute = async () => { effects++; return { unsupported: () => true }; };
  await assert.rejects(remote.command(peer, message), /outcome is uncertain/);
  await assert.rejects(remote.command(peer, message), /previous command outcome is uncertain/); assert.equal(effects, 1);
  assert.equal((await remote.commandJournal.diagnostics()).pending, 1);
});

test('journal initialization failure prevents effects and read-only commands continue', async t => {
  const dir = home(t); fs.writeFileSync(path.join(dir, 'remote-commands.json'), '{broken');
  const { remote, peer, message } = host(t, dir); let effects = 0; remote.execute = async () => { effects++; return {}; };
  await assert.rejects(remote.command(peer, message)); assert.equal(effects, 0);
  assert.deepEqual(await remote.command(peer, { method: 'sync', args: {} }), {}); assert.equal(effects, 1);
});

test('permission revocation while claim or replay is pending blocks effect/result', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir); message.method = 'tabs.mutate'; message.args = { operations: [{ type: 'open', tab: { type: 'document', id: 'document:synthetic' } }] };
  const original = remote.commandJournal.claim.bind(remote.commandJournal), entered = deferred(), gate = deferred(); let effects = 0;
  remote.commandJournal.claim = async (...args) => { const result = await original(...args); entered.resolve(); await gate.promise; return result; };
  remote.execute = async () => { effects++; return { tabs: [] }; };
  const task = remote.command(peer, message); await entered.promise; peer.device.documentAccess = false; gate.resolve();
  await assert.rejects(task, /not enabled/); assert.equal(effects, 0);
  peer.device.documentAccess = true; remote.commandJournal.claim = original;
  await assert.rejects(remote.command(peer, message), /uncertain/);
});

test('revocation during an executing resource command blocks both concurrent replies and later replay', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir); message.method = 'resources.action';
  const entered = deferred(), gate = deferred(); remote.execute = async () => { entered.resolve(); await gate.promise; return { private: 'synthetic' }; };
  const first = remote.command(peer, message), second = remote.command(peer, message); await entered.promise;
  peer.device.resourceAccess = false; gate.resolve();
  await assert.rejects(first, /not enabled/); await assert.rejects(second, /not enabled/);
  await assert.rejects(remote.command(peer, message), /not enabled/);
  assert.equal((await remote.commandJournal.diagnostics()).pending, 0);
});

test('graceful close drains an active completion before closing worker and rejects fresh mutations', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir), entered = deferred(), gate = deferred();
  remote.execute = async () => { entered.resolve(); await gate.promise; return { ok: true }; };
  const task = remote.command(peer, message); await entered.promise; const closing = remote.close();
  await assert.rejects(remote.command(peer, { ...message, id: randomUUID() }), /closing/);
  gate.resolve(); await task; await closing;
  const restarted = trackedJournal(dir); assert.deepEqual((await restarted.claim(`${peer.device.id}:${message.id}`, (await import('node:crypto')).createHash('sha256').update(JSON.stringify(['context.mode', { mode: 'manual' }])).digest('hex'), 'expired')).previous.result, { ok: true }); await restarted.close();
});

test('committed write counters distinguish incremental updates from migration/replay and failed writes', t => {
  const dir = home(t); fs.writeFileSync(path.join(dir, 'remote-commands.json'), JSON.stringify({ migrated: { digest: 'm', result: 'x'.repeat(1024 * 1024), at: Date.now() } }));
  const store = new RemoteCommandStore(dir); closeBeforeRemove(dir, () => store.close());
  store.claim('migrated', 'm', 'expired'); store.claim('new', 'n', now()); store.complete('new', 'n', { result: { ok: true } });
  store.claim('new', 'n', 'expired');
  const metrics = store.diagnostics(); assert.equal(metrics.migrationRecords, 1); assert.ok(metrics.migrationBytes > 1024 * 1024);
  assert.equal(metrics.claimWrites, 1); assert.equal(metrics.resultWrites, 1); assert.ok(metrics.payloadBytesWritten < 1024);
});

test('streamed legacy import handles chunk-boundary unicode, escaped delimiters, nesting and trailing corruption', t => {
  const dir = home(t), file = path.join(dir, 'remote-commands.json');
  const record = { digest: 'd', at: Date.now(), result: { nested: [{ value: '\\"{},[]🙂é'.repeat(12000) }], optional: null } };
  fs.writeFileSync(file, JSON.stringify({ 'escaped:"🙂': record }));
  let store = new RemoteCommandStore(dir); assert.deepEqual(store.claim('escaped:"🙂', 'd', 'expired').previous, record); store.close();
  const invalidDir = home(t); fs.writeFileSync(path.join(invalidDir, 'remote-commands.json'), JSON.stringify({ k: record }) + ' broken');
  assert.throws(() => new RemoteCommandStore(invalidDir), /trailing data/);
  fs.writeFileSync(path.join(invalidDir, 'remote-commands.json'), '{}'); store = new RemoteCommandStore(invalidDir); assert.equal(store.diagnostics().records, 0); store.close();
});

test('corrupt SQLite fails closed despite valid legacy backup', async t => {
  const dir = home(t); fs.writeFileSync(path.join(dir, 'remote-commands.sqlite'), 'synthetic corrupt database');
  fs.writeFileSync(path.join(dir, 'remote-commands.json'), '{}'); const { remote, peer, message } = host(t, dir); let effects = 0;
  remote.execute = async () => { effects++; }; await assert.rejects(remote.command(peer, message)); assert.equal(effects, 0);
});

test('failed claim write prevents external effects', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir); let effects = 0;
  remote.commandJournal.claim = async () => { throw new Error('synthetic write failure'); };
  remote.execute = async () => { effects++; }; await assert.rejects(remote.command(peer, message), /write failure/); assert.equal(effects, 0);
});

test('interrupted streaming migration rolls back and reimports every receipt exactly once', async t => {
  const dir = home(t), count = 2500, payload = 'synthetic'.repeat(512), at = Date.now();
  fs.writeFileSync(path.join(dir, 'remote-commands.json'), JSON.stringify(Object.fromEntries(Array.from({ length: count }, (_, i) => ['legacy:' + i, { digest: 'd', at, result: payload }]))));
  const first = trackedJournal(dir); let finished = false; first.ready.then(() => { finished = true; }, () => {});
  const wal = path.join(dir, 'remote-commands.sqlite-wal'), deadline = Date.now() + 10000;
  let spilled = false;
  while (Date.now() < deadline && !finished) {
    try { if (fs.statSync(wal).size > 4 * 1024 * 1024) { spilled = true; break; } } catch { /* Worker is starting. */ }
    await new Promise(resolve => setTimeout(resolve, 2));
  }
  assert.equal(spilled, true, 'migration must spill an uncommitted transaction before interruption');
  await first.worker.terminate(); await assert.rejects(first.ready); await first.close();
  const restarted = trackedJournal(dir); await restarted.ready;
  assert.equal((await restarted.diagnostics()).records, count);
  assert.equal((await restarted.claim('legacy:' + (count - 1), 'd', 'expired')).previous.result, payload);
  await restarted.close();
});

test('revocation during asynchronous replay prevents a protected saved result', async t => {
  const dir = home(t), { remote, peer, message } = host(t, dir); message.method = 'resources.action';
  remote.execute = async () => ({ private: 'synthetic' }); await remote.command(peer, message);
  const original = remote.commandJournal.claim.bind(remote.commandJournal), entered = deferred(), gate = deferred();
  remote.commandJournal.claim = async (...args) => { const result = await original(...args); entered.resolve(); await gate.promise; return result; };
  const replay = remote.command(peer, message); await entered.promise; peer.device.resourceAccess = false; gate.resolve();
  await assert.rejects(replay, /not enabled/);
});

test('journal diagnostics attribute bytes without returning keys or result contents',async t=>{
 const dir=home(t),store=new RemoteCommandStore(dir);closeBeforeRemove(dir,()=>store.close());
 const at=Date.now();store.claim('private-key','digest',new Date(at).toISOString(),at,'tabs.mutate');
 store.complete('private-key','digest',{result:{secret:'private-result'}},at);
 const d=store.diagnostics();assert.equal(d.byMethod[0].method,'tabs.mutate');assert.equal(d.byMethod[0].bytes,d.bytes);
 assert.equal(d.nextExpiryAt,new Date(at+store.limits.retentionMs).toISOString());
 assert.ok(!JSON.stringify(d).includes('private-key'));assert.ok(!JSON.stringify(d).includes('private-result'));
});

test('large outcomes compact without losing replay and older readers fail closed',async t=>{
 const dir=home(t),store=new RemoteCommandStore(dir,{maxBytes:200000});
 const at=Date.now(),result={tabs:[{history:'saved-history'.repeat(30000)}],unknown:{extension:true}};
 store.claim('large','d',new Date(at).toISOString(),at,'tabs.mutate');store.complete('large','d',{result},at);
 assert.deepEqual(store.claim('large','d','expired').previous.result,result);assert.deepEqual(store.lookup('large').result,result);
 assert.ok(store.diagnostics().bytes<10000);
 const stub=JSON.parse(store.db.prepare('SELECT payload FROM receipts WHERE key=?').get('large').payload);assert.equal(stub.pending,true);
 store.close();const reopened=new RemoteCommandStore(dir);closeBeforeRemove(dir,()=>reopened.close());assert.deepEqual(reopened.lookup('large').result,result);
 reopened.db.prepare('UPDATE receipt_encoding SET hash=?').run('wrong');assert.throws(()=>reopened.lookup('large'),/integrity/);
});

test('existing large receipts compact atomically while unresolved receipts and original fields remain intact',async t=>{
 const dir=home(t),at=Date.now(),record={digest:'d',at,result:{text:'original'.repeat(20000)},extension:{future:true}};
 let store=new RemoteCommandStore(dir);
 const bytes=store.encode('legacy',record);store.insert.run('legacy','d',0,at,bytes.payload,bytes.bytes);
 store.claim('pending','p',new Date(at).toISOString(),at);store.close();
 store=new RemoteCommandStore(dir);closeBeforeRemove(dir,()=>store.close());
 assert.deepEqual(store.lookup('legacy'),record);assert.equal(store.lookup('pending').pending,true);
 assert.equal(store.diagnostics().pending,1);assert.ok(store.diagnostics().bytes<10000);
});


test('sub-64KiB completed snapshots recover capacity losslessly while pending claims stay protected',t=>{
 const dir=home(t),at=Date.now(),limits={maxBytes:260000};let store=new RemoteCommandStore(dir,limits);
 const records=[];
 for(let i=0;i<8;i++){
  const record={digest:'d'+i,at:at+i,issuedAt:new Date(at).toISOString(),result:{revision:i,tabs:Array.from({length:100},(_,n)=>({id:'tab-'+n,title:'Synthetic retained descriptor',history:['https://example.invalid/'+n+'/'.repeat(300)]}))},extension:{keep:true}};
  const encoded=store.encode('saved-'+i,record);assert.ok(encoded.bytes>4096&&encoded.bytes<65536);
  store.insert.run('saved-'+i,record.digest,0,record.at,encoded.payload,encoded.bytes);records.push(record);
 }
 const pending={digest:'p',pending:true,at:at-48*3600000,issuedAt:new Date(at).toISOString()};const encoded=store.encode('pending',pending);store.insert.run('pending','p',1,pending.at,encoded.payload,encoded.bytes);
 assert.equal(store.diagnostics().overBudget,true);store.close();
 store=new RemoteCommandStore(dir,limits);closeBeforeRemove(dir,()=>store.close());
 assert.equal(store.diagnostics().records,9);assert.equal(store.diagnostics().pending,1);assert.equal(store.diagnostics().overBudget,false);
 records.forEach((record,i)=>assert.deepEqual(store.claim('saved-'+i,record.digest,'expired').previous,record));
 assert.deepEqual(store.lookup('pending'),pending);assert.equal(store.claim('next','next',new Date(at).toISOString(),at,'chat.send').claimed,true);
});

test('tab traffic cannot consume chat delivery or recovery capacity and replay survives restart',t=>{
 const dir=home(t),limits={maxRecords:32,maxBytes:1024*1024};let store=new RemoteCommandStore(dir,limits);
 for(let i=0;i<28;i++){store.claim('tab'+i,'d'+i,now(),undefined,'tabs.mutate');store.complete('tab'+i,'d'+i,{result:{revision:i}});}
 assert.throws(()=>store.claim('blocked','b',now(),undefined,'tabs.mutate'),{code:'JOURNAL_BUSY'});
 assert.equal(store.claim('send','s',now(),undefined,'chat.send').claimed,true);
 store.complete('send','s',{result:{messageId:'one-send'}});
 assert.equal(store.claim('start','n',now(),undefined,'chat.start').claimed,true);
 assert.throws(()=>store.claim('reply','r',now(),undefined,'chat.reply'),{code:'JOURNAL_BUSY'});
 assert.equal(store.claim('update','u',now(),undefined,'update.start').claimed,true);
 store.complete('update','u',{result:{runId:'one-update'}});
 assert.equal(store.claim('cancel','c',now(),undefined,'chat.cancel').claimed,true);
 assert.throws(()=>store.claim('full','f',now(),undefined,'update.start'),{code:'JOURNAL_BUSY'});
 store.close();store=new RemoteCommandStore(dir,limits);closeBeforeRemove(dir,()=>store.close());
 assert.deepEqual(store.claim('update','u','expired',undefined,'update.start').previous.result,{runId:'one-update'});
 assert.deepEqual(store.claim('tab0','d0','expired',undefined,'tabs.mutate').previous.result,{revision:0});
 assert.deepEqual(store.claim('send','s','expired',undefined,'chat.send').previous.result,{messageId:'one-send'});
 assert.equal(store.lookup('cancel').pending,true);assert.equal(store.diagnostics().records,32);
 assert.equal(store.diagnostics().ordinaryAdmission.reservedRecords,4);
});

test('byte reserve admits recovery without deleting protected results',t=>{
 const dir=home(t),store=new RemoteCommandStore(dir,{maxBytes:16000});closeBeforeRemove(dir,()=>store.close());
 const record={digest:'bulk',at:Date.now(),result:''},empty=store.encode('bulk',record);
 record.result='x'.repeat(13999-empty.bytes);const encoded=store.encode('bulk',record);
 store.insert.run('bulk','bulk',0,record.at,encoded.payload,encoded.bytes);
 assert.throws(()=>store.claim('ordinary','o',now(),undefined,'tabs.mutate'),{code:'JOURNAL_BUSY'});
 assert.equal(store.claim('answer','a',now(),undefined,'chat.answer-question').claimed,true);
 assert.equal(store.claim('repair','r',now(),undefined,'chat.recover').claimed,true);
 assert.deepEqual(store.lookup('bulk'),record);
});

test('chat photo upload and send can complete while ordinary journal capacity is full',t=>{
 const dir=home(t),store=new RemoteCommandStore(dir,{maxRecords:96,maxBytes:1024*1024});closeBeforeRemove(dir,()=>store.close());
 for(let i=0;i<84;i++){
  store.claim('tab'+i,'d'+i,now(),undefined,'tabs.mutate');
  store.complete('tab'+i,'d'+i,{result:{revision:i}});
 }
 assert.throws(()=>store.claim('blocked','b',now(),undefined,'tabs.mutate'),{code:'JOURNAL_BUSY'});
 const methods=['chat.attachments.begin','chat.attachments.chunk','chat.attachments.finish','chat.attachments.authorize','chat.send'];
 for(const method of methods){
  assert.equal(store.claim(method,method,now(),undefined,method).claimed,true);
  store.complete(method,method,{result:{accepted:true}});
  assert.deepEqual(store.claim(method,method,'expired',undefined,method).previous.result,{accepted:true});
 }
 assert.equal(store.claim('other-send','s',now(),undefined,'chat.send').claimed,true);
 assert.throws(()=>store.claim('another-upload','u',now(),undefined,'chat.attachments.begin'),{code:'JOURNAL_BUSY'});
 assert.equal(store.claim('recover','r',now(),undefined,'chat.recover').claimed,true);
 assert.equal(store.diagnostics().pending,2);
});

test('owner classifies update starts, not caller priority hints',async()=>{
 const {journalMethod,journalAdmissionLimits}=await import('../src/services/remote/command-journal-policy.js');
 assert.equal(journalMethod('chat.start',{purpose:'update'}),'update.start');
 assert.equal(journalMethod('chat.start',{purpose:'build',priority:'update'}),'chat.start');
 assert.equal(journalMethod('tabs.mutate',{purpose:'update'}),'tabs.mutate');
 const {commandJournalLimits}=await import('../src/services/remote/remote-command-store.js');
 assert.equal(journalAdmissionLimits(commandJournalLimits,'tabs.mutate').maxRecords,9744);
 assert.equal(journalAdmissionLimits(commandJournalLimits,'tabs.mutate').maxBytes,480*1024*1024);
 assert.equal(journalAdmissionLimits(commandJournalLimits,'chat.send').maxRecords,10000);
});
