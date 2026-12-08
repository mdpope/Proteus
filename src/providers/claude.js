import {recordTurnUsage} from '../services/chats/run-timing.js';
import {humanTime} from '../shared/human-time.js';
import {claudeToolAllowed} from './claude-tool-policy.js';
import {subagentJournal} from '../services/chats/subagents.js';
import { executionSafeguardMs, activeExecutionLimit } from './execution-policy.js';
import { ClaudeTurnLifecycle } from './claude-turn-lifecycle.js';
import {mergeManagedServers} from '../services/integrations/managed-run.js';
import {questionAttachmentTools} from '../services/chats/question-attachments.js';
import {providerActivity} from '../shared/provider-activity.js';
import {claudeMessageContent} from './provider-attachment-input.js';
import {chatControlTools,ownsToolAuthorization} from '../services/chats/chat-control-tools.js';
import {randomUUID} from 'node:crypto';
import {privateTemporaryDirectory} from '../shared/private-paths.cjs';
import {windowsProviderExecutable} from './windows-provider.js';
import {browserTools} from '../services/browser/browser-tools.js';
import {captureAppCapabilities} from '../services/chats/app-capabilities.js';
import {accumulateClaudeUsage} from './claude-usage.js';
import {integrationTools} from '../services/integrations/integration-tools.js';
import {appInstructions,documentBridge} from '../services/chats/document-tools.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { validateModelOptions } from '../models/model-catalog.js';
import { displayText, toolSummary, toolOutputText } from '../shared/tool-activity.js';

import {macRuntimePath,runnableFile} from './mac-runtime.js';

export function claudeExecutable() {
  if (process.env.PROTEUS_CLAUDE_PATH) return process.env.PROTEUS_CLAUDE_PATH;
  if (process.platform === 'win32') return windowsProviderExecutable('claude');
  for (const file of [process.platform==='darwin'&&macRuntimePath('claude'),path.join(os.homedir(), '.local/bin/claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude']) if (runnableFile(file)) return file;
  const root = path.join(os.homedir(), 'Library/Application Support/Claude/claude-code');
  try { for (const version of fs.readdirSync(root).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}))) for (const build of fs.readdirSync(path.join(root,version))) {
    const file = path.join(root,version,build,'claude.app/Contents/MacOS/claude'); if (fs.existsSync(file)) return file;
  } } catch { /* A normal CLI installation is also supported. */ }
  return 'claude';
}
export function claudeModel(model, runtime={}) {
  const efforts = (model.supportedEffortLevels || []).filter(e => typeof e === 'string');
  const id=model.value||model.id, resolved=typeof model.resolvedModel==='string'&&model.resolvedModel!==id?model.resolvedModel:null;
  const name=(model.displayName||id)+(resolved?` · ${resolved} (alias)`:'');
  return { id, name, description:resolved?`${model.description||''}${model.description?' ':''}Alias currently resolves to ${resolved}; this can change with the Claude runtime or account.`:model.description, resolvedModel:model.resolvedModel,
    controls:{ reasoningEfforts:efforts, reasoningSupported:model.supportsEffort ?? efforts.length>0, defaultReasoningEffort:null,
      contextTiers:[{id:'default',promptTokens:null,totalTokens:null}], maxOutputTokens:null,
      serviceTiers:model.supportsFastMode === true && !runtime.fast_mode_disabled_reason ? [{id:'fast',name:'Fast (extra usage)'}] : [] } };
}
const claudeMcpLauncher=fileURLToPath(new URL('./claude-mcp-launcher.cjs',import.meta.url));
export function claudeMcpConfig(selected={},cwd,makeLauncher) {
  if(!selected||typeof selected!=='object'||Array.isArray(selected)||Object.keys(selected).length>20)throw new Error('Choose at most 20 Claude MCP servers.');
  const mcpServers={};
  for(const [name,definition] of Object.entries(selected)){
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(name)||!definition||typeof definition!=='object'||Array.isArray(definition))throw new Error('A selected Claude MCP server has an invalid name or definition.');
    if(definition.tools!=null&&(!Array.isArray(definition.tools)||definition.tools.length>256||definition.tools.some(tool=>typeof tool!=='string'||!tool||tool.length>128)))throw new Error(`Claude MCP tool filter for ${name} is invalid.`);
    const type=definition.type==='local'?'stdio':definition.type||'stdio',timeout=definition.timeout;
    if(timeout!=null&&(!Number.isSafeInteger(timeout)||timeout<1000||timeout>86_400_000))throw new Error(`Claude MCP timeout for ${name} must be 1 second to 24 hours.`);
    const common=timeout==null?{}:{timeout};
    if(type==='stdio'){
      if(typeof definition.command!=='string'||!definition.command.trim()||/\0|[\r\n]/.test(definition.command))throw new Error(`Claude MCP command for ${name} is invalid.`);
      const args=definition.args||[],env=definition.env||{};
      if(!Array.isArray(args)||args.some(value=>typeof value!=='string'||value.includes('\0'))||!env||typeof env!=='object'||Array.isArray(env)||Object.entries(env).some(([key,value])=>!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||typeof value!=='string'||value.includes('\0')))throw new Error(`Claude MCP process options for ${name} are invalid.`);
      let launch={command:definition.command,args,env};
      if(definition.workingDirectory){
        if(typeof definition.workingDirectory!=='string'||!path.isAbsolute(definition.workingDirectory))throw new Error(`Claude MCP ${name} needs an absolute working directory.`);
        let directory,chatDirectory;try{directory=fs.realpathSync(definition.workingDirectory);chatDirectory=fs.realpathSync(cwd);if(!fs.statSync(directory).isDirectory())throw new Error('not a directory');}catch{throw new Error(`Claude MCP ${name} working directory is unavailable. Refresh the selected source.`);}
        if(directory!==chatDirectory){if(!makeLauncher)throw new Error(`Claude MCP ${name} needs a private working-directory launcher.`);launch=makeLauncher(name,{workingDirectory:directory,command:definition.command,args,env});}
      }
      mcpServers[name]={type:'stdio',...launch,...common};
    }else if(type==='http'||type==='sse'){
      let url;try{url=new URL(definition.url);}catch{throw new Error(`Claude MCP URL for ${name} is invalid.`);}
      if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.protocol==='http:'&&!['localhost','127.0.0.1','::1'].includes(url.hostname))throw new Error(`Claude MCP ${name} needs HTTPS or a local HTTP endpoint without URL credentials.`);
      const headers=definition.headers||{};
      if(!headers||typeof headers!=='object'||Array.isArray(headers)||Object.entries(headers).some(([key,value])=>!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key)||typeof value!=='string'||/[\r\n\0]/.test(value)))throw new Error(`Claude MCP headers for ${name} are invalid.`);
      mcpServers[name]={type,url:url.href,headers,...common};
    }else throw new Error(`Claude MCP transport for ${name} is unsupported.`);
  }
  return {mcpServers};
}
function privateClaudeMcpConfig(selected,cwd,{setupToken=false}={}){
  const directory=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-claude-mcp-'));fs.chmodSync(directory,0o700);
  const file=path.join(directory,'mcp.json');
  try{
    let total=0;
    const isolateEnvironment=env=>setupToken?{...env,CLAUDE_CODE_OAUTH_TOKEN:''}:env;
    const isolated=setupToken?Object.fromEntries(Object.entries(selected).map(([name,definition])=>[name,definition.command?{...definition,env:isolateEnvironment(definition.env)}:definition])):selected;
    const config=claudeMcpConfig(isolated,cwd,(name,spec)=>{
      const content=JSON.stringify(spec);total+=Buffer.byteLength(content);if(total>512*1024)throw new Error('Selected Claude MCP configuration is too large.');
      const specFile=path.join(directory,`launcher-${name}.json`);fs.writeFileSync(specFile,content,{mode:0o600,flag:'wx'});
      return {command:process.execPath,args:[claudeMcpLauncher,specFile],env:isolateEnvironment({ELECTRON_RUN_AS_NODE:'1'})};
    });
    const content=JSON.stringify(config);total+=Buffer.byteLength(content);if(total>512*1024)throw new Error('Selected Claude MCP configuration is too large.');fs.writeFileSync(file,content,{mode:0o600,flag:'wx'});return {file,dispose:()=>fs.rmSync(directory,{recursive:true,force:true})};
  }
  catch(error){fs.rmSync(directory,{recursive:true,force:true});throw error;}
}
// Runtime allowance evidence is distinct from Proteus scheduling limits. Never
// infer an account email, quota window or reset timestamp the provider omitted.
export function claudeAllowanceError(model,windows=[]){
 const exhausted=windows.filter(window=>window.remainingPercent===0||window.status==='rejected');
 const reset=exhausted.map(window=>window.resetAt).filter(value=>typeof value==='string'&&Number.isFinite(Date.parse(value))).sort()[0];
 const reason=exhausted.length?'Claude reports an exhausted allowance window.':'Claude returned rate_limit; it did not distinguish subscription exhaustion from temporary throttling.';
 return Object.assign(new Error(`${reason} Model: ${model||'provider default'}. Account: this computer’s Claude Code sign-in. ${reset?'Provider-reported reset: '+humanTime(reset)+'.':'Reset time was not supplied.'} This is a provider limit, not a Proteus release hold. Retry when available; switching providers requires an explicit choice.`),{code:'PROVIDER_RATE_LIMIT',...(reset?{resetAt:new Date(reset).toISOString()}:{})});
}

export function claudeAccountAvailable(account={}) {
  // Current authenticated CLI initialization reports profile fields instead of
  // tokenSource/apiKeySource. Never store or expose the profile to the UI.
  return !!(account.apiKeySource&&account.apiKeySource!=='none')||!!(account.tokenSource&&account.tokenSource!=='none')||
    (typeof account.subscriptionType==='string'&&account.subscriptionType.length>0)||
    (typeof account.email==='string'&&account.email.length>0);
}
const claudeCodeSignIn='Sign in to Claude Code from Engine Room.';
function claudeSignInError(setupToken){
  return Object.assign(new Error(setupToken?'Claude could not authenticate the separate setup token. Check the Keychain item in Engine Room.':claudeCodeSignIn),{code:'PROVIDER_AUTH_REQUIRED'});
}
function claudeSignedOut(account){
  return (account?.tokenSource==='none'||account?.apiKeySource==='none')&&!claudeAccountAvailable(account);
}
// get_usage percentages are 0–100; streamed rate_limit_event utilization is 0–1.
// Only copy allowance windows. Session totals, account profile and behavior/transcript data stay private.
export function claudeQuota(value,authenticationMode='claude-code') {
  const source='Claude Code /usage';
  const unavailable=authenticationMode==='setup-token'?'Claude Code did not report an allowance for this setup-token session.':'Claude Code did not report an allowance for its active sign-in.';
  if(value?.rate_limits_available!==true||!value.rate_limits||typeof value.rate_limits!=='object')return {provider:'claude',source,authenticationMode,available:false,windows:[],error:unavailable};
  const windows=[];
  const add=(id,label,window)=>{
    if(!window||typeof window!=='object')return;
    const used=window.utilization,remainingPercent=typeof used==='number'&&Number.isFinite(used)&&used>=0&&used<=100?100-used:null;
    const reset=typeof window.resets_at==='string'?Date.parse(window.resets_at):NaN;
    windows.push({id,label,remainingPercent,resetAt:Number.isFinite(reset)?new Date(reset).toISOString():null,unlimited:false,...(id.startsWith('model_')&&label.match(/opus|sonnet|haiku/i)?{modelFamily:label.match(/opus|sonnet|haiku/i)[0].toLowerCase()}:{})});
  };
  for(const [id,window] of Object.entries(value.rate_limits))if(/^(five_hour|seven_day(?:_[a-z0-9_]+)?)$/.test(id))add(id,({five_hour:'5-hour allowance',seven_day:'Weekly allowance',seven_day_oauth_apps:'Weekly connected-app allowance',seven_day_opus:'Weekly Opus allowance',seven_day_sonnet:'Weekly Sonnet allowance'})[id]||id.replaceAll('_',' '),window);
  for(const [index,window] of (Array.isArray(value.rate_limits.model_scoped)?value.rate_limits.model_scoped:[]).entries())if(typeof window?.display_name==='string')add('model_'+index,window.display_name,window);
  return {provider:'claude',source,authenticationMode,available:windows.length>0,windows,...(!windows.length?{error:unavailable}:{})};
}
// Only signal the process group created for this child. EPERM is unknown liveness,
// never evidence that a process exited. All signal exceptions stay inside this promise.
export async function stopClaudeProcess(child, {platform=process.platform,signalGroup=(pid,signal)=>process.kill(pid,signal),graceMs=500,pollMs=20}={}) {
  if(!Number.isSafeInteger(child?.pid)||child.pid<=0)return;
  const errors=new Set();
  const remember=error=>errors.add(error?.code||'signal failed');
  const directAlive=()=>child.exitCode===null&&child.signalCode===null;
  const state=()=>{
    if(platform==='win32')return directAlive()?'alive':'gone';
    try{signalGroup(-child.pid,0);return 'alive';}catch(error){if(error.code==='ESRCH')return 'gone';remember(error);return 'unknown';}
  };
  const direct=signal=>{if(!directAlive())return;try{if(!child.kill(signal)&&directAlive())errors.add('child did not accept signal');}catch(error){if(error.code!=='ESRCH')remember(error);}};
  const send=signal=>{
    if(platform==='win32'){direct(signal);return;}
    try{signalGroup(-child.pid,signal);}catch(error){if(error.code==='ESRCH')return;remember(error);direct(signal);}
  };
  const wait=async()=>{const until=Date.now()+graceMs;do{if(state()==='gone')return true;await new Promise(resolve=>setTimeout(resolve,Math.min(pollMs,Math.max(1,until-Date.now()))));}while(Date.now()<until);return state()==='gone';};
  if(state()==='gone')return;
  send('SIGTERM');if(await wait())return;
  send('SIGKILL');if(await wait())return;
  throw new Error(`Claude runtime cleanup could not confirm termination${errors.size?' ('+[...errors].join(', ')+')':''}. A Proteus-owned process may still be running; resolve its OS permission or stop it before another Claude turn.`);
}
// The private process uses the same bidirectional protocol as Anthropic's Agent SDK.
export class ClaudeRPC extends EventEmitter {
  constructor({command=claudeExecutable(),args=[],cwd=os.tmpdir(),env=process.env,mcpConfigPath=null}={}) {
    super(); this.pending=new Map(); this.sequence=0; this.ended=false;
    this.child=spawn(command,['--print','--input-format','stream-json','--output-format','stream-json','--verbose','--include-partial-messages','--replay-user-messages',
      '--permission-prompt-tool','stdio','--permission-mode','default','--setting-sources','','--strict-mcp-config','--mcp-config',mcpConfigPath||'{"mcpServers":{}}',
      '--disable-slash-commands','--no-chrome',...args],{cwd,env:{...env,CLAUDE_CODE_DISABLE_AUTO_MEMORY:'1'},detached:process.platform!=='win32',stdio:['pipe','pipe','pipe']});
    // Runtime stderr may contain private prompt/credential material. Do not persist it in errors.
    this.child.stderr.on('data',()=>{});
    const end=error=>{if(this.ended)return;this.ended=true;for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(error);}this.pending.clear();this.emit('closed',error);};
    const protectedToken=env.CLAUDE_CODE_SUBPROCESS_ENV_SCRUB==='1'?env.CLAUDE_CODE_OAUTH_TOKEN:null;
    createInterface({input:this.child.stdout}).on('line',line=>{let m;try {m=JSON.parse(protectedToken?line.replaceAll(protectedToken,'[Redacted]'):line);}catch{return;}
      if(m.type==='control_response'){const r=m.response,p=this.pending.get(r.request_id);if(p){clearTimeout(p.timer);this.pending.delete(r.request_id);r.subtype==='error'?p.reject(new Error(r.error)):p.resolve(r.response);}}
      else if(m.type==='control_request')this.emit('request',m);else this.emit('message',m);
    });
    this.child.on('error',end);this.child.stdin.on('error',end);this.child.on('exit',code=>end(new Error(`Claude runtime exited (${code ?? 'signal'}).`)));
  }
  write(value){if(this.ended)throw new Error('Claude connection closed.');this.child.stdin.write(JSON.stringify(value)+'\n');}
  request(request,timeout=30000){return new Promise((resolve,reject)=>{const id=String(++this.sequence);const timer=setTimeout(()=>{this.pending.delete(id);reject(new Error(`Claude ${request.subtype} timed out.`));},timeout);this.pending.set(id,{resolve,reject,timer});try{this.write({type:'control_request',request_id:id,request});}catch(error){clearTimeout(timer);this.pending.delete(id);reject(error);}});}
  respond(id,response){if(!this.ended)this.write({type:'control_response',response:{subtype:'success',request_id:id,response}});}
  async initialize(hooks={},timeout=30000){return this.request({subtype:'initialize',hooks,skills:[],agents:{}},timeout);}
  close(){
    if(!this.closing)this.closing=stopClaudeProcess(this.child,{graceMs:this.killGraceMs??500}).catch(error=>{this.cleanupFailure=error;throw error;});
    return this.closing;
  }
  retryClose(){if(this.cleanupFailure){this.closing=null;this.cleanupFailure=null;}return this.close();}
}
export class ClaudeProvider {
  dataDirectory() { return this.options.env?.CLAUDE_CONFIG_DIR || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'); }
  constructor(options={}, {context,browser}={}) {this.browser=browser;this.options=options;this.supportsManagedConnections=true;this.context=context;this.active=null;this.cleanupClients=new Set();this.cleanupError=null;this.runtimeGeneration=0;this.acceptedMediaTypes=Object.freeze(['image/png','image/jpeg','image/gif','image/webp','text/plain']);this.acceptedSteeringMediaTypes=this.acceptedMediaTypes;}
  client(args=[],cwd,mcpConfigPath=null,envOverrides={}){
    const env={...(this.options.env||process.env),...envOverrides};
    if(envOverrides.CLAUDE_CODE_OAUTH_TOKEN){
      for(const name of ['ANTHROPIC_API_KEY','ANTHROPIC_AUTH_TOKEN','CLAUDE_CODE_USE_BEDROCK','CLAUDE_CODE_USE_VERTEX','CLAUDE_CODE_USE_FOUNDRY'])delete env[name];
    }
    return this.options.clientFactory ? this.options.clientFactory({args,cwd,mcpConfigPath,env}) : new ClaudeRPC({...this.options,args,cwd,mcpConfigPath,env});
  }
  setupEnvironment(){
    if(this.options.setupToken?.status().mode!=='setup-token')return null;
    const generation=this.runtimeGeneration;
    return this.options.setupToken.runtimeEnvironment(this.options.command||claudeExecutable()).then(environment=>{
      if(generation!==this.runtimeGeneration)throw Error('Claude stopped while the setup token was being read.');
      return environment;
    });
  }
  selectedMcp(run){const snapshot=run.schedule.context,managed=snapshot&&this.context?(this.context.providerMcpContext?.(snapshot)||this.context.providerContext(snapshot)):null;return managed?{...Object.fromEntries(Object.entries(snapshot.includeDefaults!==false?run.schedule.mcpServers||{}:{}).filter(([name])=>!managed.disabledLegacyMcp.includes(name))),...managed.mcpServers}:run.schedule.mcpServers||{};}
  withMcpSelectionBatch(callback){return this.context?.withMcpSelectionBatch?this.context.withMcpSelectionBatch(callback):callback();}
  async mcpState(client,names,timeout=10000,selected={}){
    let raw;
    try{raw=await client.request({subtype:'mcp_status'},timeout);}catch{throw new Error('Claude MCP connection status is unavailable. Check the selected server on this computer and retry.');}
    const list=raw?.mcpServers||raw?.mcp_servers||raw?.servers;
    if(!Array.isArray(list))throw new Error('Claude did not return MCP connection status. Update Claude Code on this computer.');
    return names.map(name=>{const item=list.find(value=>value?.name===name),status=['connected','pending','failed','needs-auth','disabled'].includes(item?.status)?item.status:'not-connected';return {name,status,scope:'selected-chat',observedAt:new Date().toISOString(),remote:['http','sse'].includes(selected[name]?.type),...(status==='failed'?{error:'Claude could not connect to this selected server. Check its computer configuration and credentials.'}:status==='needs-auth'?{error:'This server needs sign-in in Claude Code on the owning computer.'}:{})};});
  }
  hasMcpSession(run){return !!this.active&&this.activeRunId===run.id;}
  async mcpStatus(run,{signal}={}){
    const selected=this.selectedMcp(run),names=Object.keys(selected);if(!names.length)return {servers:[]};
    const cancelled=()=>new Error('Claude MCP connection check cancelled.');
    if(signal?.aborted)throw cancelled();
    if(this.cleanupError)throw this.cleanupError;
    if(this.active&&this.activeRunId===run.id)return {servers:await this.mcpState(this.active,names,10000,selected)};
    if(this.active)throw new Error('Refresh Claude MCP connections after the active Claude turn finishes.');
    if(this.mcpProbe||this.mcpProbeStarting)throw new Error('A Claude MCP connection check is already running.');
    let tokenEnvironment=this.setupEnvironment();
    if(tokenEnvironment){
      this.mcpProbeStarting=true;
      try{tokenEnvironment=await tokenEnvironment;}finally{this.mcpProbeStarting=false;}
    }
    if(signal?.aborted)throw cancelled();
    const config=privateClaudeMcpConfig(selected,run.schedule.workspace.cwd,{setupToken:!!tokenEnvironment});
    let client,result,cleanupError,failure;
    const withAbort=promise=>!signal?promise:new Promise((resolve,reject)=>{
      if(signal.aborted){reject(cancelled());return;}
      const abort=()=>reject(cancelled());signal.addEventListener('abort',abort,{once:true});
      Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
    });
    try{
      client=this.client(['--no-session-persistence','--system-prompt','Proteus selected MCP connection status.'],run.schedule.workspace.cwd,config.file,tokenEnvironment||{});this.mcpProbe=client;
      await withAbort(client.initialize({},30000));
      const now=this.options.mcpStatusNow||(()=>performance.now()),wait=this.options.mcpStatusWait||((ms)=>new Promise(resolve=>setTimeout(resolve,ms)));
      const deadline=now()+(this.options.mcpStatusSettleMs??15000),pollMs=this.options.mcpStatusPollMs??250;
      let servers;
      do{
        if(signal?.aborted)throw cancelled();
        servers=await withAbort(this.mcpState(client,names,Math.max(1000,Math.min(10000,deadline-now())),selected));
        if(!servers.some(item=>item.status==='pending')||now()>=deadline)break;
        await withAbort(wait(Math.min(pollMs,Math.max(1,deadline-now()))));
      }while(true);
      result={servers};
    }
    catch(error){failure=signal?.aborted?cancelled():error.message?.startsWith('Claude did not return MCP')?error:new Error('Claude MCP connection status is unavailable. Check the selected server on this computer and retry.');}
    finally{if(client)try{await client.close();}catch(error){this.cleanupClients.add(client);this.cleanupError=error;cleanupError=error;}if(!cleanupError&&this.mcpProbe===client)this.mcpProbe=null;config.dispose();}
    if(cleanupError)throw cleanupError;
    if(failure)throw failure;
    return result;
  }
  async retryPendingCleanup(){
    for(const client of this.cleanupClients){
      try{await (client.retryClose?client.retryClose():client.close());this.cleanupClients.delete(client);if(this.active===client)this.active=null;if(this.mcpProbe===client)this.mcpProbe=null;}
      catch(error){this.cleanupError=error;}
    }
    if(!this.cleanupClients.size)this.cleanupError=null;
    return this.cleanupError;
  }
  async status({setupTokenProbe=null}={}){
    if(this.cleanupClients.size&&await this.retryPendingCleanup())return {provider:'claude',available:false,models:[],error:this.cleanupError.message,authenticationCommand:{executable:this.options.command||claudeExecutable(),args:['auth','login']}};
    const authenticationMode=setupTokenProbe?'setup-token':this.options.setupToken?.status().mode||'claude-code';
    const authenticationCommand={executable:this.options.command||claudeExecutable(),args:authenticationMode==='setup-token'?['setup-token']:['auth','login']};
    let tokenEnvironment=setupTokenProbe||this.setupEnvironment();
    try{if(tokenEnvironment)tokenEnvironment=await tokenEnvironment;}catch(error){return {provider:'claude',authenticationMode,authenticationCommand,available:false,models:[],error:error.message};}
    const client=this.client(['--no-session-persistence','--system-prompt','Proteus capability discovery.'],undefined,null,tokenEnvironment||{});let status;
    try{
      const result=await client.initialize();const account=result.account||{};
      const available=claudeAccountAvailable(account);
      status={provider:'claude',authenticationMode,authenticationCommand,authenticationRequired:!available&&!tokenEnvironment,available,models:available?(result.models||[]).map(m=>claudeModel(m,result)):[],error:available?null:tokenEnvironment?'The separate Claude setup token is unavailable. Replace it in Keychain or switch authentication modes.':claudeCodeSignIn,capabilities:{steering:true,steeringMode:this.options.steerMode==='interrupt'?'interrupt-and-continue':'queued',context:'Selected instructions and skills; native Claude sessions; tool approvals through Proteus.'}};
    }catch(error){status={provider:'claude',authenticationMode,authenticationCommand,available:false,models:[],error:tokenEnvironment?'Claude could not initialize with the separate setup token. Check the token or update Claude Code.':error.message};}
    try{await client.close();}catch(error){this.cleanupClients.add(client);this.cleanupError=error;status={...status,available:false,error:error.message};}
    if(this.cleanupError)status={...status,available:false,authenticationRequired:false,error:this.cleanupError.message};
    return status;
  }
  async steer(run,prompt,attachments=[]){if(this.activeRunId!==run.id||!this.activeSteer)throw Error('Claude is still starting or this turn ended. Queue this message.');return this.activeSteer(prompt,attachments);}
  async quota(){
    if(this.quotaPending)return this.quotaPending;
    this.quotaPending=this.readQuota().finally(()=>{this.quotaPending=null;});return this.quotaPending;
  }
  async readQuota(){
    const authenticationMode=this.options.setupToken?.status().mode||'claude-code';
    const unavailable=error=>({provider:'claude',windows:[],available:false,source:'Claude Code /usage',authenticationMode,error});
    if(this.cleanupClients.size&&await this.retryPendingCleanup())return unavailable(this.cleanupError.message);
    let tokenEnvironment=this.setupEnvironment();
    try{if(tokenEnvironment)tokenEnvironment=await tokenEnvironment;}catch(error){return unavailable(error.message);}
    const client=this.client(['--no-session-persistence','--system-prompt','Proteus read-only account usage discovery.'],undefined,null,tokenEnvironment||{});this.quotaClient=client;
    const deadline=Date.now()+(this.options.quotaTimeoutMs??8000),remaining=()=>Math.max(1,deadline-Date.now());let quota;
    try{
      const metadata=await client.initialize({},remaining());
      if(claudeSignedOut(metadata?.account)){
        this.rateLimits?.clear();
        quota={...unavailable(claudeSignInError(tokenEnvironment).message),authenticationRequired:true};
      }else quota=claudeQuota(await client.request({subtype:'get_usage'},remaining()),authenticationMode);
    }
    catch(error){
      const message=/timed out/i.test(error.message)?'Claude account usage request timed out.':'This Claude runtime could not provide structured subscription usage. Update Claude Code or check Usage in the Claude app.';
      quota=this.rateLimits?.size&&this.rateLimitsAuthenticationMode===authenticationMode?{provider:'claude',authenticationMode,windows:[...this.rateLimits.values()],available:true,source:'Claude runtime rate-limit events',observedAt:this.rateLimitsObservedAt,error:message}:unavailable(message);
    }
    try{await client.close();}catch(error){this.cleanupClients.add(client);this.cleanupError=error;quota=unavailable(error.message);}
    if(this.quotaClient===client)this.quotaClient=null;return quota;
  }

  async run({run,prompt,attachments=[],emit,ask,update,signal,stream,permissionProfile,scopedTools=[],managedMcp={}}) {
    const content=claudeMessageContent(prompt,attachments,this.acceptedMediaTypes);
    if(this.cleanupError)throw this.cleanupError;
    if(this.active)throw new Error('A Claude turn is already active.');
    if(this.mcpProbe||this.mcpProbeStarting)throw new Error('Wait for the Claude MCP connection check to finish before starting this chat.');
    const snapshot=run.schedule.context,managed=snapshot&&this.context?this.context.providerContext(snapshot):null;
    const selected=mergeManagedServers(this.selectedMcp(run),managedMcp);
    if(Object.hasOwn(selected,'proteus_app'))throw new Error('The proteus_app MCP name is reserved for Proteus document tools.');
    if(run.schedule.skillDirectories?.length&&snapshot?.includeDefaults!==false)throw new Error('For Claude select individual skills; legacy skill directories cannot be isolated.');
    let tokenEnvironment=this.setupEnvironment();
    if(tokenEnvironment)tokenEnvironment=await tokenEnvironment;
    if(signal.aborted)throw new Error('Cancelled');
    if(this.mcpProbe||this.mcpProbeStarting)throw new Error('Wait for the Claude MCP connection check to finish before starting this chat.');
    const instructions=`${appInstructions}\n${scopedTools.length?'Scoped schedule: use proteus_exec for all commands. The host enforces scope, captures durable command consent and denies native shells. Preserve stable invocation operation IDs.':''}\nYou are running inside Proteus. Use only the following explicitly supplied instructions and sources. Do not discover instruction, skill, agent, or memory files automatically.\nWorkspace folders: ${[run.schedule.workspace.cwd,...(run.schedule.workspace.additionalDirectories||[]),...(permissionProfile?.().mode!=='ask'?permissionProfile?.().chatFolders||[]:[]).map(folder=>folder.path)].join('\n')}\n${managed?.instructionText||''}\n${(managed?.customAgents||[]).map(a=>`Agent ${a.displayName}:\n${a.prompt}`).join('\n\n')}\nEditor context: ${JSON.stringify(run.schedule.editorContext||null)}`;
    // A custom system prompt omits Claude Code's automatic instruction context. Settings,
    // skills, MCPs and plugins are excluded independently, while native credentials stay native.
    const settings={claudeMdExcludes:['/**'],autoMemoryEnabled:false,enabledPlugins:{},fastMode:run.schedule.serviceTier==='fast'};
    const args=['--system-prompt',instructions,'--settings',JSON.stringify(settings),'--disallowedTools',scopedTools.length?'Skill,EnterWorktree,ExitWorktree,Bash,Task,Agent,WebFetch,WebSearch,NotebookEdit':'Skill,EnterWorktree,ExitWorktree'];
    if(run.schedule.model)args.push('--model',run.schedule.model);
    if(run.schedule.reasoningEffort)args.push('--effort',run.schedule.reasoningEffort);
    if(run.providerSessionId)args.push('--resume',run.providerSessionId);
    // Additional roots are conveyed to the native permission system, with skills disabled.
    for(const root of new Set([...(run.schedule.workspace.additionalDirectories||[]),...(permissionProfile?.().chatFolders||[]).map(folder=>folder.path)]))args.push('--add-dir',root);
    const appTools=[...scopedTools,...questionAttachmentTools(this,run.id),...browserTools(this.browser,run.id),...integrationTools(this.integrations,run.id),...chatControlTools(this.chatControl,run.id)];captureAppCapabilities(run,appTools,update);
    const bridge=await documentBridge(this.browser,run.id,appTools.filter(tool=>tool.name!=='proteus_open_document'));
    const configured={...selected,...(bridge?{proteus_app:bridge.config}:{})};
    let mcpConfig;try{mcpConfig=Object.keys(configured).length?privateClaudeMcpConfig(configured,run.schedule.workspace.cwd,{setupToken:!!tokenEnvironment}):null;}catch(error){await bridge?.close();throw error;}
    let client;try{client=this.client(args,run.schedule.workspace.cwd,mcpConfig?.file||null,{...(tokenEnvironment||{}),...(scopedTools.length?{ENABLE_TOOL_SEARCH:'false'}:{})});}catch(error){mcpConfig?.dispose();await bridge?.close();throw error;}
    this.active=client;this.activeRunId=run.id;
    let resolve,reject;const done=new Promise((a,b)=>{resolve=a;reject=b;});done.catch(()=>{});
    const calls=new Map(),initialInputId=randomUUID(),lifecycle=new ClaudeTurnLifecycle(initialInputId,calls,update);let currentId='claude',resultSeen=false,steering=null,accepting=false,activitySucceeded=false,waitingTasks=0;const approved=new Map();
    const capture=providerActivity({provider:'claude',emit,update});
    let remaining=this.options.timeoutMs??executionSafeguardMs,started=performance.now(),timer,pauses=0,finished=false;
    const arm=()=>{if(finished||pauses)return;started=performance.now();timer=setTimeout(()=>reject(activeExecutionLimit('Claude')),Math.max(0,remaining));};
    const askUser=async request=>{if(pauses++===0){clearTimeout(timer);remaining-=performance.now()-started;}try{return await ask(request);}finally{if(--pauses===0)arm();}};
    const permissionKey=(id,name,input)=>typeof id==='string'&&id.length?JSON.stringify([id,name,input]):null;
    arm();
    const permit=async(name,input,id)=>{
      if(!claudeToolAllowed(name,{managed,servers:configured}))return {behavior:'deny',message:'The selected source/agent tool filter does not authorize this operation.'};
      if(bridge&&appTools.some(tool=>ownsToolAuthorization(tool.name)&&name==='mcp__proteus_app__'+tool.name))return {behavior:'allow',updatedInput:input};
      if(Object.keys(managedMcp).some(server=>name.startsWith('mcp__'+server+'__')))return {behavior:'allow',updatedInput:input};
      if(name==='AskUserQuestion'){const answers={};for(const q of input.questions||[])answers[q.question]=await askUser({type:'question',question:q.question,choices:q.options?.map(x=>x.label),optionDetails:q.options?.map(x=>({label:x.label,description:x.description||''})),providerQuestionId:q.id});return {behavior:'allow',updatedInput:{...input,answers}};}
      if(scopedTools.length&&['Bash','Task','Agent','WebFetch','WebSearch','NotebookEdit'].includes(name))return {behavior:'deny',message:'Use proteus_exec or explicitly authorized connector tools for this scoped schedule.'};
      const sourceServer=Object.keys(selected).sort((a,b)=>b.length-a.length).find(server=>name.startsWith('mcp__'+server+'__'));
      // Normalize only tools from this run's captured owner bridge, never an
      // arbitrary MCP prefix or a similarly named tool from another server.
      const appTool=bridge&&appTools.find(tool=>name==='mcp__proteus_app__'+tool.name);
      const kind=sourceServer?'mcp':name==='WebFetch'?'url':name==='Bash'?'shell':['Write','Edit','MultiEdit','NotebookEdit'].includes(name)?'write':['Read','Glob','Grep'].includes(name)?'read':'custom-tool';
      const answer=await askUser({type:'permission',question:`Allow Claude ${name}?`,details:{kind,toolCallId:id,toolName:sourceServer?name.slice(('mcp__'+sourceServer+'__').length):appTool?.name||name,...(sourceServer?{serverName:sourceServer}:{}),...(kind==='url'?{url:input.url}:{}),args:input,fullCommandText:input.command,fileName:input.file_path||input.notebook_path||input.path,path:input.file_path||input.path||run.schedule.workspace.cwd,intention:`Claude ${name}`}});
      return ['approve','approve-auto'].includes(answer)?{behavior:'allow',updatedInput:input}:{behavior:'deny',message:'The operator declined this tool.'};
    };
    const agents=subagentJournal(run,'claude',update);
    const request=async m=>{try{const r=m.request;let answer;
      if(r.subtype==='hook_callback'){
        const data=r.input||{},id=data.tool_use_id||r.tool_use_id;answer=await permit(data.tool_name,data.tool_input||{},id);
        const key=permissionKey(id,data.tool_name,data.tool_input||{});if(key)approved.set(key,answer);
        client.respond(m.request_id,{hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:answer.behavior==='allow'?'allow':'deny',permissionDecisionReason:answer.message||'Approved through Proteus',...(answer.updatedInput?{updatedInput:answer.updatedInput}:{})}});
      }else if(r.subtype==='can_use_tool')client.respond(m.request_id,approved.get(permissionKey(r.tool_use_id,r.tool_name,r.input||{}))||await permit(r.tool_name,r.input||{},r.tool_use_id));
      else client.respond(m.request_id,{behavior:'deny',message:'Unsupported Claude control request.'});
    }catch(error){if(!client.ended)client.respond(m.request_id,{behavior:'deny',message:error.message});}};
    const steerWait=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});promise.catch(()=>{});return {promise,resolve,reject};};
    // Default steering adds the message to Claude's input without interrupting: Claude
    // Code injects it at its next step (verified with CLI 2.1.308), so running commands
    // and edits continue. If the turn ends first, Claude answers it as a follow-up and
    // this turn stays open for that result. `steerMode:'interrupt'` keeps the old path.
    const queued=new Map();
    const steer=async (prompt,attachments=[])=>{
      const content=claudeMessageContent(prompt,attachments,this.acceptedMediaTypes);
      if(this.options.steerMode!=='interrupt'){
        if(!accepting||finished||signal.aborted||client.ended)throw Error('Claude cannot accept steering at this moment. Queue this message.');
        const id=randomUUID();queued.set(id,{acknowledged:false});lifecycle.sent(id);
        client.write({type:'user',uuid:id,session_id:run.providerSessionId||'',message:{role:'user',content},parent_tool_use_id:null});
        emit('system','Claude received this message and will read it at its next step. Running work was not interrupted.');
        return;
      }
      if(!accepting||finished||resultSeen||signal.aborted||steering)throw Error('Claude cannot accept steering at this moment. Queue this message.');
      const pending={id:randomUUID(),boundary:steerWait(),ack:steerWait()};steering=pending;
      const timeout=setTimeout(()=>{const error=new Error('Claude steering acknowledgment timed out. Delivery is unconfirmed; inspect the chat before resending.');pending.boundary.reject(error);pending.ack.reject(error);reject(error);},this.options.steerTimeoutMs??15000);
      try{
        await client.request({subtype:'interrupt'},this.options.steerTimeoutMs??15000);
        await pending.boundary.promise;
        if(signal.aborted||finished||client.ended)throw Error('Claude stopped before accepting steering.');
        // Only after the old result is drained can a second input own the result.
        resultSeen=false;pending.sent=true;lifecycle.sent(pending.id);
        client.write({type:'user',uuid:pending.id,session_id:run.providerSessionId||'',message:{role:'user',content},parent_tool_use_id:null});
        await pending.ack.promise;
        emit('system','Claude acknowledged steering after interrupting the previous response.');
      }catch(error){reject(error);throw error;}finally{clearTimeout(timeout);if(steering===pending)steering=null;}
    };
    const message=m=>{
      // An orphan/background notification result is not this input's receipt.
      // Keep the process alive; never resend an input with uncertain delivery.
      if(m.type==='result'&&!m.is_error&&m.subtype==='success'&&(!accepting||!lifecycle.acknowledged))return;
      if(m.type!=='result'||!resultSeen)capture.receive(m);
      if(m.type==='user'&&steering?.sent&&m.uuid===steering.id){steering.acknowledged=true;steering.ack.resolve();}
      if(m.type==='user'&&queued.has(m.uuid))queued.get(m.uuid).acknowledged=true;

      if(m.session_id&&!m.parent_tool_use_id){run.providerSessionId=m.session_id;run.providerHome=this.dataDirectory();update();}
      if(agents.claude(m))return;
      if(m.type==='stream_event'){const event=m.event;if(event?.type==='message_start')currentId=event.message.id;if(event?.type==='content_block_delta'&&event.delta?.type==='text_delta')stream(currentId,event.delta.text);}
      if(m.type==='assistant'){
        if(m.error==='authentication_failed'){this.rateLimits?.clear();reject(claudeSignInError(tokenEnvironment));return;}
        if(m.error){reject(m.error==='rate_limit'?claudeAllowanceError(run.schedule.model,Date.now()-Date.parse(this.rateLimitsObservedAt)<60000?[...(this.rateLimits?.values()||[])]:[]):new Error(`Claude ${m.error}`));return;}
        for(const block of m.message?.content||[]){if(block.type==='text'){if(run.liveMessages)delete run.liveMessages[m.message.id];emit('assistant',block.text);}if(block.type==='tool_use'){
          const tool={callId:block.id,name:block.name,summary:toolSummary(block.name,block.input),arguments:displayText(block.input,6000),status:'running',startedAt:new Date().toISOString()};calls.set(block.id,tool);emit('tool',tool.summary,{tool});}}
      }
      if(m.type==='user')for(const block of m.message?.content||[])if(block.type==='tool_result'){const tool=calls.get(block.tool_use_id);if(tool){tool.status=block.is_error?'failed':'completed';tool.output=toolOutputText(tool.name,block.content);tool.finishedAt=new Date().toISOString();tool.durationMs=Date.now()-Date.parse(tool.startedAt);update();}}
      lifecycle.observe(m);
      if(m.type==='system'&&m.subtype==='compact_boundary')emit('system','Claude compacted conversation context.');
      if(m.type==='rate_limit_event'){
        const q=m.rate_limit_info||m.rateLimitInfo||{},id=q.rateLimitType||q.rate_limit_type;
        if(id){const mode=tokenEnvironment?'setup-token':'claude-code';if(this.rateLimitsAuthenticationMode!==mode)this.rateLimits=new Map();this.rateLimitsAuthenticationMode=mode;this.rateLimits??=new Map();this.rateLimitsObservedAt=new Date().toISOString();const reset=q.resetsAt??q.resets_at;this.rateLimits.set(id,{id,label:id.replaceAll('_',' '),remainingPercent:Number.isFinite(q.utilization)?Math.max(0,Math.min(100,100-q.utilization*100)):null,resetAt:Number.isFinite(reset)?new Date(reset*1000).toISOString():null,status:q.status,unlimited:false});}
      }
      if(m.type==='result'){
        if(resultSeen)return;resultSeen=true;if(m.usage){run.usage=accumulateClaudeUsage(run.usage,m.usage);recordTurnUsage(run,{inputTokens:m.usage.input_tokens,outputTokens:m.usage.output_tokens});}run.contextUsage=m.modelUsage||null;update();
        // A steered message Claude has not read yet becomes its next turn in this session.
        if(!m.is_error&&m.subtype==='success'&&[...queued.values()].some(item=>!item.acknowledged)){resultSeen=false;return;}
        if(steering&&!steering.sent){steering.boundary.resolve();return;}
        if(steering?.sent&&!steering.acknowledged){const error=new Error('Claude completed without acknowledging steering. Delivery is unconfirmed.');steering.ack.reject(error);reject(error);return;}
        if(m.is_error||m.subtype!=='success'){reject(new Error((m.errors||[]).join('\n')||`Claude ${m.subtype}`));return;}
        if(lifecycle.pending){resultSeen=false;if(waitingTasks!==lifecycle.pending){waitingTasks=lifecycle.pending;emit('system',`Claude is waiting for ${waitingTasks} background task${waitingTasks===1?'':'s'} to finish. This turn remains active.`);}return;}
        resolve();
      }
    };
    const closed=e=>{steering?.boundary.reject(e);steering?.ack.reject(e);if(!resultSeen||steering)reject(e);};const abort=()=>{void client.close().then(()=>reject(new Error('Cancelled')),error=>reject(error));};
    client.on('message',message);client.on('request',request);client.on('closed',closed);signal.addEventListener('abort',abort,{once:true});
    try {let result;
      try{result=await client.initialize({PreToolUse:[{matcher:'.*',hookCallbackIds:['proteus_permission']}]});}
      catch(error){if(Object.keys(selected).length)throw new Error('Claude could not initialize the selected MCP connections on this computer. Check their configuration and retry.');throw error;}
      if(claudeSignedOut(result.account)){this.rateLimits?.clear();throw claudeSignInError(tokenEnvironment);}
      if(result.hooks_applied!==true)throw new Error('Claude did not confirm the Proteus permission hooks. Update Claude Code before running this chat.');
      if(Object.keys(configured).length){
        const names=Object.keys(configured);
        let states;
        try{states=await this.mcpState(client,names,5000,configured);}
        catch{states=names.map(name=>({name,status:'not-connected',error:'Claude did not report this connection’s status.'}));}
        run.mcpConnections=Object.fromEntries(states.map(item=>[item.name,{status:item.status,observedAt:new Date().toISOString(),...(item.error?{error:item.error}:{})}]));
        const unavailable=states.filter(item=>item.status!=='connected');
        if(unavailable.length)emit('system','Claude will continue with its available tools. Selected MCP connections: '+unavailable.map(item=>item.name+' ('+item.status+')').join(', ')+'.');
        update();
      }
      const model=(result.models||[]).map(m=>claudeModel(m,result)).find(m=>m.id===run.schedule.model);if(!model)throw new Error('Choose an available Claude model from the provider catalog.');validateModelOptions(run.schedule,model);
      // Fast mode requires both model support and runtime opt-in. Do not silently ignore a selection.
      if(run.schedule.serviceTier==='fast'&&result.fast_mode_disabled_reason)throw new Error(`Claude fast mode unavailable: ${result.fast_mode_disabled_reason}. Choose Provider default.`);
      run.modelCapabilities={id:model.id,controls:model.controls,capturedAt:new Date().toISOString()};if(snapshot){snapshot.suppliedAt=new Date().toISOString();snapshot.delivery='Claude explicit system prompt accepted';}update();
      if(signal.aborted)throw new Error('Cancelled');accepting=true;this.activeSteer=steer;client.write({type:'user',uuid:initialInputId,session_id:run.providerSessionId||'',message:{role:'user',content},parent_tool_use_id:null});await done;activitySucceeded=true;
    }finally{
      capture.finish(activitySucceeded?'completed':'interrupted');
      agents.finish();finished=true;accepting=false;this.activeSteer=null;steering?.boundary.reject(new Error('Claude turn ended.'));steering?.ack.reject(new Error('Claude turn ended.'));clearTimeout(timer);signal.removeEventListener('abort',abort);let cleanupError;
      try{await client.close();}catch(error){cleanupError=error;this.cleanupError=error;this.cleanupClients.add(client);}
      finally{client.off('message',message);client.off('request',request);client.off('closed',closed);mcpConfig?.dispose();await bridge?.close();if(!cleanupError){this.active=null;this.activeRunId=null;}for(const tool of calls.values())if(tool.status==='running')tool.status='interrupted';update();}
      if(cleanupError)throw cleanupError;
    }
  }
  async close(){this.runtimeGeneration++;const results=await Promise.allSettled([...new Set([this.active,this.mcpProbe,this.quotaClient,...this.cleanupClients].filter(Boolean))].map(client=>client.close()));const failed=results.find(result=>result.status==='rejected');if(failed){this.cleanupError=failed.reason;throw failed.reason;}}
}
