import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { privateTemporaryDirectory } from '../src/shared/private-paths.cjs';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  prepareTransfer,
  prepareOwnerReceive,
  ReleaseTransfers,
  exportTransfer,
  receivedSource
} from '../src/services/updates/release-transfer.js';
import { activateSource, packSource } from '../src/services/updates/source-checkout.js';
import { pinSourceArchive, importSourceArchive } from '../scripts/release-source-import.mjs';
import { c as tar } from 'tar';
const sha = (b) => createHash('sha256').update(b).digest('hex');
async function fixture(t) {
  const root = privateTemporaryDirectory(path.join(os.tmpdir(), 'proteus-rel-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const builder = path.join(root, 'builder'),
    control = path.join(root, 'control');
  await Promise.all([fs.mkdir(builder, { mode: 0o700 }), fs.mkdir(control, { mode: 0o700 })]);
  return {
    root,
    a: path.join(control, 'releases'),
    b: path.join(builder, 'releases'),
    host: randomUUID(),
    device: randomUUID()
  };
}
test('owner prepares a pinned receive ticket using an authorized unique pairing', async t => {
  const {a,device}=await fixture(t),store=new ReleaseTransfers(a),pin={transferId:randomUUID(),version:'0.2.50',sourceCommit:'a'.repeat(40),kind:'source-bundle',bytes:3,sha256:sha(Buffer.from('abc'))};
  const devices=[{id:device,name:'Controller',releaseAccess:true}];
  const result=await prepareOwnerReceive(store,devices,{peerName:'Controller',pin});
  assert.equal(result.peer.id,device);assert.equal(result.offset,0);assert.equal(result.direction,'receive');
  assert.deepEqual(await prepareOwnerReceive(store,devices,{peerId:device,pin}),result);
  await assert.rejects(prepareOwnerReceive(store,[...devices,{id:randomUUID(),name:'Controller',releaseAccess:true}],{peerName:'Controller',pin}),/uniquely/);
  await assert.rejects(prepareOwnerReceive(store,[{...devices[0],releaseAccess:false}],{peerId:device,pin}),/Enable release/);
  await assert.rejects(prepareOwnerReceive(store,devices,{peerId:device,pin:{...pin,bytes:4}}),/different binding/);
});
test('one authenticated connection pushes source and pulls native bytes, resuming an uncertain acknowledgement', async (t) => {
  const { root, a, b, host, device } = await fixture(t);
  const intervals = [];
  const left = new ReleaseTransfers(a, { wait: async ms => { intervals.push(ms); } });
  const right = new ReleaseTransfers(b);
  const bytes = Buffer.alloc(900003, 17),
    file = path.join(root, 'package.bin');
  await fs.writeFile(file, bytes);
  for (const push of [true, false]) {
    const pin = {
      transferId: randomUUID(),
      version: '0.2.48',
      sourceCommit: 'a'.repeat(40),
      kind: push ? 'source-bundle' : 'native-package',
      bytes: bytes.length,
      sha256: sha(bytes)
    };
    await prepareTransfer(a, pin, {
      peer: host,
      direction: push ? 'send' : 'receive',
      file: push ? file : undefined
    });
    await prepareTransfer(b, pin, {
      peer: device,
      direction: push ? 'receive' : 'send',
      file: push ? undefined : file
    });
    const remote = (args) => right.command(device, args);
    await assert.rejects(
      right.command(randomUUID(), { action: 'status', transferId: pin.transferId }),
      /different release/
    );
    let writes = 0;
    await assert.rejects(
      left.exchange(host, pin.transferId, async (args) => {
        const result = await remote(args);
        if ((args.action === 'write' || args.action === 'read') && ++writes === 2)
          throw Error('temporary disconnect');
        return result;
      }),
      /disconnect/
    );
    const completed = await left.exchange(host, pin.transferId, remote);
    assert.deepEqual(completed, {
      transferId: pin.transferId,
      bytes: pin.bytes,
      sha256: pin.sha256,
      verified: true
    });
    assert.deepEqual(await left.exchange(host, pin.transferId, remote), completed);
    const destination = path.join(root, randomUUID());
    await exportTransfer(push ? b : a, {
      transferId: pin.transferId,
      peer: push ? device : host,
      destination
    });
    assert.deepEqual(await fs.readFile(destination), bytes);
    await assert.rejects(
      exportTransfer(push ? b : a, {
        transferId: pin.transferId,
        peer: push ? device : host,
        destination
      }),
      /EEXIST/
    );
    await assert.rejects(
      right.command(device, { action: 'status', transferId: pin.transferId }, () => {
        throw Error('revoked');
      }),
      /revoked/
    );
  }
  assert.ok(intervals.some(ms => ms >= 292), 'The exchange reserves wire time for full chunks.');
});
test('status polling across the final receipt returns consistent completion evidence', async t => {
  const { a, host } = await fixture(t);
  const store = new ReleaseTransfers(a);
  const bytes = Buffer.from('accepted native build');
  const pin = { transferId: randomUUID(), version: '0.2.48', sourceCommit: 'a'.repeat(40),
    kind: 'native-package', bytes: bytes.length, sha256: sha(bytes) };
  const route = { transferId: pin.transferId, hostId: host, action: 'transfer-status' };
  await prepareTransfer(a, pin, { peer: host, direction: 'receive' });
  await store.command(host, { transferId: pin.transferId, action: 'write', offset: 0, data: bytes.toString('base64') });
  const task = { phase: 'running' };
  store.active.set(pin.transferId, task);
  const peers = { async request() {
    await store.command(host, { transferId: pin.transferId, action: 'finish' });
    task.phase = 'verified';
    return { pin, direction: 'send', offset: pin.bytes, verified: true };
  } };
  const crossing = await store.coordinate(peers, route);
  assert.equal(crossing.phase, 'running');
  assert.equal(crossing.local.verified, false);
  const final = await store.coordinate(peers, route);
  assert.equal(final.phase, 'verified');
  assert.ok(final.local.verified && final.remote.verified);
});
test('concurrent release chunks share their peer budget while a second peer proceeds', async () => {
  const host = randomUUID(), device = randomUUID();
  const waits = [];
  const store = new ReleaseTransfers(os.tmpdir(), {
    wait: ms => new Promise(resolve => waits.push({ ms, resolve }))
  });
  const chunk = 384 * 1024;
  await store.waitForChunk(host, chunk);
  let admitted = false;
  const samePeer = store.waitForChunk(host, chunk).then(() => { admitted = true; });
  await store.waitForChunk(device, 128);
  assert.equal(admitted, false);
  assert.equal(waits.length, 2);
  // The encoded full chunk needs at least this share of a 24 MB/10 s allowance.
  assert.ok(waits[0].ms >= 292);
  assert.ok(waits[1].ms > 0 && waits[1].ms < waits[0].ms);
  waits[0].resolve();
  await samePeer;
  assert.equal(admitted, true);
  assert.equal(waits.length, 3);
  for (const pending of waits) pending.resolve();
});

test('matching filename and length do not authorize a different digest or destination', async (t) => {
  const { root, a, host } = await fixture(t),
    bytes = Buffer.from('wrong source');
  const pin = {
    transferId: randomUUID(),
    version: '0.2.48',
    sourceCommit: 'a'.repeat(40),
    kind: 'source-bundle',
    bytes: bytes.length,
    sha256: '0'.repeat(64)
  };
  const source = path.join(root, 'same-name');
  await fs.writeFile(source, bytes);
  await assert.rejects(
    prepareTransfer(a, pin, { peer: host, direction: 'send', file: source }),
    /differs/
  );
  await prepareTransfer(a, pin, { peer: host, direction: 'receive' });
  const store = new ReleaseTransfers(a),
    args = { transferId: pin.transferId };
  await store.command(host, { ...args, action: 'write', offset: 0, data: bytes.toString('base64') });
  await assert.rejects(
    store.command(host, {
      ...args,
      action: 'write',
      offset: 0,
      data: Buffer.alloc(bytes.length).toString('base64')
    }),
    /already received/
  );
  await assert.rejects(store.command(host, { ...args, action: 'finish' }), /incorrect/);
  await assert.rejects(receivedSource(a, { ...pin, peer: host }), /verified incoming/);
});
test('private source pack recreates exact detached HEAD without the previous revision or untracked files', async (t) => {
  const { root } = await fixture(t),
    source = path.join(root, 'git');
  await fs.mkdir(source);
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git(source, 'init', '-q');
  git(source, 'config', 'user.name', 'Release fixture');
  git(source, 'config', 'user.email', 'release@example.invalid');
  await fs.writeFile(path.join(source, 'package.json'), '{"version":"0.2.47"}\n');
  git(source, 'add', '.');
  git(source, 'commit', '-qm', 'prior');
  const prior = git(source, 'rev-parse', 'HEAD');
  await fs.writeFile(path.join(source, 'package.json'), '{"version":"0.2.48"}\n');
  git(source, 'commit', '-qam', 'release');
  const sourceCommit = git(source, 'rev-parse', 'HEAD'),
    archive = path.join(root, 'source.pack'),
    dest = path.join(root, 'assembled');
  const pin = {
    ...(await packSource({ checkout: source, sourceCommit, output: archive })),
    transferId: randomUUID()
  };
  await assert.rejects(
    activateSource({ archive, pin: { ...pin, sha256: '0'.repeat(64) }, destination: dest }),
    /digest/
  );
  await assert.rejects(fs.access(dest));
  assert.equal((await activateSource({ archive, pin, destination: dest })).sourceVerified, true);
  assert.equal(git(dest, 'rev-parse', 'HEAD'), sourceCommit);
  assert.equal(git(dest, 'rev-list', '--count', 'HEAD'), '1');
  assert.throws(() => git(dest, 'cat-file', '-e', prior));
  assert.equal(git(dest, 'remote'), '');

  const name = 'Proteus-0.2.48-source',
    top = path.join(root, name),
    file = path.join(root, 'source.tar.gz');
  await fs.mkdir(top);
  const content = await fs.readFile(path.join(source, 'package.json'));
  await fs.writeFile(path.join(top, 'package.json'), content);
  const manifest = { version: '0.2.48', sourceCommit, files: { 'package.json': sha(content) } };
  await fs.writeFile(path.join(top, 'SOURCE-MANIFEST.json'), JSON.stringify(manifest));
  await tar({ cwd: root, file, gzip: true }, [name]);
  const route = { repository: 'mdpope/Proteus', draftId: '101', assetId: '202' };
  const approved = await pinSourceArchive({ checkout: source, sourceCommit, file, ...route }),
    destination = path.join(root, 'imported');
  await assert.rejects(
    importSourceArchive({ file, destination, pin: approved, ...route, draftId: '99' }),
    /private draft/
  );
  await assert.rejects(
    importSourceArchive({
      file,
      destination,
      pin: { ...approved, bytes: approved.bytes - 1 },
      ...route
    }),
    /size/
  );
  await assert.rejects(
    importSourceArchive({ file, destination, pin: { ...approved, sha256: '0'.repeat(64) }, ...route }),
    /digest/
  );
  await assert.rejects(
    importSourceArchive({
      file,
      destination,
      pin: { ...approved, treeDigest: '0'.repeat(64) },
      ...route
    }),
    /Git tree/
  );
  await assert.rejects(fs.access(destination));
  assert.equal(
    (await importSourceArchive({ file, destination, pin: approved, ...route })).sourceVerified,
    true
  );
});
