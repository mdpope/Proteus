import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {spawn as spawnProcess} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {createHash} from 'node:crypto';

const MAX_AGENT_BYTES = 40 * 1024 * 1024;
// MeshCentral 1.x embeds the agent's UI translations (~36 KB) in the settings file.
const MAX_SETTINGS_BYTES = 256 * 1024;
const BACKOFF = [2000, 5000, 15000, 60000];

/** MeshAgent architecture names accepted by the Proteus gateway. */
export function agentArchitecture(platform = process.platform, arch = process.arch) {
  const value = platform + '-' + arch;
  return ['darwin-arm64', 'darwin-x64', 'linux-x64', 'win32-x64', 'win32-arm64'].includes(value) ? value : null;
}

function executableHeader(bytes, platform, arch) {
  if (bytes.length < 4) return false;
  if (platform === 'win32') {
    if (bytes.length < 64 || bytes.readUInt16LE(0) !== 0x5a4d) return false;
    const offset = bytes.readUInt32LE(0x3c);
    return offset >= 64 && offset + 6 <= bytes.length && bytes.readUInt32LE(offset) === 0x4550 &&
      bytes.readUInt16LE(offset + 4) === (arch === 'arm64' ? 0xaa64 : 0x8664);
  }
  if (platform === 'darwin') {
    const magic = bytes.readUInt32BE(0);
    return [0xcafebabe, 0xfeedfacf, 0xcffaedfe, 0xfeedface, 0xcefaedfe].includes(magic);
  }
  return bytes.subarray(0, 4).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]));
}

/**
 * The Remote Desktop companion for one enrolled installation. It runs MeshAgent
 * in user-level "connect" mode only while the owner keeps sharing on, so the
 * process stops with Proteus and is absent when sharing is off. macOS can
 * require a separate Screen Recording grant for the capture subprocess.
 */
export class RemoteDesktopAgent extends EventEmitter {
  constructor(home, {platform = process.platform, arch = process.arch, spawn = spawnProcess, fetch = globalThis.fetch, now = Date.now} = {}) {
    super();
    Object.assign(this, {platform, arch, spawn, fetch, now});
    this.directory = path.join(home, 'remote-desktop', 'agent');
    this.stateFile = path.join(home, 'remote-desktop', 'service.json');
    this.child = null;
    this.state = 'stopped';
    this.error = null;
    this.restarts = 0;
    this.timer = null;
    this.wanted = false;
    // Set by the desktop host on macOS: () => {screen, accessibility} and kind => opens that privacy pane.
    this.permissions = null;
    this.openSettings = null;
  }
  get binary() { return path.join(this.directory, this.platform === 'win32' ? 'meshagent.exe' : 'meshagent'); }
  get settings() { return path.join(this.directory, 'meshagent.msh'); }
  installed() { return fs.existsSync(this.binary) && fs.existsSync(this.settings); }
  saved() { try { return JSON.parse(fs.readFileSync(this.stateFile, 'utf8')); } catch { return {}; } }
  remember(value) {
    fs.mkdirSync(path.dirname(this.stateFile), {recursive: true, mode: 0o700});
    fs.writeFileSync(this.stateFile + '.tmp', JSON.stringify({schemaVersion: 1, ...this.saved(), ...value}), {mode: 0o600});
    fs.renameSync(this.stateFile + '.tmp', this.stateFile);
  }
  status() {
    return {state: this.state, installed: this.installed(), enabled: this.saved().enabled === true, pid: this.child?.pid || null, error: this.error,
      agentHash: this.saved().agentHash || null, deviceId: this.saved().deviceId || null, permissions: this.permissionState()};
  }
  /** Reports the host app’s permissions. Capture subprocess permissions can differ. */
  permissionState() {
    try { return this.permissions?.() || null; } catch { return null; }
  }
  changed() { this.emit('change', this.status()); }

  async download(url, limit) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);
    try {
      const response = await this.fetch(url, {redirect: 'error', signal: controller.signal});
      if (!response.ok) throw Error('The Remote Desktop service declined the download (' + response.status + ').');
      const declared = Number(response.headers.get('content-length') || 0);
      if (declared > limit) throw Error('The Remote Desktop download is larger than expected.');
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || bytes.length > limit) throw Error('The Remote Desktop download is empty or too large.');
      return bytes;
    } finally { clearTimeout(timer); }
  }

  /** Downloads the agent and its enrollment settings, replacing them atomically. */
  async install({agentUrl, settingsUrl, deviceId}) {
    if (!agentArchitecture(this.platform, this.arch)) throw Error('Remote Desktop sharing is not available on this platform yet.');
    const [agent, settings] = await Promise.all([this.download(agentUrl, MAX_AGENT_BYTES), this.download(settingsUrl, MAX_SETTINGS_BYTES)]);
    if (!executableHeader(agent, this.platform, this.arch)) throw Error('The Remote Desktop agent download is not a valid program for this computer.');
    const text = settings.toString('utf8');
    if (!/^MeshServer=wss:\/\/[^\s]+\/agent\.ashx\r?$/m.test(text) || !/^MeshID=0x[0-9A-F]+\r?$/im.test(text)) throw Error('The Remote Desktop enrollment settings are invalid.');
    await fsp.mkdir(this.directory, {recursive: true, mode: 0o700});
    const stage = this.binary + '.download';
    await fsp.writeFile(stage, agent, {mode: 0o700});
    await fsp.writeFile(this.settings + '.download', settings, {mode: 0o600});
    const wasRunning = !!this.child;
    if (wasRunning) await this.stop({remember: false});
    await fsp.rename(stage, this.binary);
    await fsp.rename(this.settings + '.download', this.settings);
    this.remember({agentHash: createHash('sha256').update(agent).digest('hex'), deviceId, installedAt: new Date(this.now()).toISOString()});
    if (wasRunning) this.start();
    this.changed();
  }

  start() {
    if (!this.installed()) throw Error('Enroll this computer and turn on sharing before starting Remote Desktop.');
    this.wanted = true;
    this.remember({enabled: true});
    clearTimeout(this.timer);
    if (this.child) return this.status();
    this.state = 'starting';
    this.error = null;
    const env = this.platform === 'win32'
      ? Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(systemroot|systemdrive|userprofile|localappdata|temp|tmp|path)$/i.test(key)))
      : {PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: process.env.HOME || '', LANG: process.env.LANG || 'en_US.UTF-8'};
    if (this.platform === 'linux') {
      // The Wayland agent uses these to select the signed-in graphical session.
      for (const key of ['XDG_SESSION_TYPE', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR']) {
        if (process.env[key]) env[key] = process.env[key];
      }
      for (const key of ['MESH_KVM_PORTAL_PREVIEW', 'MESH_KVM_PORTAL_CONTROL']) {
        if (process.env[key] === '1') env[key] = '1';
      }
    }
    const child = this.spawn(this.binary, ['connect'], {cwd: this.directory, stdio: 'ignore', detached: false, windowsHide: true, env});
    this.child = child;
    const started = this.now();
    child.once('spawn', () => { if (this.child === child) { this.state = 'running'; this.changed(); } });
    child.once('error', error => { this.error = error.message; });
    child.once('exit', code => {
      if (this.child !== child) return;
      this.child = null;
      if (!this.wanted) { this.state = 'stopped'; this.changed(); return; }
      // Stay quiet after a crash loop; never spin.
      if (this.now() - started > 120000) this.restarts = 0;
      const delay = BACKOFF[Math.min(this.restarts++, BACKOFF.length - 1)];
      this.state = 'restarting';
      this.error = this.error || 'The Remote Desktop service stopped (exit ' + code + '). Restarting.';
      this.changed();
      this.timer = setTimeout(() => { if (this.wanted) this.start(); }, delay);
      this.timer.unref?.();
    });
    this.changed();
    return this.status();
  }

  async stop({remember = true} = {}) {
    this.wanted = false;
    clearTimeout(this.timer);
    if (remember) this.remember({enabled: false});
    const child = this.child;
    if (!child) { this.state = 'stopped'; this.changed(); return this.status(); }
    const exited = new Promise(resolve => child.once('exit', resolve));
    child.kill('SIGTERM');
    const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, 4000);
    await exited;
    clearTimeout(timer);
    this.state = 'stopped';
    this.changed();
    return this.status();
  }

  async restart() { await this.stop({remember: false}); return this.start(); }

  /** Called at owner startup: resumes only an installed, owner-enabled service. */
  resume() {
    if (this.saved().enabled === true && this.installed()) {
      try { this.start(); } catch (error) { this.error = error.message; }
    }
    return this.status();
  }

  async remove() {
    await this.stop();
    await fsp.rm(path.dirname(this.directory), {recursive: true, force: true});
    this.changed();
  }
}
