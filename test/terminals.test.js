import {defaultTerminalShell,terminalShellArgs} from '../src/services/tools/terminal-shell.js';
import {assertPrivate} from './helpers/permissions.js';
import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {TerminalStore,importGhosttyProfile} from '../src/services/tools/terminals.js';
import {WorkspaceFiles} from '../src/services/workspaces/workspace-files.js';
import {randomUUID} from 'node:crypto';
import {terminalTools} from '../src/services/tools/terminal-agent.js';
import {terminalAgentForTurn} from '../src/services/tools/terminal-agent-requests.js';
import {browserTools} from '../src/services/browser/browser-tools.js';
import {codexToolContent,mcpToolResult} from '../src/shared/tool-results.js';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import {monitorEventLoopDelay,performance} from 'node:perf_hooks';
import {TerminalInputReceipts} from '../src/services/tools/terminal-input-receipts.js';
import {toolOutputText} from '../src/shared/tool-activity.js';
import {chatDelta} from '../src/services/chats/chat-deltas.js';
import {remoteRun} from '../src/services/remote/remote.js';
function fixture(t,options={}){const home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-terminal-test-')),workspace=path.join(home,'workspace');fs.mkdirSync(workspace);let config={workspaces:[{id:'test',name:'Test',cwd:workspace,additionalDirectories:[]}],libraryFolders:[]};const calls=[],children=[],signals=[];const spawnPty=(shell,args,settings)=>{calls.push({shell,args,settings});let data,exit;const child={pid:900000+children.length,writes:[],sizes:[],onData:handler=>{data=handler;return {dispose(){data=null;}};},onExit:handler=>{exit=handler;return {dispose(){exit=null;}};},write(value){this.writes.push(value);},resize(cols,rows){this.sizes.push([cols,rows]);},kill(signal){exit?.({exitCode:0,signal});},data:value=>data?.(value),exit:value=>exit?.(value)};children.push(child);return child;};const store=new TerminalStore(home,{workspaceFiles:new WorkspaceFiles(()=>config),spawnPty,killGroup:(...args)=>signals.push(args),...options});t.after(async()=>{await store.dispose();fs.rmSync(home,{recursive:true,force:true});});return {home,workspace,store,calls,children,signals,roots:()=>store.workspaceFiles.roots().roots,revoke:()=>{config.workspaces=[];}};}

test('terminal profiles are private, revision guarded and validate command/color/size boundaries',async t=>{const f=fixture(t),value=f.store.profiles();assert.equal(fs.existsSync(f.store.file),false);const saved=f.store.saveProfiles([{...value.profiles[0],command:'printf synthetic',theme:{background:'#001122'}}],value.revision);assertPrivate(f.store.file,0o600);assert.equal(saved.profiles[0].command,'printf synthetic');assert.throws(()=>f.store.saveProfiles(saved.profiles,value.revision),/changed/);assert.throws(()=>f.store.saveProfiles([{...saved.profiles[0],fontSize:100}],saved.revision),/Font size/);assert.throws(()=>f.store.saveProfiles([{...saved.profiles[0],theme:{background:'url(secret)'}}],saved.revision),/hex colors/);assert.throws(()=>f.store.saveProfiles([saved.profiles[0],saved.profiles[0]],saved.revision),/unique/);});

test('terminal launch honors selected nested roots and rejects unconfigured/revoked locations',async t=>{const f=fixture(t);fs.mkdirSync(path.join(f.workspace,'Nested'));const id=f.roots()[0].id;const session=await f.store.create({rootId:id,directory:'Nested'});assert.equal(session.cwd,fs.realpathSync(path.join(f.workspace,'Nested')));assert.deepEqual(f.calls[0].args,process.platform==='win32'?['-NoLogo']:['-l']);await assert.rejects(f.store.create({rootId:id,directory:'../'}));await assert.rejects(f.store.create({rootId:'unscoped'}),/unavailable/);f.revoke();await assert.rejects(f.store.create({rootId:id}),/unavailable/);assert.equal(f.calls.length,1);});

test('startup commands run only on explicit new launch; shell resume never replays them',async t=>{const f=fixture(t),p=f.store.profiles();f.store.saveProfiles([{...p.profiles[0],command:'printf do-not-replay'}],p.revision);const session=await f.store.create({});assert.deepEqual(f.calls[0].args,process.platform==='win32'?['-NoLogo','-EncodedCommand',Buffer.from('printf do-not-replay','utf16le').toString('base64')]:['-lc','printf do-not-replay']);await f.store.close(session.id);await f.store.create({resumeShell:true});assert.deepEqual(f.calls[1].args,process.platform==='win32'?['-NoLogo']:['-l']);assert.equal(f.store.list().filter(item=>item.status==='running').length,1);assert.equal(f.store.list().length,2);});

test('terminal snapshots, events, input, resize and session counts are bounded',async t=>{const f=fixture(t),events=[];f.store.on('event',event=>events.push(event));const session=await f.store.create({cols:100,rows:30});f.children[0].data('x'.repeat(700000));const snapshot=f.store.snapshot(session.id);assert.equal(snapshot.truncated,true);assert.ok(Buffer.byteLength(snapshot.data)<=512*1024);assert.ok(events.every(event=>event.data.length<=32768));f.store.write(session.id,'typed\r');assert.equal(f.children[0].writes[0],'typed\r');assert.throws(()=>f.store.write(session.id,'x'.repeat(65537)),/64 KiB/);assert.throws(()=>f.store.resize(session.id,10000,30),/Terminal size/);f.store.resize(session.id,120,40);assert.deepEqual(f.children[0].sizes[0],[120,40]);for(let i=1;i<12;i++)await f.store.create({});await assert.rejects(f.store.create({}),/Close an active/);await f.store.dispose();assert.equal(f.store.sessions.size,0);assert.ok(f.signals.some(([,signal])=>signal==='SIGKILL'));await assert.rejects(f.store.create({}),/shutting down/);});

test('exited terminal descendants are killed and bounded local output survives restart',async t=>{const f=fixture(t);const session=await f.store.create({});f.children[0].data('PRIVATE SYNTHETIC OUTPUT');f.children[0].exit({exitCode:7,signal:0});assert.equal(f.store.snapshot(session.id).session.exitCode,7);assert.throws(()=>f.store.write(session.id,'no'),/exited/);await f.store.close(session.id);await f.store.dispose();assert.ok(f.signals.some(([,signal])=>signal==='SIGKILL'));assertPrivate(f.store.historyFile,0o600);assert.equal(JSON.parse(fs.readFileSync(f.store.historyFile)).items[0].data,'PRIVATE SYNTHETIC OUTPUT');});

test('Ghostty import maps supported profiles and palettes without changing original configuration',t=>{const f=fixture(t),config=path.join(f.home,'ghostty.conf'),themes=path.join(f.home,'themes');fs.mkdirSync(themes);fs.writeFileSync(path.join(themes,'Synthetic'),'background = 112233\nforeground = #eeeeee\npalette = 1=#aa0000\n');const source='theme = Synthetic\nfont-family = Test Mono\nfont-size = 16\ncommand = printf synthetic\nworking-directory = '+f.workspace+'\nbackground-opacity = 0.5\n';fs.writeFileSync(config,source);const imported=importGhosttyProfile({configFiles:[config],themeRoots:[themes]});assert.equal(imported.profile.fontSize,16);assert.equal(imported.profile.fontFamily,'Test Mono');assert.equal(imported.profile.theme.background,'#112233');assert.equal(imported.profile.theme.red,'#aa0000');assert.equal(imported.profile.command,'printf synthetic');assert.ok(imported.unsupported.includes('background-opacity'));assert.equal(fs.readFileSync(config,'utf8'),source);assert.equal(fs.existsSync(f.store.file),false);});

test('real local PTY is interactive and exchanges input/output without replaying commands',async t=>{
 const {spawn}=await import('node-pty');const f=fixture(t,{spawnPty:(shell,args,options)=>spawn(shell,process.platform==='win32'?['-NoProfile',...args]:args,{...options,env:{PATH:process.env.PATH,HOME:options.cwd,USERPROFILE:options.cwd,SystemRoot:process.env.SystemRoot,ComSpec:process.env.ComSpec,TEMP:os.tmpdir(),TMP:os.tmpdir(),TERM:'xterm-256color'}}),killGroup:undefined});
 const profiles=f.store.profiles();f.store.saveProfiles([{...profiles.profiles[0],shell:process.platform==='win32'?defaultTerminalShell():'/bin/sh',command:process.platform==='win32'?"[Console]::WriteLine('PTY_READY'); $answer=[Console]::ReadLine(); [Console]::WriteLine('PTY_INPUT:'+$answer)":'test -t 0 && printf "PTY_READY\\n"; read answer; printf "PTY_INPUT:%s\\n" "$answer"'}],profiles.revision);
 const session=await f.store.create({});const wait=async predicate=>{const end=Date.now()+10000;while(Date.now()<end){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,10));}throw new Error('Synthetic PTY did not reach expected state');};
 await wait(()=>f.store.snapshot(session.id).data.includes('PTY_READY'));f.store.write(session.id,'SYNTHETIC_INTERACTIVE\r');await wait(()=>f.store.snapshot(session.id).data.includes('PTY_INPUT:SYNTHETIC_INTERACTIVE'));await wait(()=>f.store.snapshot(session.id).session.status==='exited');assert.equal(f.store.snapshot(session.id).session.exitCode,0);
});

test('managed tmux session detaches on close and ends only after explicit end',async t=>{
 const managed=new Map(),ended=[];
 const tmux={binary:'/synthetic/tmux',socket:'/synthetic/proteus/socket',available:()=>true,validate:id=>id,sessions:()=>({available:true,managedSessions:[...managed].map(([id,tag])=>({id,name:id,tag,attached:false,provenance:'Proteus-managed tmux socket'}))}),create:({id})=>{const tag='00000000-0000-4000-8000-000000000001';managed.set(id,tag);return {id,tag};},attachArgs:(id,tag)=>{if(managed.get(id)!==tag)throw new Error('identity changed');return ['-S','/synthetic/proteus/socket','attach-session','-t','$1'];},capture:(id,tag)=>{if(managed.get(id)!==tag)throw new Error('identity changed');return {data:'DETACHED OUTPUT',truncated:false,sessionId:id,tag};},end:(id,tag)=>{if(managed.get(id)!==tag)throw new Error('identity changed');ended.push(id);managed.delete(id);}};
 const f=fixture(t,{tmux});
 const first=await f.store.create({persistence:'tmux'});
 assert.equal(first.persistence,'tmux');assert.ok(first.tmuxSessionId.startsWith('proteus-'));
 assert.equal(f.calls[0].shell,'/synthetic/tmux');assert.deepEqual(f.calls[0].args.slice(-2),['-t','$1']);
 await assert.rejects(f.store.create({persistence:'tmux',tmuxSessionId:first.tmuxSessionId,tmuxSessionTag:first.tmuxSessionTag}),/attached viewer/);
 const detached=await f.store.close(first.id);assert.equal(detached.detached,true);assert.ok(managed.has(first.tmuxSessionId));assert.deepEqual(ended,[]);assert.equal(f.store.snapshot(first.id).detachedOutput.data,'DETACHED OUTPUT');
 await assert.rejects(f.store.create({persistence:'tmux',tmuxSessionId:first.tmuxSessionId,tmuxSessionTag:'00000000-0000-4000-8000-000000000002'}),/identity changed/);
 const second=await f.store.create({persistence:'tmux',tmuxSessionId:first.tmuxSessionId,tmuxSessionTag:first.tmuxSessionTag,resumeShell:true});assert.equal(second.tmuxSessionId,first.tmuxSessionId);
 await f.store.end(second.id);assert.deepEqual(ended,[first.tmuxSessionId]);assert.equal(f.store.snapshot(second.id).session.status,'ended');
});

test('terminal history restores as inactive and never restarts a shell',async t=>{
 const f=fixture(t),session=await f.store.create({});f.children[0].data('SYNTHETIC LOCAL HISTORY');assert.equal(f.store.snapshot(session.id).live,true);await f.store.dispose();
 const reopened=new TerminalStore(f.home,{workspaceFiles:f.store.workspaceFiles,spawnPty:()=>{throw new Error('must not spawn during restore');},killGroup:()=>{}});
 try{const restored=reopened.snapshot(session.id);assert.equal(restored.live,false);assert.equal(restored.session.status,'closed');assert.equal(restored.data,'SYNTHETIC LOCAL HISTORY');assert.equal(reopened.list().length,1);}finally{await reopened.dispose();}
});

test('a saved project transcript includes scrolled-off and later output and outlives shell history',async t=>{
 const f=fixture(t),session=await f.store.create({}),child=f.children[0];
 child.data('\x1b[32mFIRST\x1b[0m\r\n'+'x'.repeat(600000)+'\r\n');
 assert.equal(f.store.snapshot(session.id).data.includes('FIRST'),false);
 const saved=f.store.saveTranscript(session.id,{projectId:'project-a',title:'Build transcript'});
 assert.equal(saved.partial,false);assertPrivate(f.store.transcripts.file(session.id),0o600);
 assert.equal(f.store.saveTranscript(session.id,{projectId:'project-a'}).savedAt,saved.savedAt);
 assert.throws(()=>f.store.saveTranscript(session.id,{projectId:'project-b'}),/another project/);
 child.data('LAST\r\n');await f.store.close(session.id);f.store.forget(session.id);await f.store.dispose();
 const reopened=new TerminalStore(f.home,{workspaceFiles:f.store.workspaceFiles});
 try{
  const resolve=id=>id;
  assert.equal(reopened.transcripts.list('project-a',resolve)[0].title,'Build transcript');
  assert.throws(()=>reopened.transcripts.read('project-b',session.id,0,resolve),/unavailable/);
  let offset=0,data='',result;
  do{result=reopened.transcripts.read('project-a',session.id,offset,resolve);data+=result.data;offset=result.next;}while(result.more);
  assert.equal(data,'FIRST\n'+'x'.repeat(600000)+'\nLAST\n');
 }finally{await reopened.dispose();}
});

test('a desktop chat needs separate human approval for terminal history and exact live control',async t=>{
 const f=fixture(t),old=await f.store.create({}),history='retained legacy output';
 f.children[0].data(history);await f.store.close(old.id);fs.rmSync(f.store.transcripts.file(old.id));
 const controller=new AbortController(),run={id:'chat',trigger:'chat',schedule:{context:{workspaceId:'test'}}};
 const turn={controller},running=new Map([[run.id,turn]]),prompts=[];
 const engine={running,getRun:()=>run,persist:()=>{},ask:(_run,request)=>new Promise(resolve=>prompts.push({request,resolve}))};
 const placement={destination:{type:'project',id:'project-a'},parentId:'project:local:project-a',projectName:'Build project'};
 let opens=0;
 const terminal=terminalAgentForTurn(f.store,engine,run.id,{placementFor:()=>placement,openTab:(session,source,destination)=>{
  opens++;
  assert.equal(source.id,run.id);
  assert.equal(destination,placement);
  return {tabId:'terminal:'+session.id,parentId:placement.parentId,destination:placement.destination};
 }});
 assert.equal((await terminal({action:'list'})).terminals[0].id,old.id);
 await assert.rejects(terminal({action:'read-history',terminalId:old.id}),/Request approval/);
 const historyRequest={action:'request-history',terminalId:old.id,operationId:randomUUID()};
 const pendingHistory=terminal(historyRequest);
 assert.match(prompts[0].request.question,/read terminal output/);
 assert.equal(prompts[0].request.details.managedApprovalRequired,true);
 prompts[0].resolve('approve');assert.equal((await pendingHistory).status,'approved');
 assert.equal((await terminal({action:'read-history',terminalId:old.id})).data,history);
 await assert.rejects(terminal({action:'snapshot',terminalId:old.id}),/not shared/);
 const options=await terminal({action:'options'}),profileSettings=f.store.profiles();
 f.store.saveProfiles([{...profileSettings.profiles[0],command:'echo startup-must-be-skipped'}],profileSettings.revision);
 const launch={action:'create',profileId:options.profiles[0].id,rootId:options.roots[0].id,operationId:randomUUID()};
 const denied=terminal(launch);prompts[1].resolve('deny');assert.equal((await denied).status,'denied');assert.equal(f.calls.length,1);
 launch.operationId=randomUUID();
 const pending=terminal(launch),retry=terminal(launch);
 assert.match(prompts[2].request.question,/OS permissions/);
 assert.match(prompts[2].request.question,/terminal tab in Build project/);
 assert.equal((await terminal({action:'status',operationId:launch.operationId})).status,'pending');
 assert.equal(f.calls.length,1);prompts[2].resolve('approve');
 const created=await pending;assert.equal(created.terminalId,(await retry).terminalId);assert.equal(f.calls.length,2);
 assert.equal(opens,1);
 assert.equal(created.placement.parentId,placement.parentId);
 assert.ok(!JSON.stringify(f.calls[1].args).includes('startup-must-be-skipped'));
 assert.throws(()=>f.store.agentAccess.handle({action:'snapshot',terminalId:created.terminalId},'another-chat',controller.signal),/not shared/);
 const snapshot=await terminal({action:'snapshot',terminalId:created.terminalId});
 const input={action:'write',terminalId:created.terminalId,operationId:randomUUID(),observationId:snapshot.observationId,data:'synthetic\r'};
 await terminal(input);await terminal(input);assert.deepEqual(f.children[1].writes,['synthetic\r']);
 const shared=f.store.info(f.store.find(created.terminalId));
 f.store.agentAccess.set(created.terminalId,false,shared.agentAccessRevision);
 await assert.rejects(terminal(input),/not shared/);
 const control=terminal({action:'request-control',terminalId:created.terminalId,operationId:randomUUID()});
 prompts[3].resolve('approve');await control;
 controller.abort();assert.equal(f.store.agentAccess.shared(created.terminalId),false);
 await assert.rejects(terminal({action:'read-history',terminalId:old.id}),/active/);
 running.set(run.id,{controller:new AbortController()});
 const nextTurn=terminalAgentForTurn(f.store,engine,run.id);
 assert.equal((await nextTurn(launch)).active,false);assert.equal(f.calls.length,2);
 assert.deepEqual((await nextTurn({action:'status',operationId:launch.operationId})).placement,created.placement);
 await assert.rejects(nextTurn({action:'read-history',terminalId:old.id}),/Request approval/);
 run.schedule.executionPermissions={sandboxedCommands:true};
 await assert.rejects(nextTurn(launch),/Scoped schedules/);
});

test('saved output consent freezes the read boundary and changed profiles require review again',async t=>{
 const f=fixture(t),session=await f.store.create({});
 f.children[0].data('first');f.store.saveTranscript(session.id,{projectId:'p',title:'Saved build'});
 const run={id:'chat',trigger:'chat',schedule:{context:{workspaceId:'test'}}},prompts=[];
 const engine={running:new Map([[run.id,{controller:new AbortController()}]]),getRun:()=>run,persist:()=>{},ask:(_run,request)=>new Promise(resolve=>prompts.push({request,resolve}))};
 const terminal=terminalAgentForTurn(f.store,engine,run.id,{projectFor:()=>({id:'p',name:'Project'})});
 assert.equal((await terminal({action:'list'})).transcripts[0].title,'Saved build');
 const consent=terminal({action:'request-history',terminalId:session.id,operationId:randomUUID()});
 assert.match(prompts[0].request.question,/Saved build in project Project/);
 prompts[0].resolve('approve');await consent;
 f.children[0].data('last');
 assert.equal((await terminal({action:'read-history',terminalId:session.id})).data,'first');
 await assert.rejects(terminal({action:'snapshot',terminalId:session.id}),/not shared/);
 const options=await terminal({action:'options'}),launch={action:'create',profileId:options.profiles[0].id,rootId:options.roots[0].id,operationId:randomUUID()};
 const waiting=terminal(launch),profiles=f.store.profiles();
 f.store.saveProfiles([{...profiles.profiles[0],name:'New profile name'}],profiles.revision);
 prompts[1].resolve('approve');await assert.rejects(waiting,/changed during approval/);
 assert.equal((await terminal({action:'status',operationId:launch.operationId})).status,'interrupted');assert.equal(f.calls.length,1);
});

test('terminal agent sharing gates output and input, deduplicates delivery, and revokes old observations',async t=>{
 const f=fixture(t),session=await f.store.create({}),access=f.store.agentAccess;
 let active=true,now=1000;access.active=()=>active;access.now=()=>now;
 f.children[0].data('\u001b[32mPRIVATE_SYNTHETIC_OUTPUT\u001b[0m');
 assert.equal(access.handle({action:'list'},'chat-a').terminals[0].shared,false);
 assert.throws(()=>access.handle({action:'snapshot',terminalId:session.id},'chat-a'),/not shared/);
 const shared=access.set(session.id,true,0);assert.equal(shared.agentShared,true);
 assert.throws(()=>access.set(session.id,false,0),/changed/);
 const snapshot=access.handle({action:'snapshot',terminalId:session.id},'chat-a');assert.equal(snapshot.output,'PRIVATE_SYNTHETIC_OUTPUT');
 const input={action:'write',terminalId:session.id,data:'printf SYNTHETIC\\n\r',operationId:randomUUID(),observationId:snapshot.observationId};
 assert.throws(()=>access.handle(input,'chat-b'),/fresh snapshot/);
 assert.equal(access.handle(input,'chat-a').delivered,true);access.handle(input,'chat-a');assert.equal(f.children[0].writes.length,1);
 assert.throws(()=>access.handle({...input,data:'different'},'chat-a'),/different input/);
 now+=120001;assert.throws(()=>access.handle({...input,operationId:randomUUID()},'chat-a'),/fresh snapshot/);
 access.set(session.id,false,shared.agentAccessRevision);assert.throws(()=>access.handle(input,'chat-a'),/not shared/);
 access.set(session.id,true,2);assert.equal(access.handle(input,'chat-a').delivered,true);assert.equal(f.children[0].writes.length,1);assert.throws(()=>access.handle({...input,operationId:randomUUID()},'chat-a'),/fresh snapshot/);
 active=false;assert.throws(()=>access.handle({action:'snapshot',terminalId:session.id},'chat-a'),/active/);active=true;
 await f.store.close(session.id);assert.equal(access.shared(session.id),false);assert.throws(()=>access.handle(input,'chat-a'),/not shared/);
 assert.equal(f.calls.length,1,'agent actions never create or restart a shell');f.store.saveHistory();assert.equal(fs.readFileSync(f.store.historyFile,'utf8').includes('agentShared'),false);
});

for(const provider of ['copilot','codex','claude'])test(provider+' receives the same bounded shared-terminal tool result',async t=>{
 const f=fixture(t),session=await f.store.create({});f.store.agentAccess.set(session.id,true,0);f.children[0].data('SYNTHETIC_COMMAND_OUTPUT');
 const terminal=(args,owner)=>f.store.agentAccess.handle(args,owner),tool=browserTools({terminal,agent:()=>{}},'run').find(tool=>tool.name==='proteus_terminal');
 assert.ok(tool);const result=await tool.handler({action:'snapshot',terminalId:session.id});
 const text=provider==='codex'?codexToolContent(result)[0].text:mcpToolResult(result).content[0].text;
 assert.equal(JSON.parse(text).output,'SYNTHETIC_COMMAND_OUTPUT');assert.equal(terminalTools(null,'run').length,0);
});

test('4,701 noisy snapshots keep output and receipts bounded across an unshare and uncertain input',async t=>{
 const f=fixture(t),session=await f.store.create({}),child=f.children[0],access=f.store.agentAccess;
 const id=session.id,owner='synthetic-chat',call=(action,fields={})=>access.handle({action,terminalId:id,...fields},owner);
 let revision=access.set(id,true,0).agentAccessRevision;
 const noise='[Server thread/INFO]: Loaded synthetic template 🧱\r\n'.repeat(800);
 const count=4701,pollCount=6318;
 const histogram=monitorEventLoopDelay({resolution:10});histogram.enable();
 const started=performance.now(),initial=process.memoryUsage();
 let cursor,oldest,last,lastView,outputBytes=0,replyBytes=0,largestReply=0,peakRss=initial.rss,uncertain;
 const run={id:owner,status:'running',createdAt:new Date().toISOString(),schedule:{id:'synthetic',name:'Load fixture',provider:'codex',workspace:{cwd:f.workspace}},events:[]};
 child.data('START OF SESSION\r\n');
 for(let index=0;index<count;index++){
  if(index===1300){
   revision=access.set(id,false,revision).agentAccessRevision;
   assert.equal(call('receipt',last).status,'accepted');
   assert.throws(()=>call('write',last),/not shared/);
   revision=access.set(id,true,revision).agentAccessRevision;
   assert.equal(call('write',last).status,'accepted');
  }
  child.data(index+' '+noise);
  const snap=call('snapshot',{cursor});
  cursor=snap.cursor;
  assert.ok(snap.output.length<=8192);
  if(index>16)assert.ok(snap.more||snap.gap);
  outputBytes+=Buffer.byteLength(snap.output);
  const args={observationId:snap.observationId,operationId:snap.writeOperationId,data:'synthetic '+index+'\r'};
  if(index===count-2){
   const write=child.write;
   child.write=function(data){write.call(this,data);throw Error('Simulated transport loss after accepting bytes.');};
   assert.equal(call('write',args).status,'uncertain');
   child.write=write;uncertain=args;
  }else assert.equal(call('write',args).status,'accepted');
  if(!oldest)oldest=args;
  last=args;
  const output=toolOutputText('mcp__proteus_app__proteus_terminal',JSON.stringify(snap));
  assert.ok(output.length<=2119);
  run.events.push({role:'tool',text:'Terminal snapshot',data:{tool:{name:'proteus_terminal',status:'completed',output}}});
  const polls=1+Math.floor((index+1)*(pollCount-count)/count)-Math.floor(index*(pollCount-count)/count);
  for(let poll=0;poll<polls;poll++){
   const view=chatDelta(run,remoteRun(run),lastView,{omitUnchanged:true});
   const bytes=Buffer.byteLength(JSON.stringify(view));replyBytes+=bytes;largestReply=Math.max(largestReply,bytes);lastView=view.historyCursor;
  }
  if(index%25===0){peakRss=Math.max(peakRss,process.memoryUsage.rss());await yieldTurn();}
 }
 assert.equal(child.writes.length,count);
 assert.equal(new Set(child.writes).size,count);
 assert.equal(f.calls.length,1);
 assert.equal(f.store.find(id).child,child);
 assert.equal(call('receipt',oldest).status,'expired');
 assert.throws(()=>call('write',{...oldest,observationId:call('snapshot').observationId}),/receipt/);
 assert.equal(call('write',uncertain).status,'uncertain');
 assert.equal(call('write',last).status,'accepted');
 assert.equal(child.writes.length,count);
 const reopened=new TerminalInputReceipts(access.receipts.file);
 try{
  assert.equal(reopened.get(id,last.operationId).accepted,1);
  assert.equal(reopened.get(id,uncertain.operationId).accepted,0);
  assert.equal(reopened.get(id,oldest.operationId),undefined);
  assert.ok(reopened.open().prepare('SELECT count(*) AS n FROM input_receipts').get().n<=2048);
 }finally{reopened.close();}
 const newest=f.store.outputHistory(id);
 assert.ok(newest.start>0&&newest.end===newest.size&&newest.end-newest.start<=65536);
 let page=newest;
 while(page.start>0)page=f.store.outputHistory(id,page.start);
 assert.match(page.data,/^START OF SESSION/);
 assert.ok(f.store.find(id).output.bytes<=512*1024);
 assert.ok(replyBytes<40*1024*1024,'cursors keep the replicated transcript bounded per refresh');
 const metrics={snapshots:count,polls:pollCount,rawOutputBytes:newest.size,modelOutputBytes:outputBytes,replyBytes,largestReply,
  elapsedMs:Math.round(performance.now()-started),ownerRssBefore:initial.rss,ownerRssPeakSample:peakRss,ownerRssAfter:process.memoryUsage.rss(),
  eventLoopP95Ms:Number(histogram.percentile(95)/1e6).toFixed(1),eventLoopMaxMs:Number(histogram.max/1e6).toFixed(1)};
 histogram.disable();t.diagnostic(JSON.stringify(metrics));
});

test('legacy UUID input continues beyond the old 1,024-operation limit without replacing the shell',async t=>{
 const f=fixture(t),session=await f.store.create({}),access=f.store.agentAccess;
 const terminalId=session.id,call=(args)=>access.handle({...args,terminalId},'synthetic-chat');
 access.set(terminalId,true,0);let first;
 for(let index=0;index<1100;index++){
  const {observationId}=call({action:'snapshot'});
  const operation={action:'write',operationId:randomUUID(),observationId,data:'synthetic '+index};
  first??=operation;
  assert.ok(call(operation).delivered);
 }
 access.set(terminalId,false,1);access.set(terminalId,true,2);
 assert.ok(call(first).delivered);assert.equal(f.children[0].writes.length,1100);assert.equal(f.calls.length,1);
});
