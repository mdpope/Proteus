import {assertPrivate} from './helpers/permissions.js';
import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {PermissionStore} from '../src/services/settings/permissions.js';
import {CodexProvider,codexModel,codexSandbox,verifyCodexSandbox} from '../src/providers/codex.js';
class RPC extends EventEmitter {
 constructor(){super();this.calls=[];this.closed=false;this.turn=0;this.responses=[];}
 async initialize(){this.initialized=true;return this;}
 async request(method,params){this.calls.push({method,params});if(method==='model/list')return {data:[{id:'runtime-model',model:'runtime-model',displayName:'Runtime model',supportedReasoningEfforts:[{reasoningEffort:'future'}],serviceTiers:[{id:'priority',name:'Fast'}]}]};if(method==='config/read')return {config:{plugins:{unselected:{enabled:true}}},layers:[{config:{mcp_servers:{unselected:{command:'do-not-start'}}}}]};if(method==='thread/start'||method==='thread/resume')return {thread:{id:'thread',path:'/synthetic/session.jsonl'},cwd:params.cwd,approvalPolicy:params.approvalPolicy,approvalsReviewer:params.approvalsReviewer,runtimeWorkspaceRoots:params.runtimeWorkspaceRoots,sandbox:params.sandbox==='workspace-write'?{type:'workspaceWrite',writableRoots:params.config.sandbox_workspace_write.writable_roots,networkAccess:false,excludeTmpdirEnvVar:true,excludeSlashTmp:true}:{type:'readOnly'}};if(method==='turn/start'){this.turn++;return {turn:{id:'turn-'+this.turn}};}if(method==='turn/interrupt'){queueMicrotask(()=>this.emit('notification',{method:'turn/completed',params:{threadId:'thread',turn:{status:'interrupted'}}}));return {};}return {};}
 respond(id,result){this.responses.push({id,result});}
 write(){}
 close(){this.closed=true;this.emit('closed',new Error('Closed'));}
 notice(method,params){this.emit('notification',{method,params:{threadId:'thread',...params}});}
}
const fixture=()=>{const rpc=new RPC();const context={providerContext:()=>({instructionText:'selected context',customAgents:[],disabledLegacyMcp:[],disabledSkills:[],mcpServers:{}})};const provider=new CodexProvider({clientFactory:()=>rpc},{context});const run={id:'run',schedule:{provider:'codex',model:'runtime-model',reasoningEffort:'future',serviceTier:'priority',workspace:{cwd:'/synthetic/work',additionalDirectories:['/synthetic/other']},context:{entries:[],includeDefaults:false}},events:[]};const controller=new AbortController();const args={run,prompt:'Hello',signal:controller.signal,emit:(role,text,data)=>run.events.push({role,text,data}),stream:(id,text)=>{run.liveMessages??={};run.liveMessages[id]=(run.liveMessages[id]||'')+text;},update:()=>{},ask:async()=>'approve'};return {rpc,provider,run,controller,args};};
const until=async fn=>{for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw new Error('Timed out');};
test('Life Ask first answer has web search, no app/MCP/shell tools, read-only sandbox and structured output',async()=>{
 const f=fixture();f.run.schedule.lifeAsk={requestId:'synthetic'};let approvals=0;
 f.args.ask=async()=>{approvals++;return 'approve';};
 f.run.schedule.mcpServers={unselected:{command:'must-not-run'}};
 try{
  const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);
  const start=f.rpc.calls.find(row=>row.method==='thread/start').params,turn=f.rpc.calls.find(row=>row.method==='turn/start').params;
  assert.equal(start.sandbox,'read-only');assert.deepEqual(start.runtimeWorkspaceRoots,['/synthetic/work']);assert.deepEqual(start.dynamicTools,[]);
  assert.equal(start.config.web_search,'live');assert.equal(start.config.features.shell_tool,false);assert.equal(start.config.features.unified_exec,false);assert.equal(start.config.features.multi_agent,false);
  assert.equal(start.config.mcp_servers.unselected.enabled,false);assert.equal(start.config.mcp_servers.proteus_app,undefined);
  assert.match(start.developerInstructions,/Never file professional/);assert.equal(turn.outputSchema.properties.professional.type,'boolean');
  for(const [id,method] of [[901,'item/commandExecution/requestApproval'],[902,'item/fileChange/requestApproval']])f.rpc.emit('request',{id,method,params:{threadId:'thread',turnId:'turn-1'}});
  await until(()=>f.rpc.responses.length===2);assert.ok(f.rpc.responses.every(row=>row.result.decision==='decline'));assert.equal(approvals,0);
  f.rpc.notice('item/agentMessage/delta',{itemId:'answer',delta:'{"kind":'});assert.equal(f.run.liveMessages,undefined);assert.ok(f.run.lifeAskFirstOutputAt);
  f.rpc.notice('item/completed',{item:{id:'answer',type:'agentMessage',phase:'final',text:JSON.stringify({kind:'search',answer:'**Rich** answer',item:'',professional:false})}});
  assert.equal(f.run.events.at(-1).text,'**Rich** answer');assert.equal(f.run.events.at(-1).data.lifeAskResult.kind,'search');
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
});
test('Life Ask executes scoped reminder and scratch operations and only Obsidian reads without prompting',async()=>{
 const f=fixture(),invoked=[];
 f.run.schedule.lifeAsk={requestId:'synthetic'};
 f.args.ask=async()=>assert.fail('routine Life Ask requested approval');
 f.provider.lifeAskPolicy=()=>({
  tools:['proteus_reminders','proteus_scratchpad'].map(name=>({
   name,description:'Fixture',parameters:{type:'object'},handler:async args=>{invoked.push([name,args.action]);return 'Confirmed';},
  })),
  servers:{obsidian:{type:'stdio',command:'/synthetic/obsidianMCP',tools:['search_vault']}},
  assert(){},assertServer:name=>assert.equal(name,'obsidian'),
 });
 try{
  const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);
  const start=f.rpc.calls.find(row=>row.method==='thread/start').params;
  assert.deepEqual(start.dynamicTools.map(tool=>tool.name),['proteus_reminders','proteus_scratchpad']);
  assert.deepEqual(start.config.mcp_servers.obsidian.enabled_tools,['search_vault']);
  const send=(id,method,params)=>f.rpc.emit('request',{id,method,params:{threadId:'thread',turnId:'turn-1',...params}});
  send(101,'item/tool/call',{tool:'proteus_reminders',arguments:{action:'list.create'}});
  send(102,'item/tool/call',{tool:'proteus_scratchpad',arguments:{action:'update'}});
  for(const [id,name] of [[103,'search_vault'],[104,'delete_note']]){
   send(id,'mcpServer/elicitation/request',{serverName:'obsidian',mode:'form',
    message:'Allow the obsidian MCP server to run tool "'+name+'"?',
    _meta:{codex_approval_kind:'mcp_tool_call',tool_params:{query:'Synthetic'}},requestedSchema:{type:'object'}});
  }
  await until(()=>f.rpc.responses.length===4);
  assert.deepEqual(invoked,[['proteus_reminders','list.create'],['proteus_scratchpad','update']]);
  assert.equal(f.rpc.responses.find(row=>row.id===103).result.action,'accept');
  assert.equal(f.rpc.responses.find(row=>row.id===104).result.action,'decline');
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
});
test('Life Ask refuses a provider that does not acknowledge read-only confinement',async()=>{
 const f=fixture();f.run.schedule.lifeAsk={requestId:'synthetic'};const request=f.rpc.request.bind(f.rpc);
 f.rpc.request=async(method,params)=>{const result=await request(method,params);if(method==='thread/start')result.sandbox={type:'dangerFullAccess'};return result;};
 try{await assert.rejects(f.provider.run(f.args),/Life Ask read-only/);assert.equal(f.rpc.calls.some(row=>row.method==='turn/start'),false);}finally{await f.provider.close();}
});
test('Life Ask follow-up returns to ordinary chat permissions and output',async()=>{
 const f=fixture();f.run.schedule.lifeAsk={requestId:'synthetic'};f.run.events=[{role:'user',text:'First'},{role:'assistant',text:'Answer'},{role:'user',text:'Follow up'}];
 try{const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);const turn=f.rpc.calls.find(row=>row.method==='turn/start').params;assert.equal(turn.outputSchema,undefined);assert.equal(f.rpc.calls.find(row=>row.method==='thread/start').params.config.web_search,'disabled');f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;}finally{await f.provider.close();}
});
test('approved Life Ask continuation gets current native Reminders and Scratchpad without selected workspace MCPs',async()=>{
 const f=fixture(),calls=[],approvals=[];
 let answer='decline';
 f.run.providerSessionId='thread';
 f.run.schedule.lifeAsk={requestId:'synthetic',actionRequestId:'synthetic'};
 f.run.events=[{role:'user',text:'Original question'},{role:'assistant',text:'Proposed action'},
  {role:'user',text:'Previously saved approval prompt',data:{inputOrigin:{kind:'life-ask-approved-action',requestId:'synthetic'}}}];
 f.provider.browser={
  reminders:async (args,id)=>{calls.push({args,id});return {record:{name:args.input.name}};},
  scratchpad:async (args,id)=>{calls.push({args,id});return {id:args.id,revision:'saved'};},
 };
 f.args.ask=async request=>{approvals.push(request);return answer;};
 try{
  const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);
  const resume=f.rpc.calls.find(row=>row.method==='thread/resume').params;
  assert.match(resume.developerInstructions,/built-in proteus_reminders and proteus_scratchpad tools/);
  assert.match(resume.developerInstructions,/require no workspace MCP selection/);
  assert.equal(resume.config.mcp_servers.unselected.enabled,false);
  const env=resume.config.mcp_servers.proteus_app.env;
  const bridge=async value=>{
   const response=await fetch(env.PROTEUS_DOCUMENT_ENDPOINT,{method:'POST',headers:{authorization:env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify(value)});
   assert.equal(response.status,200);
   return response.json();
  };
  const catalog=await bridge({action:'list'});
  assert.equal(catalog.find(tool=>tool.name==='proteus_reminders').inputSchema.properties.input.properties.name.type,'string');
  assert.match(catalog.find(tool=>tool.name==='proteus_scratchpad').description,/replaces the whole body/);
  const reminder={action:'list.create',accountId:'account',input:{name:'Shopping List'},operationId:'10000000-0000-4000-8000-000000000001'};
  const scratch={action:'update',rootId:'root',id:'scratch',expectedRevision:'before',body:'Edited',operationId:'10000000-0000-4000-8000-000000000002'};
  assert.equal((await bridge({action:'call',name:'proteus_reminders',arguments:reminder})).resultType,'failure');
  assert.equal(calls.length,0);
  answer='approve';
  assert.equal((await bridge({action:'call',name:'proteus_reminders',arguments:reminder})).record.name,'Shopping List');
  assert.equal((await bridge({action:'call',name:'proteus_scratchpad',arguments:scratch})).revision,'saved');
  assert.deepEqual(calls,[{args:reminder,id:'run'},{args:scratch,id:'run'}]);
  assert.deepEqual(approvals.map(request=>request.details.toolName),['proteus_reminders','proteus_reminders','proteus_scratchpad']);
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
});
test('Codex preserves native asynchronous question metadata and clears resolved input requests without answering them',async()=>{
 const f=fixture();let requestSignal;
 f.args.ask=async(request,signal)=>{requestSignal=signal;return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Resolved')),{once:true}));};
 try{
  const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);
  const questions=[{title:'Choose a destination',options:['A','B']},{title:'Custom answer'}];
  f.rpc.notice('item/completed',{item:{id:'question-item',type:'agentMessage',text:'Choose a destination',questions,phase:'commentary'}});
  assert.deepEqual(f.run.events.at(-1).data.userQuestions,questions);assert.equal(f.run.events.at(-1).data.providerItemId,'question-item');
  f.rpc.emit('request',{id:42,method:'item/tool/requestUserInput',params:{threadId:'thread',turnId:'turn-1',isBlocking:true,autoResolutionMs:1200,questions:[{id:'native-q',question:'Native input',options:[{label:'A'}]}]}});
  await until(()=>requestSignal);assert.equal(requestSignal.aborted,false);f.rpc.notice('serverRequest/resolved',{requestId:42});await until(()=>requestSignal.aborted);assert.equal(f.rpc.responses.some(response=>response.id===42),false);
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
});
test('Codex status reads the authenticated account without forcing token rotation and still reports a genuine sign-out',async()=>{
 const rpc=new RPC(),original=rpc.request.bind(rpc);let signedIn=true;
 rpc.request=async(method,params)=>method==='account/read'?(rpc.calls.push({method,params}),{account:signedIn&&!params.refreshToken?{type:'chatgpt'}:null}):original(method,params);
 const provider=new CodexProvider({clientFactory:()=>rpc});
 try{const online=await provider.status();assert.equal(online.available,true);assert.equal(online.models[0].id,'runtime-model');assert.equal(rpc.closed,false);assert.deepEqual(rpc.calls.find(c=>c.method==='account/read').params,{refreshToken:false});
 signedIn=false;provider.active={run:{id:'existing-turn'}};const offline=await provider.status();assert.equal(offline.available,false);assert.deepEqual(offline.models,[]);assert.match(offline.error,/Sign in/);assert.equal(rpc.closed,false,'Status must not close an active provider session');
 }finally{await provider.close();}
});
test('Codex steering receives native image/text input and keeps private image bytes until the turn settles',async()=>{
 const f=fixture(),bytes=Buffer.from('synthetic-steering-image');let file;
 try{
  const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);
  await f.provider.steer(f.run,'Correction',[{name:'shot.png',mediaType:'image/png',bytes},{name:'notes.txt',mediaType:'text/plain',bytes:Buffer.from('Synthetic notes')}]);
  const request=f.rpc.calls.at(-1);assert.equal(request.method,'turn/steer');assert.equal(request.params.expectedTurnId,'turn-1');assert.match(request.params.input.find(item=>item.type==='text'&&item.text.includes('notes.txt')).text,/Synthetic notes/);
  file=request.params.input.find(item=>item.type==='localImage').path;assert.deepEqual(fs.readFileSync(file),bytes);assertPrivate(file,0o600);
  await assert.rejects(f.provider.steer(f.run,'Unsupported',[{name:'file.pdf',mediaType:'application/pdf',bytes}]),/receive images/);
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;assert.equal(fs.existsSync(file),false);
 }finally{await f.provider.close();}
});
test('Codex preserves provider metadata and explicitly marks unknown context capacity',()=>{const m=codexModel({id:'m',supportedReasoningEfforts:[{reasoningEffort:'future'}],serviceTiers:[{id:'priority',name:'Fast'}]});assert.equal(m.controls.contextTiers[0].promptTokens,null);assert.deepEqual(m.controls.reasoningEfforts,['future']);assert.equal(m.controls.serviceTiers[0].name,'Fast');});
test('Codex maps selected context, approvals, streamed tools, completion, steering and continuation',async()=>{const f=fixture();try{const task=f.provider.run(f.args);await until(()=>f.rpc.calls.some(c=>c.method==='turn/start'));const start=f.rpc.calls.find(c=>c.method==='thread/start').params;assert.equal(start.config.mcp_servers.unselected.enabled,false);assert.equal(start.config.plugins.unselected.enabled,false);assert.equal(start.config.project_doc_max_bytes,0);assert.deepEqual(start.runtimeWorkspaceRoots,['/synthetic/work','/synthetic/other']);assert.match(start.developerInstructions,/selected context/);assert.equal(start.approvalPolicy,'untrusted');assert.equal(f.rpc.calls.find(c=>c.method==='turn/start').params.serviceTier,'priority');await f.provider.steer(f.run,'Adjustment');assert.equal(f.rpc.calls.at(-1).params.expectedTurnId,'turn-1');f.rpc.notice('item/started',{item:{id:'cmd',type:'commandExecution',command:'git status',cwd:'/synthetic/work'}});f.rpc.notice('item/commandExecution/outputDelta',{itemId:'cmd',delta:'worktree clean'});f.rpc.notice('item/completed',{item:{id:'cmd',type:'commandExecution',command:'git status',exitCode:0,aggregatedOutput:'worktree clean',status:'completed'}});f.rpc.notice('item/agentMessage/delta',{itemId:'msg',delta:'Summary'});f.rpc.notice('item/completed',{item:{id:'msg',type:'agentMessage',text:'Summary',phase:'final_answer'}});f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;assert.equal(f.run.events.find(e=>e.data?.tool).data.tool.output,'worktree clean');assert.equal(f.run.events.at(-1).data.phase,'final_answer');assert.equal(f.provider.active,null);f.run.schedule.serviceTier='';f.run.schedule.reasoningEffort='';const second=f.provider.run(f.args);await until(()=>f.rpc.turn===2);assert.ok(f.rpc.calls.some(c=>c.method==='thread/resume'&&c.params.threadId==='thread'));assert.equal(f.rpc.calls.findLast(c=>c.method==='turn/start').params.serviceTier,null);f.rpc.notice('turn/completed',{turn:{status:'completed'}});await second;}finally{await f.provider.close();}});
test('Codex sends only synthetic image inputs through private turn-scoped files and cleans up',async()=>{
 const f=fixture(),bytes=Buffer.from('synthetic-image-fixture');try{
  assert.deepEqual(f.provider.acceptedMediaTypes,['image/png','image/jpeg','image/gif','image/webp','text/plain']);
  const task=f.provider.run({...f.args,attachments:[{bytes,name:'Fixture.png',mediaType:'image/png'}]});await until(()=>f.rpc.calls.some(c=>c.method==='turn/start'));
  const input=f.rpc.calls.find(c=>c.method==='turn/start').params.input;assert.equal(input[0].type,'text');assert.equal(input[1].type,'localImage');assert.deepEqual(fs.readFileSync(input[1].path),bytes);assertPrivate(input[1].path,0o600);
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;assert.equal(fs.existsSync(input[1].path),false);
  const textTurn=f.provider.run({...f.args,attachments:[{bytes:Buffer.from('Synthetic note only'),name:'Fixture.txt',mediaType:'text/plain'}]});await until(()=>f.rpc.turn===2);assert.deepEqual(f.rpc.calls.findLast(c=>c.method==='turn/start').params.input,[{type:'text',text:'Hello'},{type:'text',text:'Attached plain text file: Fixture.txt\n\nSynthetic note only'}]);f.rpc.notice('turn/completed',{turn:{status:'completed'}});await textTurn;
  await assert.rejects(f.provider.run({...f.args,attachments:[{bytes,name:'Fixture.pdf',mediaType:'application/pdf'}]}),/can receive images/);
 }finally{await f.provider.close();}
});
test('Codex waits for native interruption and refuses unenforceable agent scopes before a turn',async()=>{const f=fixture();try{const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);f.controller.abort();await assert.rejects(task,/interrupted/);assert.ok(f.rpc.calls.some(c=>c.method==='turn/interrupt'));assert.equal(f.provider.active,null);f.provider.context.providerContext=()=>({customAgents:[{displayName:'Restricted',tools:['read']} ]});await assert.rejects(f.provider.run({...f.args,signal:new AbortController().signal}),/cannot yet enforce/);assert.equal(f.rpc.turn,1);}finally{await f.provider.close();}});
test('Codex missing executable fails promptly and close does not wait for an impossible exit', async()=>{
 const {CodexRPC}=await import('../src/providers/codex.js');const client=new CodexRPC({command:'/nonexistent/proteus-codex-fixture'});
 await assert.rejects(client.initialize(),/ENOENT/);await client.close();
});

function sandboxFixture(){
 const home=fs.realpathSync(privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-codex-policy-'))),cwd=path.join(home,'cwd'),extra=path.join(home,'extra'),outside=path.join(home,'outside');for(const root of [cwd,extra,outside])fs.mkdirSync(root);
 const f=fixture();f.run.schedule.workspace={cwd,additionalDirectories:[extra]};const store=new PermissionStore(home);f.args.permissionProfile=()=>store.describe(f.run.schedule);return {...f,home,cwd,extra,outside,store,dispose:async()=>{await f.provider.close();fs.rmSync(home,{recursive:true,force:true});}};
}
test('Codex Ask and Custom remain read-only; Trusted uses only canonical granted workspace roots',async()=>{
 const f=sandboxFixture();try{
  for(const mode of ['ask','custom']){f.store.setMode(f.run.schedule,mode);assert.equal(codexSandbox(f.run.schedule,f.store.describe(f.run.schedule)).sandbox,'read-only');}
  f.store.setMode(f.run.schedule,'trusted');const profile=f.store.describe(f.run.schedule),policy=codexSandbox(f.run.schedule,profile);
  assert.deepEqual(policy.runtimeWorkspaceRoots,[f.cwd,f.extra].sort());assert.equal(policy.policy.networkAccess,false);assert.equal(policy.policy.excludeTmpdirEnvVar,true);assert.equal(policy.policy.excludeSlashTmp,true);
  assert.equal(f.store.decide(f.run.schedule,{kind:'shell',fullCommandText:'python3 helper.py'}).allowed,false,'Trusted folder writes do not auto-approve Python');
  profile.folders=profile.folders.filter(folder=>folder.path!==f.extra);assert.deepEqual(codexSandbox(f.run.schedule,profile).runtimeWorkspaceRoots,[f.cwd]);
  profile.folders=[];assert.equal(codexSandbox(f.run.schedule,profile).sandbox,'read-only','cwd cannot become implicitly writable without its grant');
  const oldProfile=f.store.describe(f.run.schedule);fs.rmdirSync(f.extra);fs.symlinkSync(f.outside,f.extra);assert.deepEqual(codexSandbox(f.run.schedule,oldProfile).runtimeWorkspaceRoots,[f.cwd],'retargeted symlink does not transfer trust');assert.equal(codexSandbox(f.run.schedule,f.store.describe(f.run.schedule)).sandbox,'read-only','changed context no longer matches the old saved permission profile');
 }finally{await f.dispose();}
});
test('Codex validates resolved runtime policy and refuses extra roots, network, temp writes or different reviewer',async()=>{
 const f=sandboxFixture();try{f.store.setMode(f.run.schedule,'trusted');const expected=codexSandbox(f.run.schedule,f.store.describe(f.run.schedule));const good={cwd:f.cwd,approvalPolicy:'untrusted',approvalsReviewer:'user',runtimeWorkspaceRoots:expected.runtimeWorkspaceRoots,sandbox:{...expected.policy,writableRoots:[f.extra]}};
 assert.doesNotThrow(()=>verifyCodexSandbox(good,expected,f.cwd));
 for(const alter of [v=>v.sandbox.writableRoots.push(f.outside),v=>v.sandbox.networkAccess=true,v=>v.sandbox.excludeSlashTmp=false,v=>v.sandbox.excludeTmpdirEnvVar=false,v=>v.approvalPolicy='never',v=>v.approvalsReviewer='auto_review',v=>v.runtimeWorkspaceRoots.push(f.outside),v=>v.sandbox.type='dangerFullAccess']){const value=structuredClone(good);alter(value);assert.throws(()=>verifyCodexSandbox(value,expected,f.cwd),/did not confirm/);}
 }finally{await f.dispose();}
});
test('Codex threads and continuation enforce exact trusted policy, retain protected approval gates, and stop on revocation',async()=>{
 const f=sandboxFixture();try{f.store.setMode(f.run.schedule,'trusted');const requests=[];f.args.ask=async request=>{requests.push(request);return f.store.decide(f.run.schedule,request.details).allowed?'approve-auto':'decline';};
 const first=f.provider.run(f.args);await until(()=>f.rpc.turn===1);const start=f.rpc.calls.find(c=>c.method==='thread/start').params;assert.equal(start.sandbox,'workspace-write');assert.equal(start.approvalPolicy,'untrusted');assert.deepEqual(f.rpc.calls.find(c=>c.method==='turn/start').params.sandboxPolicy.writableRoots,[f.cwd,f.extra].sort());
 for(const [id,extra] of [[1,{}],[2,{additionalPermissions:{fileSystem:{write:[f.outside]}}}],[3,{networkApprovalContext:{host:'example.test'}}]]){f.rpc.emit('request',{id,method:'item/commandExecution/requestApproval',params:{threadId:'thread',itemId:'command-'+id,command:'python3 helper.py',...extra}});await until(()=>f.rpc.responses.some(r=>r.id===id));assert.equal(f.rpc.responses.find(r=>r.id===id).result.decision,'decline');}
 assert.equal(requests[1].details.requestSandboxBypass,true);assert.equal(requests[2].details.managedApprovalRequired,true);
 f.rpc.notice('turn/completed',{turn:{status:'completed'}});await first;
 const second=f.provider.run(f.args);await until(()=>f.rpc.turn===2);assert.equal(f.rpc.calls.findLast(c=>c.method==='thread/resume').params.sandbox,'workspace-write');
 f.store.revoke(f.store.describe(f.run.schedule).id,f.store.get().revision);f.provider.recheckPermissions();await assert.rejects(second,/permissions changed/);assert.equal(f.rpc.closed,false,'wait for native interruption instead of killing the runtime before its tools can stop');assert.ok(f.rpc.calls.some(c=>c.method==='turn/interrupt'));
 }finally{await f.dispose();}
});
test('Codex existing Autopilot never auto-approves sandbox expansion or managed network requests',async()=>{
 const f=sandboxFixture();try{f.store.setMode(f.run.schedule,'autopilot');for(const request of [{kind:'shell',fullCommandText:'python3 helper.py',requestSandboxBypass:true},{kind:'shell',fullCommandText:'curl example.test',managedApprovalRequired:true}])assert.equal(f.store.decide(f.run.schedule,request).allowed,false);
 f.store.setMode(f.run.schedule,'custom');assert.equal(codexSandbox(f.run.schedule,f.store.describe(f.run.schedule)).sandbox,'read-only','retained folder rules alone do not opt Custom into workspace-write');
 }finally{await f.dispose();}
});

test('Codex document tool remains available on resumed chats and enforces approval',async()=>{
 const f=fixture();let opened=0;f.provider.browser={openDocument:async()=>{opened++;return {opened:true};}};
 f.args.ask=async()=> 'deny';
 try{for(let turn=1;turn<=2;turn++){
  const task=f.provider.run(f.args);await until(()=>f.rpc.turn===turn);
  const params=f.rpc.calls.findLast(c=>c.method=== (turn===1?'thread/start':'thread/resume')).params;
  const config=params.config.mcp_servers.proteus_app,env=config.env;
  assert.equal(config.enabled,true);assert.match(params.developerInstructions,/proteus_open_document/);
  const response=await fetch(env.PROTEUS_DOCUMENT_ENDPOINT,{method:'POST',headers:{authorization:env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify({action:'open',arguments:{path:'/synthetic/doc.md'}})});
  assert.equal(response.status,400);assert.equal(opened,0);
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
  await assert.rejects(fetch(env.PROTEUS_DOCUMENT_ENDPOINT));
 }}finally{await f.provider.close();}
});

test('chat-only folder grants reach Codex roots without granting the original cwd under Ask',async()=>{
 const f=sandboxFixture();try{
  const read={...f.store.describe(f.run.schedule),mode:'custom',chatFolders:[{path:f.outside,access:'read'}],folders:[{path:f.outside,access:'read'}]};
  const limited=codexSandbox(f.run.schedule,read);assert.equal(limited.sandbox,'read-only');assert.ok(limited.runtimeWorkspaceRoots.includes(f.outside));
  f.store.setMode(f.run.schedule,'trusted');const trusted=f.store.describe(f.run.schedule);trusted.chatFolders=[{path:f.outside,access:'read-write'}];trusted.folders.push(...trusted.chatFolders);
  assert.ok(codexSandbox(f.run.schedule,trusted).policy.writableRoots.includes(f.outside));
  trusted.chatFolders=[];trusted.folders=trusted.folders.filter(g=>g.path!==f.outside);assert.ok(!codexSandbox(f.run.schedule,trusted).policy.writableRoots.includes(f.outside));
 }finally{await f.dispose();}
});

test('Codex records its isolated provider session home without changing the process environment',async()=>{
 const f=fixture(),original=process.env.CODEX_HOME;f.provider.options.env={...process.env,CODEX_HOME:'/synthetic/private-preview/codex'};
 try{const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);assert.equal(f.run.providerHome,'/synthetic/private-preview/codex');assert.equal(process.env.CODEX_HOME,original);f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;}finally{await f.provider.close();}
});

test('resumed Codex chats receive current browser/tab schemas through a turn-bound approval-checked MCP catalog',async()=>{
 const f=fixture();const calls=[],approvals=[];let answer='decline';
 f.provider.browser={agent:async(args,id)=>{calls.push({args,id});return {id:'synthetic-tab',loaded:false,hidden:true};},manageTabs:async args=>{calls.push({args});return {tabs:[]};}};
 f.args.ask=async request=>{approvals.push(request);return answer;};
 const bridge=async(env,value)=>{const response=await fetch(env.PROTEUS_DOCUMENT_ENDPOINT,{method:'POST',headers:{authorization:env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify(value)});return {status:response.status,value:await response.json()};};
 try{
  const first=f.provider.run(f.args);await until(()=>f.rpc.turn===1);const start=f.rpc.calls.find(c=>c.method==='thread/start').params;
  assert.ok(start.dynamicTools.some(t=>t.name==='proteus_browser'));f.rpc.notice('turn/completed',{turn:{status:'completed'}});await first;
  // Simulate resuming an old saved thread: the provider does not accept dynamicTools on resume.
  const second=f.provider.run(f.args);await until(()=>f.rpc.turn===2);const resume=f.rpc.calls.findLast(c=>c.method==='thread/resume').params;
  assert.equal(resume.dynamicTools,undefined);assert.match(resume.developerInstructions,/fresh tools published by the proteus_app MCP server/);
  const env=resume.config.mcp_servers.proteus_app.env;const listed=await bridge(env,{action:'list'});assert.equal(listed.status,200);
  const browser=listed.value.find(t=>t.name==='proteus_browser'),tabs=listed.value.find(t=>t.name==='proteus_tabs');assert.ok(browser&&tabs);assert.ok(browser.inputSchema.properties.action.enum.includes('load'));assert.equal(browser.inputSchema.properties.hidden.type,'boolean');assert.equal(browser.inputSchema.properties.unloaded.type,'boolean');assert.match(browser.description,/human-opened tabs require explicit sharing/);assert.ok(browser.inputSchema.properties.action.enum.includes('request-access'));
  const args={action:'open',url:'https://fixture.invalid',hidden:true,unloaded:true,profileId:'fixture'};
  const denied=await bridge(env,{action:'call',name:'proteus_browser',arguments:args});assert.equal(denied.value.resultType,'failure');assert.equal(calls.length,0);
  answer='approve';const opened=await bridge(env,{action:'call',name:'proteus_browser',arguments:args});assert.equal(opened.status,200);assert.deepEqual(calls,[{args,id:'run'}]);assert.equal(approvals.at(-1).details.toolName,'proteus_browser');assert.equal(approvals.at(-1).details.kind,'custom-tool');
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await second;await assert.rejects(bridge(env,{action:'list'}));
  const third=f.provider.run(f.args);await until(()=>f.rpc.turn===3);const next=f.rpc.calls.findLast(c=>c.method==='thread/resume').params.config.mcp_servers.proteus_app.env;assert.notEqual(next.PROTEUS_DOCUMENT_CAPABILITY,env.PROTEUS_DOCUMENT_CAPABILITY);assert.ok((await bridge(next,{action:'list'})).value.some(t=>t.name==='proteus_tabs'));f.rpc.notice('turn/completed',{turn:{status:'completed'}});await third;
 }finally{await f.provider.close();}
});

test('new Codex desktop observations use MCP images and one exact native approval without approving a replay',async()=>{
 const f=fixture(),approvals=[],calls=[];let answer='approve';
 f.provider.browser={desktopControl:{handle:async args=>{calls.push(args);return {content:[{type:'text',text:'Synthetic window pixels'},{type:'image',mimeType:'image/png',data:'aGVsbG8='}]};}}};
 f.args.ask=async request=>{approvals.push(request);return answer;};
 try{
  const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);const params=f.rpc.calls.find(call=>call.method==='thread/start').params;
  assert.ok(!params.dynamicTools.some(tool=>tool.name==='proteus_desktop'));const env=params.config.mcp_servers.proteus_app.env;
  const args={action:'call',tool:'get_window_state',arguments:{pid:10,window_id:20}};
  const elicitation={method:'mcpServer/elicitation/request',id:91,params:{threadId:'thread',turnId:'turn-1',serverName:'proteus_app',mode:'form',_meta:{codex_approval_kind:'mcp_tool_call',tool_params:args},message:'Allow the proteus_app MCP server to run tool "proteus_desktop"?',requestedSchema:{type:'object',properties:{}}}};
  f.rpc.emit('request',elicitation);await until(()=>f.rpc.responses.some(row=>row.id===91));assert.equal(f.rpc.responses.find(row=>row.id===91).result.action,'accept');
  const invoke=async value=>{const response=await fetch(env.PROTEUS_DOCUMENT_ENDPOINT,{method:'POST',headers:{authorization:env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify({action:'call',name:'proteus_desktop',arguments:value})});return response.json();};
  const result=await invoke(args);assert.equal(result.binaryResultsForLlm[0].data,'aGVsbG8=');assert.equal(approvals.length,1);assert.deepEqual(calls,[args]);
  answer='deny';const denied=await invoke(args);assert.equal(denied.resultType,'failure');assert.equal(approvals.length,2);assert.equal(calls.length,1,'consumed native approval never authorizes a second action');
  f.rpc.emit('request',{...elicitation,id:92,params:{...elicitation.params,serverName:'unselected'}});await until(()=>f.rpc.responses.some(row=>row.id===92));assert.equal(f.rpc.responses.find(row=>row.id===92).result.action,'decline');assert.equal(approvals.length,2);
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;await assert.rejects(invoke(args));
 }finally{await f.provider.close();}
});

test('Codex folder reviews use the fresh owner bridge with time for an explicit decision',async t=>{
 const f=fixture(),root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'codex-folder-review-')));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const turn={controller:new AbortController()},run=f.run;run.trigger='chat';
 let decide,request,running;
 const engine={running:new Map([[run.id,turn]]),getRun:()=>run,describePermissions:()=>({id:'synthetic'}),persist(){},now:()=>Date.now(),ask:(_run,value)=>{request=value;return new Promise(resolve=>{decide=resolve;});}};
 f.provider.chatControl={service:{engine}};
 try{
  running=f.provider.run(f.args);await until(()=>f.rpc.turn===1);
  const params=f.rpc.calls.find(item=>item.method==='thread/start').params,config=params.config.mcp_servers.proteus_app;
  assert.equal(config.tool_timeout_sec,1800);assert.match(params.developerInstructions,/proteus_app MCP tool for folder-access/);
  assert.ok(!params.dynamicTools.some(tool=>tool.name==='proteus_folder_access'));
  const operation=fetch(config.env.PROTEUS_DOCUMENT_ENDPOINT,{method:'POST',headers:{authorization:config.env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify({action:'call',name:'proteus_folder_access',arguments:{action:'request',folder:root,access:'read',operationId:'842f2453-4abb-462a-be48-481f1c28bb7e',reason:'Read synthetic fixture'}})});
  await until(()=>request);assert.equal(request.details.managedApprovalRequired,true);
  assert.match(request.question,/for this chat/);assert.equal(run.folderAccessRequests['842f2453-4abb-462a-be48-481f1c28bb7e'].status,'pending');
  decide('deny');const result=await (await operation).json();assert.equal(result.status,'denied');
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await running;
 }finally{decide?.('deny');await f.provider.close();await running?.catch(()=>{});}
});
test('resumed browser approval cannot perform an action after its turn ends',async()=>{
 const f=fixture();let approve,calls=0;f.run.providerSessionId='thread';f.provider.browser={agent:async()=>{calls++;return {};}};f.args.ask=()=>new Promise(resolve=>{approve=resolve;});
 try{
  const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);const env=f.rpc.calls.find(c=>c.method==='thread/resume').params.config.mcp_servers.proteus_app.env;
  const pending=fetch(env.PROTEUS_DOCUMENT_ENDPOINT,{method:'POST',headers:{authorization:env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify({action:'call',name:'proteus_browser',arguments:{action:'close',tabId:'fixture'}})});pending.catch(()=>{});await until(()=>approve);
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;approve('approve');await new Promise(resolve=>setTimeout(resolve,10));assert.equal(calls,0);await assert.rejects(pending);
 }finally{await f.provider.close();}
});

test('all selected MCP servers use saved scoped rules across transports and preserve Ask',async t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-mcp-approval-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const f=fixture(),selected={tracker:{command:'/synthetic/not-executed',tools:['items']},knowledge:{type:'http',url:'https://synthetic.invalid/mcp',tools:['items']}};
 f.provider.context.providerContext=()=>({instructionText:'',customAgents:[],disabledLegacyMcp:[],disabledSkills:[],mcpServers:selected});f.run.schedule.workspace={cwd:home,additionalDirectories:[]};
 const oldStore=new PermissionStore(home),query={kind:'mcp',serverName:'tracker',toolName:'items',args:{action:'get'}};
 oldStore.remember(f.run.schedule,query,'always-tool');const store=new PermissionStore(home),bytes=fs.readFileSync(store.file);const requests=[];
 f.args.ask=async request=>{if(request.details.toolName==='*')return 'approve';requests.push(request);return store.decide(f.run.schedule,request.details).allowed?'approve-auto':'decline';};
 const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);
 const approval=(id,serverName,action='get',tool='items')=>({id,method:'mcpServer/elicitation/request',params:{threadId:'thread',turnId:'turn-1',serverName,mode:'form',message:`Allow the ${serverName} MCP server to run tool "${tool}"?`,_meta:{codex_approval_kind:'mcp_tool_call',tool_params:{action}},requestedSchema:{type:'object',properties:{}}}});
 for(const [id,server,action,expected]of [[100,'tracker','get','accept'],[101,'knowledge','get','decline'],[102,'tracker','delete','decline'],[103,'unselected','get','decline']]){f.rpc.emit('request',approval(id,server,action));await until(()=>f.rpc.responses.some(r=>r.id===id));assert.equal(f.rpc.responses.find(r=>r.id===id).result.action,expected);}
 assert.equal(requests.length,3);f.rpc.emit('request',approval(100,'tracker'));await new Promise(r=>setTimeout(r,10));assert.equal(f.rpc.responses.filter(r=>r.id===100).length,1);
 assert.deepEqual(fs.readFileSync(store.file),bytes,'existing rules remain byte-for-byte unchanged');
 store.setMode(f.run.schedule,'ask');f.rpc.emit('request',approval(104,'tracker'));await until(()=>f.rpc.responses.some(r=>r.id===104));assert.equal(f.rpc.responses.find(r=>r.id===104).result.action,'decline');
 f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;await f.provider.close();
});

test('native Codex read-only MCP policy covers connection and only annotated calls on the selected server',async t=>{
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'codex-ro-mcp-')));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const f=fixture(),store=new PermissionStore(root),profile={mode:'custom',readOnlyTools:true,rules:[],folders:[]},requests=[];
 f.provider.context.providerContext=()=>({instructionText:'',customAgents:[],disabledLegacyMcp:[],disabledSkills:[],mcpServers:{tracker:{command:'/synthetic/not-executed'}}});
 f.args.permissionProfile=()=>profile;f.args.ask=async request=>{requests.push(request);return store.decide(f.run.schedule,request.details,profile).allowed?'approve-auto':'decline';};
 const nativeRequest=f.rpc.request.bind(f.rpc);f.rpc.request=async(method,args)=>{if(method==='mcpServerStatus/list'){assert.equal(args.threadId,'thread');assert.equal(args.serverName,'tracker');return {data:[{name:'tracker',runtimeStatus:'connected',tools:{lookup:{name:'lookup',annotations:{readOnlyHint:true}},modify:{name:'modify',annotations:{readOnlyHint:false}}}}]};}return nativeRequest(method,args);};
 try{
  const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);assert.equal(requests[0].details.kind,'mcp-connect');
  for(const [id,name,expected]of [[801,'lookup','accept'],[802,'modify','decline'],[803,'unknown','decline']]){
   f.rpc.emit('request',{id,method:'mcpServer/elicitation/request',params:{threadId:'thread',turnId:'turn-1',serverName:'tracker',mode:'form',message:'Allow the tracker MCP server to run tool "'+name+'"?',_meta:{codex_approval_kind:'mcp_tool_call',tool_params:{}},requestedSchema:{type:'object',properties:{}}}});
   await until(()=>f.rpc.responses.some(row=>row.id===id));assert.equal(f.rpc.responses.find(row=>row.id===id).result.action,expected);
  }
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
});
test('Codex verified child approvals use the parent policy and unverified threads report an adapter rejection',async()=>{
 const f=fixture(),requests=[],errors=[];f.rpc.write=message=>errors.push(message);f.args.ask=async request=>{requests.push(request);return 'approve-auto';};
 try{
  const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);
  assert.equal(f.rpc.calls.find(c=>c.method==='thread/start').params.config.features.multi_agent,true);
  f.rpc.notice('item/completed',{item:{type:'collabAgentToolCall',tool:'spawnAgent',id:'spawn',senderThreadId:'thread',receiverThreadIds:['child'],agentsStates:{child:{status:'running'}}}});
  f.rpc.emit('request',{id:901,method:'item/commandExecution/requestApproval',params:{threadId:'child',turnId:'child-turn',itemId:'child-command',command:'node --test synthetic.test.js'}});
  await until(()=>f.rpc.responses.some(r=>r.id===901));assert.equal(f.rpc.responses.find(r=>r.id===901).result.decision,'accept');assert.equal(requests.at(-1).details.fullCommandText,'node --test synthetic.test.js');
  f.rpc.emit('request',{id:902,method:'item/commandExecution/requestApproval',params:{threadId:'unrelated',command:'node --test'}});
  await until(()=>errors.some(r=>r.id===902));assert.match(errors.find(r=>r.id===902).error.message,/adapter scope rejection/);assert.equal(requests.length,1);
  f.rpc.notice('item/completed',{threadId:'child',item:{id:'child-output',type:'agentMessage',text:'Child result'}});assert.equal(f.run.events.some(e=>e.text==='Child result'),false);assert.equal(f.run.subagents[0].events[0].text,'Child result');
  f.rpc.notice('turn/completed',{threadId:'child',turn:{id:'child-turn',status:'completed'}});assert.equal(f.provider.active.turnId,'turn-1');
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
});


test('explicit schedule MCP servers survive excluded defaults without enabling unrelated native defaults',async()=>{
 const f=fixture();f.run.schedule.mcpServers={scoped:{command:'/synthetic/not-executed'},blocked:{command:'never-start'}};f.provider.context.providerContext=()=>({instructionText:'selected only',customAgents:[],disabledLegacyMcp:['blocked','unselected'],disabledSkills:[],mcpServers:{}});
 const approvals=[];f.args.ask=async request=>{approvals.push(request);return 'approve';};
 try{const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);const config=f.rpc.calls.find(call=>call.method==='thread/start').params.config.mcp_servers;assert.equal(config.scoped.command,'/synthetic/not-executed');assert.equal(config.unselected.enabled,false);assert.equal(config.blocked,undefined);assert.deepEqual(approvals.filter(request=>request.details?.kind==='mcp-connect').map(request=>request.details.serverName),['scoped']);f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;}finally{await f.provider.close();}
});

test('Codex attaches only the owner bridge and leaves actual managed tool authorization to that bridge',async()=>{
 const f=fixture(),asked=[];f.args.ask=async request=>{asked.push(request);return 'approve';};
 const server={type:'stdio',command:process.execPath,args:['synthetic-owner-client'],env:{PROTEUS_MANAGED_MCP_CAPABILITY:'synthetic'}};
 f.args.managedMcp={example:server};
 try{
  const task=f.provider.run(f.args);await until(()=>f.provider.active?.turnId);
  const config=f.rpc.calls.find(c=>c.method==='thread/start').params.config.mcp_servers.example;
  assert.equal(config.command,process.execPath);assert.deepEqual(config.env,server.env);assert.equal(asked.length,0);
  f.rpc.emit('request',{id:992,method:'mcpServer/elicitation/request',params:{threadId:'thread',turnId:'turn-1',serverName:'example',mode:'form',message:'Allow the example MCP server to run tool "write"?',requestedSchema:{type:'object',properties:{}},_meta:{codex_approval_kind:'mcp_tool_call',tool_params:{value:'synthetic'}}}});
  await until(()=>f.rpc.responses.some(r=>r.id===992));assert.equal(f.rpc.responses.find(r=>r.id===992).result.action,'accept');assert.equal(asked.length,0,'the downstream owner lease enforces the operation once');
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
 const conflict=fixture();conflict.run.schedule.mcpServers={example:{command:'competing'}};
 await assert.rejects(conflict.provider.run({...conflict.args,managedMcp:{example:server}}),/competing/);await conflict.provider.close();
});

test('Codex scoped MCP transport defers all execution consent to the captured host handler',async()=>{
 const f=fixture();const args={operationId:'synthetic-operation',argv:['synthetic-not-executed']};let calls=0;
 f.args.scopedTools=[{name:'proteus_exec',description:'synthetic consent owner',parameters:{type:'object'},handler:async()=>{calls++;return {identityConsentRequired:true};}}];
 const approvals=[];f.args.ask=async request=>{approvals.push(request);return 'decline';};
 try{
  const task=f.provider.run(f.args);await until(()=>f.rpc.turn===1);const env=f.rpc.calls.find(row=>row.method==='thread/start').params.config.mcp_servers.proteus_app.env;
  const elicitation=(id,serverName='proteus_app',name='proteus_exec')=>({id,method:'mcpServer/elicitation/request',params:{threadId:'thread',turnId:'turn-1',serverName,mode:'form',message:`Allow the ${serverName} MCP server to run tool "${name}"?`,_meta:{codex_approval_kind:'mcp_tool_call',tool_params:args},requestedSchema:{type:'object',properties:{}}}});
  f.rpc.emit('request',elicitation(201));await until(()=>f.rpc.responses.some(row=>row.id===201));assert.equal(f.rpc.responses.find(row=>row.id===201).result.action,'accept');assert.equal(approvals.length,0);assert.equal(calls,0,'transport acceptance executes nothing');
  for(let i=0;i<2;i++){const r=await fetch(env.PROTEUS_DOCUMENT_ENDPOINT,{method:'POST',headers:{authorization:env.PROTEUS_DOCUMENT_CAPABILITY},body:JSON.stringify({action:'call',name:'proteus_exec',arguments:args})});assert.deepEqual(await r.json(),{identityConsentRequired:true});}
  assert.equal(calls,2,'every bridge invocation still reaches the host identity gate');assert.equal(approvals.length,0);
  f.rpc.emit('request',elicitation(202,'unselected'));await until(()=>f.rpc.responses.some(row=>row.id===202));assert.equal(f.rpc.responses.find(row=>row.id===202).result.action,'decline');
  f.rpc.notice('turn/completed',{turn:{status:'completed'}});await task;
 }finally{await f.provider.close();}
});
