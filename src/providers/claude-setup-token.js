import path from 'node:path';
import {atomicJSON, readJSON} from '../shared/files.js';
import {resolveSystemCredential} from '../services/integrations/credential-storage.js';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs';

export const claudeSetupTokenReference = Object.freeze({store:'keychain',service:'Proteus Claude Setup Token',account:'claude-code-oauth'});
const run=promisify(execFile);

export class ClaudeSetupToken {
  constructor(home, {enabled = process.platform === 'darwin', resolve = resolveSystemCredential} = {}) {
    this.supported = enabled;
    this.file = path.join(home, 'claude-authentication.json');
    this.resolve = resolve;
  }
  status() {
    return {supported:this.supported, mode:this.supported&&readJSON(this.file, null)?.mode==='setup-token'?'setup-token':'claude-code', ...(this.supported?{reference:claudeSetupTokenReference}:{})};
  }
  async read() {
    if (!this.supported) throw Error('A separate Claude setup token requires the owning Mac’s login Keychain.');
    let token;
    try { token = await this.resolve(claudeSetupTokenReference); }
    catch { throw Error('Unlock the login Keychain and check the Proteus Claude Setup Token item.'); }
    if (typeof token !== 'string' || !/^sk-ant-oat01-[A-Za-z0-9_-]{16,512}$/.test(token)) throw Error('The Keychain item must contain the token from claude setup-token.');
    return token;
  }
  select(mode) {
    if (!this.supported || !['claude-code','setup-token'].includes(mode)) throw Error('Choose a supported Claude authentication mode.');
    atomicJSON(this.file, {schemaVersion:1,mode});
    return this.status();
  }
  async checkRuntime(command) {
    try {
      const stat=path.isAbsolute(command)?fs.statSync(command):null;
      const key=stat?`${command}:${stat.ino}:${stat.mtimeMs}`:null;
      if (key&&key===this.checkedRuntime) return;
      const env={...process.env};delete env.CLAUDE_CODE_OAUTH_TOKEN;delete env.ANTHROPIC_AUTH_TOKEN;delete env.ANTHROPIC_API_KEY;
      const {stdout}=await run(command,['--version'],{env,timeout:5000,maxBuffer:4096});
      const match=stdout.match(/^\s*(\d+)\.(\d+)\.(\d+)\s+\(Claude Code\)/);
      const [major,minor,patch]=match?.slice(1).map(Number)||[];
      if (!(major>2||major===2&&(minor>1||minor===1&&patch>=330))) throw Error();
      this.checkedRuntime=key;
    } catch { throw Error('Update Claude Code to version 2.1.330 or later before using the separate setup token.'); }
  }
  async runtimeEnvironment(command) {
    if (this.status().mode !== 'setup-token') return null;
    await this.checkRuntime(command);
    return {CLAUDE_CODE_OAUTH_TOKEN:await this.read(),CLAUDE_CODE_SUBPROCESS_ENV_SCRUB:'1'};
  }
}
