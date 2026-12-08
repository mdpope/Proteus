import path from 'node:path';
import os from 'node:os';
import {atomicJSON, readJSON} from '../shared/files.js';
import {keychainCredentialState,resolveSystemCredential} from '../services/integrations/credential-storage.js';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs';

export const claudeSetupTokenReference = Object.freeze({store:'keychain',service:'Proteus Claude Setup Token',account:'claude-code-oauth'});
const run=promisify(execFile);
const credentialMessages={missing:'No setup token saved in the login Keychain.',locked:'Unlock the login Keychain, then retry.',
  denied:'Approve access to the Proteus Claude Setup Token item, then retry.',unavailable:'Could not read the Proteus Claude Setup Token item. Check it in Keychain Access.'};

export class ClaudeSetupToken {
  constructor(home, {enabled = process.platform === 'darwin', resolve = resolveSystemCredential, inspect = run, loginKeychain} = {}) {
    this.supported = enabled;
    this.file = path.join(home, 'claude-authentication.json');
    this.resolve = resolve;
    this.inspect = inspect;
    this.loginKeychain = loginKeychain;
  }
  keychainPath() {
    if (this.loginKeychain) return this.loginKeychain;
    const legacy = path.join(os.homedir(), 'Library', 'Keychains', 'login.keychain');
    const current = legacy + '-db';
    return fs.existsSync(current) || !fs.existsSync(legacy) ? current : legacy;
  }
  status() {
    return {supported:this.supported, mode:this.supported&&readJSON(this.file, null)?.mode==='setup-token'?'setup-token':'claude-code', ...(this.supported?{reference:claudeSetupTokenReference}:{})};
  }
  async credentialStatus() {
    const state=this.status();
    if(!state.supported)return state;
    let credentialState='present';
    try{await this.inspect('/usr/bin/security',['find-generic-password','-s',state.reference.service,'-a',state.reference.account,this.keychainPath()],{timeout:5000,maxBuffer:16000});}
    catch(error){credentialState=keychainCredentialState(error);}
    return {...state,credentialState,credentialNotice:credentialMessages[credentialState]||null};
  }
  async read() {
    if (!this.supported) throw Error('A separate Claude setup token requires the owning Mac’s login Keychain.');
    let token;
    try { token = await this.resolve(claudeSetupTokenReference, {keychainPath:this.keychainPath()}); }
    catch (failure) { throw Error(credentialMessages[failure?.credentialState]||credentialMessages.unavailable); }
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
  /**
   * A fixed, user-only shell task for D02-09. Proteus supplies both commands; the
   * token is shown only in the local private terminal and typed only at the
   * hidden `security` prompt. No token appears in arguments, history or logs.
   */
  async setupTask(command) {
    if (!this.supported) throw Error('A separate Claude setup token requires the owning Mac’s login Keychain.');
    await this.checkRuntime(command);
    const {service,account}=claudeSetupTokenReference;
    const script=[
      'unsetopt history 2>/dev/null',
      "print -P '%BClaude setup token%b · private to this Mac. Agents, chats, transcripts and logs never receive this session.'",
      'default_keychain=$(/usr/bin/security default-keychain -d user 2>/dev/null)',
      'case "$default_keychain" in',
      '  *login.keychain*) ;;',
      '  *) print "\\nYour default keychain is not login ($default_keychain). Make login the default in Keychain Access, then select Run setup again."; exit 3 ;;',
      'esac',
      'setup_dir=$(/usr/bin/mktemp -d -t proteus-claude-setup) || exit 1',
      "trap '/bin/rm -rf -- \"$setup_dir\"' EXIT",
      'print "\\nStep 1 of 2 · Sign in to Claude in your browser. When Claude Code prints the token, select and copy it.\\n"',
      'CLAUDE_CONFIG_DIR="$setup_dir" "$PROTEUS_CLAUDE" setup-token',
      'setup_status=$?',
      'if (( setup_status != 0 )); then print "\\nClaude sign-in did not finish (exit $setup_status). Your current Claude login is unchanged."; exit $setup_status; fi',
      'print "\\nStep 2 of 2 · Paste the token at the hidden prompt and press Return. Retype it if asked.\\n"',
      `/usr/bin/security add-generic-password -U -s ${JSON.stringify(service)} -a ${JSON.stringify(account)} -w`,
      'save_status=$?',
      'if (( save_status != 0 )); then print "\\nThe token was not saved (exit $save_status). Your current Claude login is unchanged."; exit $save_status; fi',
      'print "\\nSaved in the login Keychain. Proteus is verifying it now. You can close this tab."',
    ].join('\n');
    return {name:'Claude setup token (private)',file:'/bin/zsh',args:['-f','-c',script],env:{PROTEUS_CLAUDE:command},unset:['CLAUDE_CODE_OAUTH_TOKEN','ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CONFIG_DIR']};
  }
  async runtimeEnvironment(command) {
    if (this.status().mode !== 'setup-token') return null;
    return this.probeEnvironment(command);
  }
  async probeEnvironment(command) {
    await this.checkRuntime(command);
    return {CLAUDE_CODE_OAUTH_TOKEN:await this.read(),CLAUDE_CODE_SUBPROCESS_ENV_SCRUB:'1'};
  }
}
