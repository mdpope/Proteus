import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {seal, open, route, Gateway, verifyAdmin} from '../relay/meshcentral-gateway.mjs';
import {createHmac} from 'node:crypto';

const cookieSecret = 'c'.repeat(64), lifeSecret = 'l'.repeat(64);

test('public routes deny MeshCentral sign-in, console and control without a bound viewer cookie', () => {
  const ask = (path, extra = {}) => route({method: 'GET', path, query: new URLSearchParams(extra.query || ''), cookie: extra.cookie, upgrade: extra.upgrade}, {cookieSecret}).action;
  for (const path of ['/', '/login', '/default.htm', '/sharing', '/scripts/x.js', '/meshagents', '/meshsettings', '/createaccount', '/control.ashx'])
    assert.equal(ask(path), 'deny', path);
  assert.equal(ask('/control.ashx', {upgrade: true}), 'deny');
  assert.equal(ask('/agent.ashx', {upgrade: true}), 'proxy');
  assert.equal(ask('/meshrelay.ashx', {upgrade: true}), 'proxy');
  const view = seal(cookieSecret, {kind: 'view', c: 'share-a', share: 'pa', exp: Math.floor(Date.now() / 1000) + 60});
  const cookie = 'other=1; proteus_rd=' + view;
  assert.equal(ask('/sharing', {cookie, query: 'c=share-a'}), 'proxy');
  assert.equal(ask('/sharing', {cookie, query: 'c=share-b'}), 'deny', 'A cookie opens only its own share');
  assert.equal(ask('/scripts/agent-desktop-0.0.2.js', {cookie}), 'proxy');
  assert.equal(ask('/scripts/../login', {cookie}), 'deny');
  assert.equal(ask('/login', {cookie}), 'deny');
  const forged = view.slice(0, -2) + 'AA';
  assert.equal(ask('/sharing', {cookie: 'proteus_rd=' + forged, query: 'c=share-a'}), 'deny');
  const expired = seal(cookieSecret, {kind: 'view', c: 'share-a', exp: Math.floor(Date.now() / 1000) - 1});
  assert.equal(ask('/sharing', {cookie: 'proteus_rd=' + expired, query: 'c=share-a'}), 'deny');
});

function fakeControl({online = true, nodes = 1} = {}) {
  const calls = [], meshes = [];
  return {calls, meshes, async call(action, values = {}) {
    calls.push({action, ...values});
    if (action === 'meshes') return {meshes};
    if (action === 'createmesh') { const _id = 'mesh//' + 'a'.repeat(64); meshes.push({_id, name: values.meshname}); return {result: 'ok', meshid: _id}; }
    if (action === 'nodes') return {nodes: {[values.meshid]: Array.from({length: nodes}, (_, i) => ({_id: 'node//n' + i, name: 'Mac', conn: online ? 1 : 0}))}};
    if (action === 'createDeviceShareLink') return {result: 'OK', publicid: 'pub1', url: 'https://meshcentral.example/sharing?c=SHARECOOKIE'};
    if (action === 'removeDeviceShare') return {removed: {publicid: values.publicid}};
    return {result: 'ok'};
  }};
}

test('a session opens only for one online enrolled agent and yields a single-use entry ticket', async () => {
  const deviceId = randomUUID(), control = fakeControl();
  const gateway = new Gateway({control, lifeSecret, cookieSecret, publicOrigin: 'https://meshcentral.example'});
  await assert.rejects(gateway.session({deviceId}), /not enrolled/);
  const enrolled = await gateway.enroll({deviceId, name: 'Studio Mac'});
  assert.equal(open(lifeSecret, enrolled.agentTicket).kind, 'agent');
  const attended = await gateway.session({deviceId, guestName: 'Operator (iPad)', attended: true});
  const share = control.calls.find(call => call.action === 'createDeviceShareLink');
  assert.equal(share.p, 2, 'Desktop only: no terminal or files');
  assert.equal(share.consent & 8, 8, 'Ask each time prompts on the computer');
  assert.equal(share.consent & 64, 64, 'The owner always sees a session bar');
  const ticket = gateway.redeem(attended.enterTicket, 'enter');
  assert.equal(ticket.c, 'SHARECOOKIE');
  assert.equal(gateway.redeem(attended.enterTicket, 'enter'), null, 'Entry tickets are single use');
  assert.equal(gateway.redeem(enrolled.agentTicket, 'enter'), null, 'Ticket kinds are not interchangeable');
  await gateway.session({deviceId, attended: false});
  assert.equal(control.calls.filter(call => call.action === 'createDeviceShareLink')[1].consent & 8, 0, 'Managed computers connect without a prompt');
  assert.deepEqual(await gateway.end({deviceId, publicId: 'pub1'}), {ended: true});
});

test('offline or duplicate agents block a session', async () => {
  const deviceId = randomUUID();
  for (const [options, message] of [[{online: false}, /offline/], [{nodes: 2}, /more than one/], [{nodes: 0}, /not connected yet/]]) {
    const gateway = new Gateway({control: fakeControl(options), lifeSecret, cookieSecret, publicOrigin: 'https://m'});
    await gateway.enroll({deviceId});
    await assert.rejects(gateway.session({deviceId}), message);
  }
});

test('admin requests require a fresh signature over path and body', () => {
  const timestamp = String(Math.floor(Date.now() / 1000)), body = '{"deviceId":"x"}';
  const signature = createHmac('sha256', lifeSecret).update(timestamp + '\n/admin/session\n' + body).digest('base64url');
  assert.equal(verifyAdmin(lifeSecret, {path: '/admin/session', timestamp, signature, body}), true);
  assert.equal(verifyAdmin(lifeSecret, {path: '/admin/remove', timestamp, signature, body}), false);
  assert.equal(verifyAdmin(lifeSecret, {path: '/admin/session', timestamp, signature, body: '{}'}), false);
  assert.equal(verifyAdmin(lifeSecret, {path: '/admin/session', timestamp: String(Number(timestamp) - 120), signature, body}), false);
});
