import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {RemoteDesktopAgent, agentArchitecture} from '../src/services/life/remote-desktop-agent.js';
import {hasPrivatePermissions, privateTemporaryDirectory} from '../src/shared/private-paths.cjs';

const machO = Buffer.concat([Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), Buffer.alloc(64)]);
// MeshCentral 1.x appends a ~36 KB `translation=` line; the fixture keeps that shape.
const msh = 'MeshName=proteus:x\r\nMeshType=2\r\nMeshID=0xABCDEF\r\nServerID=00\r\nMeshServer=wss://meshcentral.example:443/agent.ashx\r\ntranslation=' + JSON.stringify({en: 'x'.repeat(36000)}) + '\r\n';

function fixture(t, {agentBytes = machO, settings = msh, platform = 'darwin', arch = 'arm64'} = {}) {
  const home = privateTemporaryDirectory(path.join(os.tmpdir(), 'proteus-rd-agent-'));
  t.after(() => fs.rmSync(home, {recursive: true, force: true}));
  const children = [];
  const spawn = (file, args, options) => {
    const child = new EventEmitter();
    Object.assign(child, {file, args, options, pid: 4000 + children.length, killed: [], kill(signal) { this.killed.push(signal); queueMicrotask(() => this.emit('exit', 0)); }});
    children.push(child);
    queueMicrotask(() => child.emit('spawn'));
    return child;
  };
  const fetch = async url => ({ok: true, status: 200, headers: new Map(), arrayBuffer: async () => (url.includes('msh') ? Buffer.from(settings) : agentBytes)});
  fetch.headersGet = true;
  const wrap = async url => { const response = await fetch(url); response.headers = {get: () => null}; return response; };
  let now = 0;
  const agent = new RemoteDesktopAgent(home, {platform, arch, spawn, fetch: wrap, now: () => now});
  return {home, agent, children, advance: ms => { now += ms; }};
}

test('architecture support is explicit', () => {
  assert.equal(agentArchitecture('darwin', 'arm64'), 'darwin-arm64');
  assert.equal(agentArchitecture('win32', 'x64'), 'win32-x64');
  assert.equal(agentArchitecture('win32', 'arm64'), 'win32-arm64');
  assert.equal(agentArchitecture('win32', 'ia32'), null);
});

test('the Windows companion uses a matching console executable in the existing user session', async t => {
  const pe=Buffer.alloc(96);pe.writeUInt16LE(0x5a4d);pe.writeUInt32LE(64,0x3c);
  pe.writeUInt32LE(0x4550,64);pe.writeUInt16LE(0x8664,68);
  const {agent,children}=fixture(t,{agentBytes:pe,platform:'win32',arch:'x64'});
  const wrong=fixture(t,{agentBytes:pe,platform:'win32',arch:'arm64'});
  const params={agentUrl:'a',settingsUrl:'msh',deviceId:'d1'};
  await assert.rejects(wrong.agent.install(params),/not a valid program/);
  await agent.install(params);
  agent.start();
  assert.match(children[0].file,/meshagent\.exe$/);
  assert.deepEqual(children[0].args,['connect']);
  await agent.stop();
});

test('the companion installs privately, runs in connect mode and stops with sharing', async t => {
  const {home, agent, children} = fixture(t);
  assert.throws(() => agent.start(), /Enroll this computer/);
  await agent.install({agentUrl: 'https://m/proteus/agent?t=1', settingsUrl: 'https://m/proteus/msh?t=1', deviceId: 'd1'});
  if (process.platform === 'win32') {
    assert.ok(hasPrivatePermissions(agent.binary));
    assert.ok(hasPrivatePermissions(agent.settings));
  } else {
    assert.equal(fs.statSync(agent.binary).mode & 0o777, 0o700);
    assert.equal(fs.statSync(agent.settings).mode & 0o777, 0o600);
  }
  agent.start();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(agent.status().state, 'running');
  assert.deepEqual(children[0].args, ['connect']);
  assert.equal(children[0].options.cwd, agent.directory);
  assert.equal(children[0].options.env.CLAUDE_CODE_OAUTH_TOKEN, undefined, 'No app secrets reach the agent environment');
  await agent.stop();
  assert.equal(agent.status().state, 'stopped');
  assert.equal(agent.status().enabled, false);
  // A fresh owner start honors the saved choice.
  const resumed = new RemoteDesktopAgent(home, {platform: 'darwin', arch: 'arm64', spawn: () => assert.fail('A stopped service stays stopped')});
  resumed.resume();
});

test('the Linux companion receives Wayland settings and explicit preview opt-ins without application credentials', async t => {
  const session = {XDG_SESSION_TYPE: 'wayland', WAYLAND_DISPLAY: 'wayland-1', XDG_RUNTIME_DIR: '/run/user/1000',
    MESH_KVM_PORTAL_PREVIEW: '1'};
  const environment = {...session, MESH_KVM_PORTAL_CONTROL: '0', PROTEUS_TEST_AGENT_SECRET: 'fixture credential'};
  for (const [key, value] of Object.entries(environment)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const elf = Buffer.from([0x7f, 0x45, 0x4c, 0x46]);
  const {agent, children} = fixture(t, {agentBytes: elf, platform: 'linux', arch: 'x64'});
  await agent.install({agentUrl: 'a', settingsUrl: 'msh', deviceId: 'd1'});
  agent.start();
  for (const [key, value] of Object.entries(session)) assert.equal(children[0].options.env[key], value);
  assert.equal(children[0].options.env.MESH_KVM_PORTAL_CONTROL, undefined);
  assert.equal(children[0].options.env.PROTEUS_TEST_AGENT_SECRET, undefined);
  await agent.stop();
});

test('the owner resumes an enabled service and restarts a crashed agent with backoff', async t => {
  const {agent, children} = fixture(t);
  await agent.install({agentUrl: 'a', settingsUrl: 'msh', deviceId: 'd1'});
  agent.start();
  await new Promise(resolve => setImmediate(resolve));
  children[0].emit('exit', 1);
  assert.equal(agent.status().state, 'restarting');
  assert.equal(children.length, 1, 'No immediate respawn loop');
  await agent.stop();
  assert.equal(children.length, 1, 'Stopping cancels a pending restart');
});

test('invalid downloads never replace the agent', async t => {
  const bad = fixture(t, {agentBytes: Buffer.from('<html>login</html>')});
  await assert.rejects(bad.agent.install({agentUrl: 'a', settingsUrl: 'msh', deviceId: 'd'}), /not a valid program/);
  const badSettings = fixture(t, {settings: 'MeshServer=ws://evil/agent.ashx\r\n'});
  await assert.rejects(badSettings.agent.install({agentUrl: 'a', settingsUrl: 'msh', deviceId: 'd'}), /settings are invalid/);
  assert.equal(bad.agent.installed(), false);
});

test('the service reports Proteus privacy permissions and opens only the two supported panes', async t => {
  const {agent} = fixture(t);
  assert.equal(agent.status().permissions, null);
  agent.permissions = () => ({screen: 'denied', accessibility: false});
  assert.deepEqual(agent.status().permissions, {screen: 'denied', accessibility: false});
  agent.permissions = () => { throw Error('unavailable'); };
  assert.equal(agent.status().permissions, null, 'a failing permission probe never breaks status');
  const opened = [];
  agent.openSettings = async kind => { opened.push(kind); };
  const {RemoteDesktopSettings} = await import('../src/services/life/remote-desktop.js');
  const api = {assertIdentity() {}, async authorized() { return {owned: []}; }};
  const settings = new RemoteDesktopSettings({life: {api, requireEnabled() {}}, installation: () => ({hostId: '11111111-2222-4333-8444-555555555555', label: 'Mac'}), platform: 'darwin',
    vault: {read() {}, write() {}}, agent});
  await settings.handle({action: 'service', command: 'settings', kind: 'screen', identity: {}});
  await settings.handle({action: 'service', command: 'settings', kind: 'accessibility', identity: {}});
  await assert.rejects(settings.handle({action: 'service', command: 'settings', kind: 'camera', identity: {}}), /no Remote Desktop privacy settings/);
  assert.deepEqual(opened, ['screen', 'accessibility']);
});
