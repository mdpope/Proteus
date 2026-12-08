import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import {ProviderAuthManager} from '../src/providers/provider-auth.js';
import {ModelCatalog} from '../src/models/model-catalog.js';
import {openPrivateSignIn} from '../desktop/link-routing/private-sign-in.cjs';
import {openPreferredBrowser} from '../desktop/link-routing/preferred-browser.cjs';

const run=promisify(execFile);
const until=async condition=>{for(let i=0;i<100;i++){if(condition())return;await new Promise(resolve=>setTimeout(resolve,5));}assert.fail('Provider auth state did not change.');};
const adapters=()=>({
  copilot:{dataDirectory:()=>'/synthetic/copilot-home',sessions:new Map(),status:async()=>({available:true})},
  codex:{options:{env:{CODEX_HOME:'/synthetic/codex-home'}},status:async()=>({available:true})},
  claude:{options:{command:'/synthetic/claude',env:{CLAUDE_CONFIG_DIR:'/synthetic/claude-home'}},status:async()=>({available:true})},
});

function authorizationURL() {
  const url=new URL('https://claude.com/cai/oauth/authorize');
  url.search=new URLSearchParams({
    code:'true',client_id:'9d1c250a-e61b-44d9-88ed-5944d1962f5e',response_type:'code',
    redirect_uri:'http://localhost:46321/callback',scope:'user:inference user:sessions:claude_code user:profile',
    code_challenge:'c'.repeat(43),code_challenge_method:'S256',state:'s'.repeat(43),
  });
  return url;
}

function claudeFlow(options={}) {
  const child=Object.assign(new EventEmitter(),{exitCode:null,signalCode:null});
  const exit=(code=0)=>{if(child.exitCode===null){child.exitCode=code;child.emit('close',code);}};
  const calls=[],stops=[];
  const manager=new ProviderAuthManager({
    adapters:adapters(),openExternal:async()=>{},
    spawnProcess:(command,args,options)=>{calls.push({command,args,options});return child;},
    stopProcess:()=>{stops.push('stop');exit(1);},...options,
  });
  const begin=async () => {
    assert.equal(manager.start('claude').state,process.platform==='win32'?'waiting':'starting');
    await until(()=>calls.length!==0);
    return calls[0];
  };
  return {manager,child,exit,begin,calls,stops};
}
test('Copilot signs in through an isolated SDK auth session with configured home and removes the empty session',async()=>{
  const calls=[],session={sessionId:'synthetic-auth-session',rpc:{accounts:{login:{begin:async value=>{calls.push(['begin',value]);return {flowId:'flow-1',step:{kind:'open-url',url:'https://github.com/login/oauth/authorize?client_id=synthetic'}};},advance:async()=>({kind:'completed',result:{status:'completed'}}),cancel:async()=>assert.fail('Successful login should not be cancelled')}}},disconnect:async()=>calls.push(['disconnect'])};
  const factory=directory=>{calls.push(['home',directory]);return {start:async()=>{},createSession:async options=>{calls.push(['session',options]);return session;},deleteSession:async id=>calls.push(['delete',id]),stop:async()=>calls.push(['stop'])};};
  const manager=new ProviderAuthManager({adapters:adapters(),copilotClientFactory:factory,pollMs:1});
  assert.equal(manager.start('copilot').state,'starting');await until(()=>manager.status('copilot').state==='connected');await manager.records.get('copilot').work;
  assert.deepEqual(calls[0],['home','/synthetic/copilot-home']);assert.equal(calls.find(item=>item[0]==='session')[1].enableConfigDiscovery,false);assert.deepEqual(calls.find(item=>item[0]==='begin'),['begin',{kind:'githubDotCom'}]);assert.ok(calls.some(item=>item[0]==='delete'&&item[1]==='synthetic-auth-session'));
  assert.equal(manager.status('copilot').url,undefined);assert.equal(JSON.stringify(manager.status('copilot')).includes('flow-1'),false);
});
test('Codex browser auth uses app-server start/completed/cancel only and never a model turn',async()=>{
  const calls=[];let client;
  class FakeCodex extends EventEmitter {async initialize(){calls.push(['initialize']);return this;}async request(method,args){calls.push([method,args]);if(method==='account/login/start')return {type:'chatgpt',loginId:'login-1',authUrl:'https://auth.openai.com/oauth/authorize?state=synthetic'};return {status:'cancelled'};}async close(){calls.push(['close']);}}
  const manager=new ProviderAuthManager({adapters:adapters(),codexClientFactory:options=>{assert.equal(options.env.CODEX_HOME,'/synthetic/codex-home');return client=new FakeCodex();}});
  manager.start('codex');await until(()=>manager.status('codex').state==='waiting');assert.match(manager.status('codex').url,/^https:\/\/auth\.openai\.com/);client.emit('notification',{method:'account/login/completed',params:{loginId:'login-1',success:true}});await until(()=>manager.status('codex').state==='connected');await manager.records.get('codex').work;
  assert.deepEqual(calls.map(item=>item[0]),['initialize','account/login/start','account/read','close']);
  assert.equal(calls.some(item=>item[0].startsWith('turn/')),false);
  const cancelManager=new ProviderAuthManager({adapters:adapters(),codexClientFactory:()=>client=new FakeCodex()});cancelManager.start('codex');await until(()=>cancelManager.status('codex').state==='waiting');await cancelManager.cancel('codex');assert.equal(cancelManager.status('codex').state,'cancelled');assert.ok(calls.some(item=>item[0]==='account/login/cancel'));
});
test('Claude opens its real CLI callback URL privately, focuses it on continue, and verifies exit', {skip:process.platform==='win32'}, async()=>{
  const provider=adapters();
  provider.claude.options.env.CLAUDE_CODE_OAUTH_REFRESH_TOKEN='unused-test-value';
  const opens=[],actions=[],url=authorizationURL().href;
  const {manager,exit,begin,calls}=claudeFlow({adapters:provider,openExternal:async (...args)=>{
    opens.push(args);
    return {focus:()=>{actions.push('focus');return true;},close:()=>actions.push('close')};
  }});
  const command=await begin();
  assert.equal(command.command,'/synthetic/claude');
  assert.deepEqual(command.args,['auth','login','--claudeai']);
  assert.equal(command.options.env.CLAUDE_CONFIG_DIR,'/synthetic/claude-home');
  assert.equal(command.options.env.CLAUDE_CODE_OAUTH_REFRESH_TOKEN,undefined);
  assert.deepEqual(command.options.stdio,['pipe','ignore','ignore']);
  assert.equal(manager.start('claude').state,'starting');
  assert.equal(calls.length,1);
  const opener=command.options.env.BROWSER;
  assert.equal(fs.statSync(path.dirname(opener)).mode&0o777,0o700);
  assert.ok(fs.statSync(path.join(path.dirname(opener),'request')).isFIFO());
  await run(opener,[url]);
  await until(()=>manager.status('claude').browserOpened);
  assert.deepEqual(opens,[[url,{providerId:'claude'}]]);
  assert.equal(manager.status('claude').canOpenBrowser,true);
  assert.equal(manager.status('claude').url,undefined);
  assert.equal(JSON.stringify(manager.status('claude')).includes('redirect_uri'),false);
  await manager.handle({providerId:'claude',action:'open-browser',url:'https://untrusted.test/'});
  assert.deepEqual(actions,['focus']);
  assert.equal(opens.length,1);
  exit();
  await manager.records.get('claude').work;
  assert.equal(manager.status('claude').state,'connected');
  assert.equal(manager.status('claude').canOpenBrowser,undefined);
  assert.equal(manager.isActive('claude'),false);
  assert.deepEqual(actions,['focus','close']);
  assert.equal(fs.existsSync(path.dirname(opener)),false);
  await manager.handle({providerId:'claude',action:'open-browser'});
  assert.equal(opens.length,1);
});

test('Claude declines non-provider or credential-bearing browser requests, including the manual-code link', {skip:process.platform==='win32'}, async()=>{
  const good=authorizationURL();
  const wrongRedirect=new URL(good);
  wrongRedirect.searchParams.set('redirect_uri','https://platform.claude.com/oauth/code/callback');
  const unsafe=[
    good.href.replace('claude.com','claude.com.example.test'),
    good.href.replace('claude.com','claude.com:8443'),
    good.href.replace('claude.com','somebody:secret@claude.com'),
    good.href.replace('/cai/oauth/authorize','/account'),
    good.href+'&access_token=secret',
    good.href+'&code=secret',
    good.href+'#secret',
    wrongRedirect.href,
  ];
  for(const address of unsafe){
    let opens=0;
    const {manager,begin,stops}=claudeFlow({openExternal:async()=>{opens++;}});
    const {options}=await begin();
    await run(options.env.BROWSER,[address]);
    await manager.records.get('claude').work;
    const status=manager.status('claude');
    assert.equal(status.state,'failed');
    assert.equal(status.canOpenBrowser,undefined);
    assert.equal(JSON.stringify(status).includes('secret'),false);
    assert.equal(opens,0);
    assert.ok(stops.length);
  }
});

test('Claude coalesces pending browser opens, lets the user retry a failed handoff, and cancels', {skip:process.platform==='win32'}, async()=>{
  let finishOpen;
  const opening=new Promise((_resolve,reject)=>{finishOpen=reject;});
  const opens=[],closed=[],{manager,begin,stops}=claudeFlow({openExternal:async(url)=>{
    opens.push(url);
    if(opens.length===1)await opening;
    return {close:()=>closed.push('closed')};
  }});
  const {options}=await begin();
  await run(options.env.BROWSER,[authorizationURL().href]);
  await until(()=>opens.length===1);
  const action={providerId:'claude',action:'open-browser'};
  const retries=[manager.handle(action),manager.handle(action)];
  finishOpen(new Error('Unexpected sensitive launch details'));
  for(const result of await Promise.all(retries)){
    assert.equal(result.browserOpened,false);
    assert.match(result.message,/Could not open the browser/);
    assert.doesNotMatch(result.message,/sensitive launch/);
  }
  assert.equal(opens.length,1);
  assert.equal((await manager.handle(action)).browserOpened,true);
  assert.equal(opens.length,2);
  await manager.cancel('claude');
  assert.equal(manager.status('claude').state,'cancelled');
  await manager.records.get('claude').work;
  assert.deepEqual(closed,['closed']);
  assert.equal(manager.isActive('claude'),false);
  assert.ok(stops.length);
});

test('Claude recovers from a missing runtime or a CLI that never hands off its browser', {skip:process.platform==='win32'}, async()=>{
  const missing=new ProviderAuthManager({adapters:adapters(),openExternal:async()=>assert.fail('No browser expected'),spawnProcess:spawn});
  missing.start('claude');
  await missing.records.get('claude').work;
  assert.equal(missing.status('claude').runtimeIssue,'missing');
  const {manager,begin,stops}=claudeFlow({claudeBrowserWaitMs:10});
  await begin();
  await manager.records.get('claude').work;
  assert.equal(manager.status('claude').state,'failed');
  assert.match(manager.status('claude').message,/usable browser sign-in page/);
  assert.ok(stops.length);
});

test('Claude times out without releasing its provider hold until the child exits', {skip:process.platform==='win32'}, async t=>{
  const stops=[];
  const timeoutMs=600000, realTimeout=globalThis.setTimeout;
  let expire;
  t.mock.method(globalThis,'setTimeout',(callback,delay,...args)=>{
    if(delay===timeoutMs) expire=callback;
    return realTimeout(callback,delay,...args);
  });
  const {manager,begin,exit}=claudeFlow({timeoutMs,stopProcess:()=>stops.push('stop')});
  const {options}=await begin();
  expire();
  await until(()=>manager.status('claude').state==='timed-out');
  assert.deepEqual(stops,['stop']);
  assert.equal(manager.isActive('claude'),true);
  assert.throws(()=>manager.start('claude'),/previous sign-in is still closing/);
  exit(1);
  await manager.records.get('claude').work;
  assert.equal(manager.status('claude').canOpenBrowser,undefined);
  assert.equal(manager.isActive('claude'),false);
  assert.equal(fs.existsSync(path.dirname(options.env.BROWSER)),false);
});

test('Claude status reflects a later owner catalog check and ignores older catalog errors',async()=>{
  const {manager,begin,exit}=claudeFlow({now:()=>100});
  assert.equal(manager.status('claude',{available:true}).state,'connected');
  await begin();
  exit();
  await manager.records.get('claude').work;
  assert.equal(manager.status('claude',{authenticationRequired:true,attemptedAt:new Date(50).toISOString()}).state,'connected');
  assert.equal(manager.status('claude',{error:'Network failure',attemptedAt:new Date(150).toISOString()}).state,'connected');
  assert.equal(manager.status('claude',{authenticationRequired:true,attemptedAt:new Date(150).toISOString()}).state,'idle');
  const cancelled=claudeFlow({now:()=>100});await cancelled.begin();
  await cancelled.manager.cancel('claude');
  await cancelled.manager.records.get('claude').work;
  assert.equal(cancelled.manager.status('claude',{available:true,checkedAt:new Date(50).toISOString()}).state,'cancelled');
  assert.equal(cancelled.manager.status('claude',{available:true,checkedAt:new Date(150).toISOString()}).state,'connected');
});

test('the catalog drops stale Claude sign-in guidance after a different runtime error',async()=>{
  let connected=false;
  const catalog=new ModelCatalog(async()=>{
    if(connected)throw Error('Network unavailable');
    return {available:false,authenticationRequired:true,error:'Sign in to Claude Code from Engine Room.'};
  });
  assert.equal((await catalog.get()).authenticationRequired,true);
  connected=true;
  assert.equal((await catalog.get(true)).authenticationRequired,false);
});

test('confirmed Claude sign-out removes the old account models and the next sign-in refresh restores them',async()=>{
  let available=true;
  const catalog=new ModelCatalog(async()=>({available,authenticationRequired:!available,authenticationMode:'claude-code',models:[{id:'sonnet'}],error:available?null:'Sign in to Claude Code from Engine Room.'}));
  assert.equal((await catalog.get()).models.length,1);
  available=false;
  const signedOut=await catalog.get(true);
  assert.equal(signedOut.available,false);assert.equal(signedOut.authenticationRequired,true);
  assert.deepEqual(signedOut.models,[]);assert.equal(signedOut.stale,false);
  available=true;
  assert.equal((await catalog.get(true)).models[0].id,'sonnet');
});

test('Claude follows browser preferences and removes private sign-in windows and storage',async()=>{
  let partition,cleared=0;
  const storage=Object.assign(new EventEmitter(),{
    setPermissionCheckHandler:check=>assert.equal(check(),false),
    setPermissionRequestHandler:check=>check(null,null,allowed=>assert.equal(allowed,false)),
    clearStorageData:async()=>{cleared++;},
  });
  const session={fromPartition:(name,options)=>{partition=name;assert.equal(options.cache,false);return storage;}};
  const windows=[];
  class FakeWindow extends EventEmitter {
    constructor(options){super();this.options=options;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=handler=>{this.popup=handler;};windows.push(this);}
    isDestroyed(){return this.closed===true;}
    isMinimized(){return false;}
    show(){}
    focus(){this.focused=true;}
    async loadURL(url){this.url=url;}
    destroy(){this.closed=true;this.emit('closed');}
  }
  const authorization=authorizationURL();
  const embedded=url=>openPrivateSignIn(url,undefined,{BrowserWindow:FakeWindow,session});
  const seen=[];
  await openPreferredBrowser(authorization.href,{preference:'system',system:url=>seen.push(url),embedded});
  assert.deepEqual(seen,[authorization.href]);
  assert.equal(windows.length,0);
  const result=await openPreferredBrowser(authorization.href,{preference:'in-app',system:()=>assert.fail('System browser not expected'),embedded});
  const window=windows[0];
  assert.equal(window.url,authorization.href);
  assert.match(partition,/^proteus-sign-in-/);
  assert.equal(window.options.webPreferences.session,storage);
  assert.equal(window.options.webPreferences.sandbox,true);
  assert.equal(window.options.webPreferences.nodeIntegration,false);
  assert.equal(window.popup({url:'file:///private/local'}).action,'deny');
  const popupOptions=window.popup({url:'https://accounts.example.test/'}).overrideBrowserWindowOptions;
  const popup=new FakeWindow(popupOptions);
  window.webContents.emit('did-create-window',popup);
  let blocked=false;
  const redirect=url=>popup.webContents.emit('will-redirect',{url,preventDefault:()=>{blocked=true;}});
  redirect('http://localhost:46321/callback?code=synthetic');
  assert.equal(blocked,false);
  redirect('http://localhost:46322/callback?code=synthetic');
  assert.equal(blocked,true);
  assert.equal(result.focus(),true);
  assert.equal(window.focused,true);
  await result.close();
  assert.equal(window.isDestroyed(),true);
  assert.equal(popup.isDestroyed(),true);
  assert.equal(cleared,1);
  assert.equal(result.focus(),false);
});
test('auth start guards only the selected provider and fails closed on unsafe URLs',async()=>{
  const child=new EventEmitter();child.pid=undefined;child.exitCode=null;child.signalCode=null;
  const active=new ProviderAuthManager({adapters:adapters(),activeTurn:id=>id==='codex',spawnProcess:()=>child,stopProcess:()=>{}});assert.throws(()=>active.start('codex'),/active provider work/);
  assert.equal(active.start('claude').providerId,'claude');await active.cancel('claude');
  for(const url of ['http://auth.openai.com/login','https://exfil.test/login','https://auth.openai.com/login?code=secret','https://auth.openai.com:8443/login','https://auth.openai.com/login#token','https://auth.openai.com/'+ 'x'.repeat(4100)]){
    const client={start:async()=>{},createSession:async()=>({sessionId:'auth',rpc:{accounts:{login:{begin:async()=>({flowId:'x',step:{kind:'open-url',url}}),cancel:async()=>{}}}},disconnect:async()=>{}}),deleteSession:async()=>{},stop:async()=>{}};
    const manager=new ProviderAuthManager({adapters:adapters(),copilotClientFactory:()=>client,pollMs:1});manager.start('copilot');await until(()=>manager.status('copilot').state==='failed');await manager.records.get('copilot').work;const state=manager.status('copilot');assert.equal(state.url,undefined);assert.equal(JSON.stringify(state).includes('secret'),false);
  }
});
test('Codex accepts early completion notification and exposes only a provider-reported account label',async()=>{
  let client;
  class FakeCodex extends EventEmitter {async initialize(){return this;}async request(method){if(method==='account/login/start'){this.emit('notification',{method:'account/login/completed',params:{loginId:'early',success:true}});return {loginId:'early',authUrl:'https://auth.openai.com/oauth/authorize?state=synthetic'};}if(method==='account/read')return {account:{email:'person@example.test'}};throw new Error('Unexpected request');}async close(){}}
  const provider=adapters();provider.codex.close=async()=>{};
  const manager=new ProviderAuthManager({adapters:provider,codexClientFactory:()=>client=new FakeCodex(),pollMs:1});
  manager.start('codex');await until(()=>manager.status('codex').state==='connected');await manager.records.get('codex').work;
  assert.equal(manager.status('codex').accountLabel,'person@example.test');assert.equal(manager.status('codex').url,undefined);assert.equal(manager.isActive('codex'),false);
});
test('cancel waits for late auth-only session cleanup before releasing the provider hold',async()=>{
  let releaseSession;const calls=[],terminals=[];
  const late=new Promise(resolve=>{releaseSession=resolve;});
  const session={sessionId:'only-auth-session',disconnect:async()=>calls.push('disconnect'),rpc:{accounts:{login:{}}}};
  const client={start:async()=>{},createSession:async()=>late,deleteSession:async id=>calls.push('delete:'+id),stop:async()=>calls.push('stop')};
  const manager=new ProviderAuthManager({adapters:adapters(),copilotClientFactory:()=>client,onTerminal:id=>terminals.push(id)});
  manager.start('copilot');await until(()=>!!manager.records.get('copilot').client);
  const cancel=manager.cancel('copilot');await cancel;
  assert.equal(manager.isActive('copilot'),true);assert.deepEqual(terminals,[]);
  releaseSession(session);await manager.records.get('copilot').work;
  assert.equal(manager.isActive('copilot'),false);assert.deepEqual(terminals,['copilot']);assert.ok(calls.includes('delete:only-auth-session'));
  assert.equal(calls.some(item=>item.includes('unrelated')),false);
});
test('cancel during delayed provider verification cannot be overwritten by a late status result',async()=>{
  let releaseStatus,statusStarted=false;const deferred=new Promise(resolve=>{releaseStatus=resolve;});
  const provider=adapters();provider.claude.status=async()=>{statusStarted=true;return deferred;};
  const {manager,begin,exit}=claudeFlow({adapters:provider});
  await begin();
  exit();
  assert.equal(manager.status('claude').canOpenBrowser,undefined);
  await until(()=>statusStarted);await manager.cancel('claude');releaseStatus({available:true});await manager.records.get('claude').work;
  assert.equal(manager.status('claude').state,'cancelled');assert.equal(manager.isActive('claude'),false);
});
