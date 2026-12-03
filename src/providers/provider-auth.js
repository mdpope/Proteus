import os from 'node:os';
import {spawn} from 'node:child_process';
import {CopilotClient} from '@github/copilot-sdk';
import {macRuntimeRelease,installMacRuntime,probeClaudeRuntime} from './mac-runtime.js';
import {CodexRPC} from './codex.js';
import {claudeExecutable} from './claude.js';
import {createClaudeLoginBrowser} from './claude-login-browser.js';

const providers=new Set(['copilot','codex','claude']);
const terminal=new Set(['connected','failed','cancelled','timed-out']);
function runtimeFailure(error) {
  if(error.code==='ENOENT')return 'missing';
  if(error.code==='ENOEXEC'||error.errno===-86||/bad cpu type|incompatible architecture|dyld.*(?:missing|not found)|requires macOS/i.test(error.message))return 'incompatible';
  return 'startup';
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const accountLabel=value=>typeof value==='string'&&value.length<=120&&!/[\x00-\x1f\x7f]/.test(value)?value:null;
function authURL(value){
  let url;try{url=new URL(value);}catch{throw new Error('The provider returned an invalid sign-in URL.');}
  const allowed=new Set(['github.com','auth.openai.com','chatgpt.com','login.openai.com']);
  if(url.protocol!=='https:'||url.port||url.hash||url.href.length>4096||url.username||url.password||!allowed.has(url.hostname))throw new Error('The provider returned an untrusted sign-in URL.');
  for(const key of url.searchParams.keys())if(/^(?:code|token|access_token|id_token|refresh_token|password|client_secret)$/i.test(key))throw new Error('The provider returned a credential-bearing sign-in URL.');
  return url.href;
}
function stopChild(child){
  if(!child?.pid||child.exitCode!==null||child.signalCode!==null)return;
  try{if(process.platform!=='win32')process.kill(-child.pid,'SIGTERM');else child.kill('SIGTERM');}catch{try{child.kill('SIGTERM');}catch{}}
  const timer=setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null)try{if(process.platform!=='win32')process.kill(-child.pid,'SIGKILL');else child.kill('SIGKILL');}catch{try{child.kill('SIGKILL');}catch{}}},1000);timer.unref?.();
}
export class ProviderAuthManager {
  constructor({adapters,settings,activeTurn=()=>false,onTerminal=()=>{},copilotClientFactory=baseDirectory=>new CopilotClient({baseDirectory,mode:'empty',logLevel:'none'}),codexClientFactory=options=>new CodexRPC(options),spawnProcess=spawn,stopProcess=stopChild,openExternal,timeoutMs=600000,claudeBrowserWaitMs=30000,pollMs=2000,now=()=>Date.now()}={}){
    this.adapters=adapters||{};this.settings=settings;this.activeTurn=activeTurn;this.onTerminal=onTerminal;this.copilotClientFactory=copilotClientFactory;this.codexClientFactory=codexClientFactory;this.spawnProcess=spawnProcess;this.stopProcess=stopProcess;this.timeoutMs=timeoutMs;this.pollMs=pollMs;this.now=now;this.records=new Map();
    this.openExternal=openExternal;this.claudeBrowserWaitMs=claudeBrowserWaitMs;
  }
  snapshot(record){return {providerId:record.providerId,state:record.state,message:record.message||null,
    ...(record.runtimeIssue?{runtimeIssue:record.runtimeIssue,installable:record.installable===true}:{}),
    ...(record.state==='installing'?{received:record.received||0,size:record.size}:{}),...(record.accountLabel?{accountLabel:record.accountLabel}:{}),...(record.url?{url:record.url}:{}),
    ...(record.providerId==='claude'&&record.state==='waiting'&&record.claudeBrowserURL?{canOpenBrowser:true,browserOpened:record.browserOpened===true}:{}),
    startedAt:record.startedAt,expiresAt:record.expiresAt};}
  status(providerId,catalog){
    if(!providers.has(providerId))throw Error('Choose Copilot, Codex, or Claude.');
    const record=this.records.get(providerId);
    const idle={providerId,state:'idle',message:null};
    if(providerId==='claude'&&catalog&&!this.isActive(providerId)){
      if(catalog.available&&!catalog.error&&(!record||record.state!=='connected'&&Date.parse(catalog.checkedAt)>Date.parse(record.startedAt)))return {...idle,state:'connected'};
      if(record?.state==='connected'&&catalog.authenticationRequired&&Date.parse(catalog.attemptedAt)>record.verifiedAt)return idle;
    }
    return record?this.snapshot(record):idle;
  }
  isActive(providerId){const record=this.records.get(providerId);return !!record&&(!terminal.has(record.state)||!record.workSettled||record.cleaning||record.cleanedRevision!==record.resourceRevision);}
  async handle({action,providerId}={}){
    if(action==='install-runtime')return this.start(providerId,{install:true});
    if(action==='start')return this.start(providerId);
    if(action==='status')return this.status(providerId);
    if(action==='cancel')return this.cancel(providerId);
    if(action==='open-browser'&&providerId==='claude'){
      const record=this.records.get(providerId);
      if(record)await this.openClaudeBrowser(record);
      return this.status(providerId);
    }
    throw Error('Choose a provider sign-in action.');
  }
  start(providerId,{install=false}={}){
    if(!providers.has(providerId)||!this.adapters[providerId])throw new Error('Choose an available provider.');
    if(this.activeTurn(providerId)||this.adapters[providerId].active||this.adapters[providerId].sessions?.size)throw new Error('Wait for active provider work to finish before signing in.');
    const old=this.records.get(providerId);if(old&&!terminal.has(old.state))return this.snapshot(old);if(old&&this.isActive(providerId))throw new Error('The previous sign-in is still closing. Retry shortly.');
    const release=process.platform==='darwin'&&macRuntimeRelease(providerId);
    const managed=!!release&&!this.adapters[providerId].options?.command&&!process.env['PROTEUS_'+providerId.toUpperCase()+'_PATH'];
    if(install&&(!managed||!old?.installable))throw Error('Check the current provider runtime before requesting an installation.');
    const record={providerId,state:'starting',message:'Starting sign-in on this computer…',url:null,startedAt:new Date(this.now()).toISOString(),expiresAt:new Date(this.now()+this.timeoutMs).toISOString(),stopped:false,workSettled:false,flowId:null,loginId:null,resourceRevision:0,cleanedRevision:-1};this.records.set(providerId,record);
    record.timer=setTimeout(()=>{if(!record.stopped){record.state='timed-out';record.message='Sign-in timed out. Retry on this computer.';record.url=null;record.stopped=true;void this.cleanup(record).then(()=>this.notifyTerminal(record));}},this.timeoutMs);record.timer.unref?.();
    record.work=(async()=>{try{
      if(install){
        record.installController=new AbortController();
        record.state='installing';record.size=release.size;
        await installMacRuntime(providerId,{signal:record.installController.signal,onProgress:received=>{record.received=received;},probe:async command=>{
          if(providerId==='claude')return probeClaudeRuntime(command);
          const probe=this.codexClientFactory({...this.adapters.codex.options,command});
          try{await probe.initialize(120000);}finally{await probe.close();}
        }}).catch(()=>{record.runtimeIssue='installation';throw Error('Runtime verification failed.');});
        if(record.stopped)return;
        record.state='starting';
      }
      if(providerId==='copilot')await this.copilot(record);else if(providerId==='codex')await this.codex(record);else await this.claude(record);}catch(error){if(!record.stopped){
      if(providerId==='claude'&&error.code==='ENOENT')record.runtimeIssue='missing';
      if(record.runtimeIssue)record.installable=managed;
      record.state='failed';record.message=record.claudeFailure||'Sign-in did not complete. Retry or use the provider CLI on this computer.';record.url=null;record.accountLabel=null;record.stopped=true;}}finally{if(record.stopped)await this.cleanup(record);record.workSettled=true;this.notifyTerminal(record);}})();
    return this.snapshot(record);
  }
  notifyTerminal(record){if(record.notified||this.isActive(record.providerId))return;record.notified=true;this.onTerminal(record.providerId);}
  async verify(record){
    while(!record.stopped&&(this.activeTurn(record.providerId)||this.adapters[record.providerId].active||this.adapters[record.providerId].sessions?.size))await wait(this.pollMs);
    if(record.stopped)return;
    const adapter=this.adapters[record.providerId];
    if(record.providerId!=='claude')await adapter.close?.();
    if(record.stopped)return;
    const status=await adapter.status();
    if(record.stopped)return;
    record.verifiedAt=this.now();
    record.state=status?.available?'connected':'failed';record.message=status?.available?'Connected. Refreshing provider models…':'Sign-in finished, but this provider is still unavailable. Refresh the connection or retry.';record.url=null;if(!status?.available)record.accountLabel=null;record.stopped=true;
  }
  async copilot(record){
    const adapter=this.adapters.copilot,baseDirectory=adapter.dataDirectory?.()||this.settings?.get?.().copilotDataDirectory||process.env.COPILOT_HOME||os.homedir()+'/.copilot';
    const client=this.copilotClientFactory(baseDirectory);record.client=client;record.resourceRevision++;await client.start();if(record.stopped)return;
    const session=await client.createSession({workingDirectory:os.tmpdir(),tools:[],mcpServers:{},skipCustomInstructions:true,enableConfigDiscovery:false,enableSkills:false,onPermissionRequest:async()=>({kind:'reject',feedback:'Authentication-only session.'})});record.session=session;record.resourceRevision++;if(record.stopped)return;
    const begun=await session.rpc.accounts.login.begin({kind:'githubDotCom'});record.flowId=begun.flowId;record.resourceRevision++;let step=begun.step;if(record.stopped)return;
    while(!record.stopped){
      if(step.kind==='completed'){if(step.result?.status!=='completed')throw new Error('The provider did not complete sign-in.');record.accountLabel=accountLabel(step.result.login)||null;await this.verify(record);return;}
      if(step.kind==='error'||step.kind==='input-required')throw new Error('Unsupported sign-in step.');
      if(step.kind==='open-url'){record.url=authURL(step.url);record.message='Complete Copilot sign-in in the browser on this computer.';}
      else if(step.kind==='needs-interaction')record.message='Complete Copilot sign-in in the browser or system prompt on this computer.';
      else if(step.kind==='awaiting')record.message='Waiting for Copilot authorization on this computer…';
      else throw new Error('Unsupported sign-in step.');
      record.state='waiting';await wait(this.pollMs);if(record.stopped)return;step=await session.rpc.accounts.login.advance({flowId:record.flowId});
    }
  }
  async codex(record){
    const client=this.codexClientFactory(this.adapters.codex.options||{});record.client=client;record.resourceRevision++;
    try{await client.initialize();}catch(error){record.runtimeIssue=runtimeFailure(error);throw error;}
    if(record.stopped)return;
    const completed=[];let wake=null,closed=false;
    const changed=message=>{if(message.method==='account/login/completed'){completed.push(message.params);wake?.();}};
    const onClosed=()=>{closed=true;wake?.();};
    client.on('notification',changed);client.on('closed',onClosed);
    record.stopListening=()=>{client.off('notification',changed);client.off('closed',onClosed);wake?.();};
    const result=await client.request('account/login/start',{type:'chatgpt'});if(!result?.loginId||!result?.authUrl)throw new Error('Codex did not start browser sign-in.');
    record.loginId=result.loginId;record.resourceRevision++;if(record.stopped)return;record.url=authURL(result.authUrl);record.state='waiting';record.message='Complete Codex sign-in in the browser on this computer.';
    let completion=null;
    while(!record.stopped&&!closed){completion=completed.find(item=>item?.loginId===record.loginId);if(completion)break;await new Promise(resolve=>{wake=resolve;});wake=null;}
    record.stopListening();record.stopListening=null;
    if(closed)throw new Error('Codex login connection closed.');
    if(record.stopped||!completion)return;if(!completion.success)throw new Error('Codex sign-in failed.');
    try{const account=await client.request('account/read',{refreshToken:false},5000);record.accountLabel=accountLabel(account?.account?.email)||null;}catch{}
    await this.verify(record);
  }
  openClaudeBrowser(record) {
    if (record.state !== 'waiting' || !record.claudeBrowserURL) return;
    if (record.browserOpening) return record.browserOpening;
    const active = () => !record.stopped && record.state === 'waiting';
    record.browserOpening = Promise.resolve().then(async () => {
      if (!active()) return;
      if (!record.browserWindow?.focus?.()) {
        record.browserWindow = await this.openExternal(record.claudeBrowserURL, {providerId: 'claude'});
      }
      if (active()) {
        record.browserOpened = true;
        record.message = 'Complete Claude sign-in in the browser.';
      }
    }).catch(() => {
      if (active()) {
        record.browserOpened = false;
        record.message = 'Could not open the browser. Select Open sign-in page to retry.';
      }
    }).finally(() => { record.browserOpening = null; });
    return record.browserOpening;
  }
  closeClaudeBrowser(record) {
    record.claudeBrowserURL = null;
    record.browserClosing ??= (async () => {
      await record.browserOpening;
      try { await record.browserWindow?.close?.(); } catch {}
      record.browserWindow = null;
    })();
    return record.browserClosing;
  }
  async claude(record) {
    const adapter = this.adapters.claude;
    const command = adapter.options?.command || claudeExecutable();
    const env = {...process.env, ...adapter.options?.env};
    for (const key of ['CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDE_CODE_OAUTH_REFRESH_TOKEN', 'CLAUDE_CODE_OAUTH_SCOPES', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_API_KEY']) delete env[key];
    if (typeof this.openExternal !== 'function') {
      record.claudeFailure = 'Open Proteus on this computer to start Claude browser sign-in.';
      throw Error(record.claudeFailure);
    }
    // On Windows Claude Code currently uses its native browser launcher.
    const bridge = process.platform === 'win32' ? null : await createClaudeLoginBrowser();
    const abort = new AbortController();
    record.stopListening = () => abort.abort();
    try {
      if (record.stopped) return;
      if (bridge) env.BROWSER = bridge.command;
      const child = this.spawnProcess(command, ['auth', 'login', '--claudeai'], {
        cwd: os.tmpdir(), env, stdio: ['pipe', 'ignore', 'ignore'], detached: process.platform !== 'win32',
      });
      record.child = child;
      record.resourceRevision++;
      let spawnError;
      child.stdin?.on('error', () => {});
      const exited = new Promise(resolve => {
        child.on('error', error => { spawnError = error; });
        child.once('close', resolve);
      });
      if (bridge) {
        const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(this.claudeBrowserWaitMs)]);
        const browserRequest = bridge.read(signal).then(url => {
          if (record.stopped || abort.signal.aborted) return;
          record.claudeBrowserURL = url;
          record.state = 'waiting';
          record.message = 'Opening the Claude sign-in page…';
          void this.openClaudeBrowser(record);
        }).catch(() => {
          if (record.stopped || abort.signal.aborted) return;
          record.claudeFailure = 'Claude Code did not provide a usable browser sign-in page. Retry or update Claude Code.';
          this.stopProcess(child);
        });
        await exited;
        abort.abort();
        await browserRequest;
      } else {
        record.state = 'waiting';
        record.message = 'Claude Code uses the system browser for sign-in on Windows.';
        await exited;
      }
      if (record.stopped) return;
      if (spawnError) throw spawnError;
      if (child.exitCode !== 0 || record.claudeFailure) throw Error('Claude sign-in failed.');
      record.state = 'verifying';
      record.message = 'Checking the Claude connection…';
    } finally {
      abort.abort();
      await this.closeClaudeBrowser(record);
      await bridge?.close();
    }
    await this.verify(record);
  }
  async cleanup(record){
    record.installController?.abort();
    if(record.cleaning){await record.cleaning;if(record.cleanedRevision===record.resourceRevision)return;}
    if(record.cleanedRevision===record.resourceRevision)return;
    const revision=record.resourceRevision;
    record.cleaning=(async()=>{clearTimeout(record.timer);record.stopListening?.();
      if(record.providerId==='copilot'){
        if(record.flowId&&record.state!=='connected')try{await record.session?.rpc.accounts.login.cancel({flowId:record.flowId});}catch{}
        try{await record.session?.disconnect();}catch{}
        if(record.session?.sessionId)try{await record.client?.deleteSession(record.session.sessionId);}catch{}
        try{await record.client?.stop();}catch{}
      }else if(record.providerId==='codex'){
        if(record.loginId&&record.state!=='connected')try{await record.client?.request('account/login/cancel',{loginId:record.loginId},5000);}catch{}
        try{await record.client?.close();}catch{}
    }else{this.stopProcess(record.child);await this.closeClaudeBrowser(record);}
      record.cleanedRevision=revision;
    })();try{await record.cleaning;}finally{record.cleaning=null;}
    if(record.cleanedRevision!==record.resourceRevision)await this.cleanup(record);
  }
  async cancel(providerId){if(!providers.has(providerId))throw new Error('Choose Copilot, Codex, or Claude.');const record=this.records.get(providerId);if(!record)return this.status(providerId);if(!terminal.has(record.state)){record.state='cancelled';record.message='Sign-in cancelled. Retry when ready.';record.url=null;record.stopped=true;await this.cleanup(record);this.notifyTerminal(record);}return this.snapshot(record);}
  async close(){await Promise.all([...this.records.values()].map(async record=>{if(!terminal.has(record.state))await this.cancel(record.providerId);await this.cleanup(record);await Promise.race([record.work?.catch(()=>{})||Promise.resolve(),wait(3000)]);await this.cleanup(record);}));}
}
