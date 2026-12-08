import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {startServer} from '../src/server.js';
import {requestFolderAccess} from '../src/services/chats/folder-access.js';
import {addScheduleAccess,revokeScheduleAccess} from '../src/services/scheduling/access-overlay.js';
import {revision} from '../src/services/scheduling/schedules.js';
import {commandIdentity,qualifyScopedCommandRuntime,runScopedCommand} from '../src/services/scheduling/host-scoped-executor.js';
import {until} from './remote-client.mjs';
const supported=process.platform==='darwin';
test('a replaced saved folder cannot be used after a command approval wait',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t),folder=path.join(dir,'saved');fs.mkdirSync(folder);let app;
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});});
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({scopedTools})=>{await scopedTools[0].handler({operationId:randomUUID(),argv:[process.execPath,'-e','require("fs").writeFileSync("ran.json","true")']});}};
 app=await startServer({home:path.join(dir,'owner'),port:0,timers:false,withSeed:false,providers:{codex:adapter}});
 app.engine.schedules.save(addScheduleAccess(schedule,{folder:{path:folder,access:'read'}}));
 const run=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>run.pending||run.status==='failed');assert.ok(run.pending);
 fs.renameSync(folder,folder+'-original');fs.mkdirSync(folder);
 assert.throws(()=>app.engine.reply(run.id,'allow-once',run.pending.id),/Permission scope changed/);
 assert.equal(fs.existsSync(path.join(dir,'ran.json')),false);
});
function fixture(t){const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'host-execution-')));return {dir,schedule:{schemaVersion:1,id:'portable-fixture',name:'Portable fixture',provider:'codex',model:'fixture',workspace:{cwd:dir,additionalDirectories:[]},cron:'0 9 * * *',timezone:'UTC',misfire:'skip',prompt:'Process the synthetic inbox with proteus_exec',enabled:false,contextSelection:{selectedIds:[],includeDefaults:false},mcpServers:{},executionPermissions:{mode:'custom',sandboxedCommands:true,folders:[{path:dir,access:'read-write'}],rules:[]}}};}
test('a scoped schedule can request temporary repair writes and must approve its command separately',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t),repair=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'schedule-repair-')));
 schedule.executionPermissions.folders.push({path:repair,access:'read'});
 let app;let askForFolder=true;const outcomes=[];
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true});fs.rmSync(repair,{recursive:true,force:true});});
 const target=path.join(repair,'repair.txt');
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({run,scopedTools})=>{
  if(askForFolder){
   const receipt=await requestFolderAccess(app.engine,run.id,{action:'request',operationId:randomUUID(),folder:repair,access:'read-write',reason:'Update the synthetic workflow'});
   assert.equal(receipt.granted,true);
  }
  const result=JSON.parse(await scopedTools[0].handler({operationId:randomUUID(),argv:[process.execPath,'-e','require("node:fs").writeFileSync(process.argv[1],"approved repair")',target]}));
  outcomes.push(result.exitCode);
 }};
 app=await startServer({home:path.join(dir,'owner'),port:0,timers:false,withSeed:false,providers:{codex:adapter}});
 app.engine.schedules.save(schedule);
 const start=()=>app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');
 const first=start();await until(()=>first.pending?.details.kind==='folder-access');
 assert.deepEqual(first.pending.permissionChoices,[]);assert.equal(first.pending.details.args.scope,'turn');
 assert.equal(fs.existsSync(target),false);app.engine.reply(first.id,'approve',first.pending.id);
 await until(()=>first.pending?.details.kind==='scoped-command');
 assert.equal(fs.existsSync(target),false);app.engine.reply(first.id,'approve',first.pending.id);
 await until(()=>['completed','failed'].includes(first.status));assert.equal(first.status,'completed');
 assert.equal(fs.readFileSync(target,'utf8'),'approved repair');assert.equal(app.engine.schedules.get(schedule.id).accessOverlay,undefined);
 fs.rmSync(target);askForFolder=false;
 const second=start();await until(()=>second.pending?.details.kind==='scoped-command');app.engine.reply(second.id,'approve',second.pending.id);
 await until(()=>['completed','failed'].includes(second.status));assert.equal(second.status,'completed');
 assert.equal(fs.existsSync(target),false);assert.deepEqual(outcomes,[0,1]);
});
test('a routine folder repair can be explicitly saved on only its owning schedule',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t),extra=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'schedule-routine-')));
 let app,receipt;
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true});fs.rmSync(extra,{recursive:true,force:true});});
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({run})=>{
  receipt=await requestFolderAccess(app.engine,run.id,{action:'request',operationId:randomUUID(),scope:'schedule',folder:extra,access:'read',reason:'Read the configured inbox on future runs'});
 }};
 app=await startServer({home:path.join(dir,'owner'),port:0,timers:false,withSeed:false,providers:{codex:adapter}});
 app.engine.schedules.save(schedule);app.engine.schedules.save({...schedule,id:'unrelated-schedule'});
 const run=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');
 await until(()=>run.pending?.details.kind==='folder-access');assert.equal(run.pending.details.args.scope,'schedule');
 assert.equal(app.engine.schedules.get(schedule.id).accessOverlay,undefined);app.engine.reply(run.id,'approve',run.pending.id);
 await until(()=>['completed','failed'].includes(run.status));assert.equal(run.status,'completed',run.events.at(-1)?.text);assert.equal(receipt.granted,true);
 const saved=app.engine.schedules.get(schedule.id).accessOverlay.grants;
 assert.deepEqual(saved.map(grant=>grant.folder),[{path:extra,access:'read'}]);assert.equal(app.engine.schedules.get('unrelated-schedule').accessOverlay,undefined);
});
test('actual host runtime denies filesystem/network escape with a clean environment',{skip:!supported},async()=>{
 const result=await qualifyScopedCommandRuntime({refresh:true});assert.equal(result.verified,true);assert.equal(result.modelTurnStarted,false);assert.equal(result.credentialIPC,'denied');
});
test('JSON input has separate exact consent and accepts changing data across runs',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t);let app,step=0;const results=[];
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});});
 const argv=[process.execPath,'-e','const data=require("fs").readFileSync(0,"utf8");console.log(data?JSON.parse(data).receipt:"plain")'];
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({scopedTools})=>{
  const tool=scopedTools.find(tool=>tool.name==='proteus_exec');step++;
  const result=JSON.parse(await tool.handler({operationId:randomUUID(),argv,...(step>1?{inputJson:JSON.stringify({receipt:'receipt-'+step})}:{})}));
  assert.equal(result.exitCode,0,result.stderr);results.push(result.stdout.trim());
 }};
 app=await startServer({home:path.join(dir,'owner'),port:0,timers:false,withSeed:false,providers:{codex:adapter}});app.engine.schedules.save(schedule);
 for(let i=0;i<3;i++){
  const run=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');
  await until(()=>run.pending||['completed','failed'].includes(run.status));
  if(i<2){
   assert.ok(run.pending);
   const choices=run.pending.permissionChoices.map(choice=>choice.value);
   if(i===0){assert.ok(choices.includes('allow-schedule-scoped'));app.engine.reply(run.id,'allow-schedule-scoped',run.pending.id);}
   else{assert.deepEqual(choices,['allow-schedule']);app.engine.reply(run.id,'allow-schedule',run.pending.id);}
  }else assert.equal(run.pending,null);
  await until(()=>['completed','failed'].includes(run.status));assert.equal(run.status,'completed',JSON.stringify(run.events.slice(-2)));
 }
 assert.deepEqual(results,['plain','receipt-2','receipt-3']);
});
test('supervised native inbox command consent survives provider switch, replay and revocation',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t);let app,outputs=[],asks=0;
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});});
 fs.mkdirSync(path.join(dir,'inbox'));fs.mkdirSync(path.join(dir,'artifacts'));fs.writeFileSync(path.join(dir,'inbox','one.json'),JSON.stringify({id:'one',amount:3}));fs.writeFileSync(path.join(dir,'inbox','two.json'),JSON.stringify({id:'two',amount:7}));
 fs.writeFileSync(path.join(dir,'process.py'),'import json,pathlib\nr=pathlib.Path("."); records=[json.loads(p.read_text()) for p in sorted((r/"inbox").glob("*.json"))]; result={"count":len(records),"total":sum(v["amount"] for v in records)}; (r/"artifacts"/"totals.json").write_text(json.dumps(result,sort_keys=True)); print(json.dumps(result,sort_keys=True))\n');
 const argv=['/usr/bin/python3','process.py'];
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({scopedTools,emit})=>{const tool=scopedTools.find(tool=>tool.name==='proteus_exec');assert.ok(tool);const args={operationId:randomUUID(),argv};const result=JSON.parse(await tool.handler(args));assert.equal(result.exitCode,0,result.stderr);const replay=JSON.parse(await tool.handler(args));assert.equal(replay.replayed,true);assert.equal(replay.stdout,result.stdout);outputs.push(JSON.parse(result.stdout));emit('assistant','Synthetic inbox processed.');}};
 app=await startServer({home:path.join(dir,'owner'),port:0,timers:false,withSeed:false,providers:{codex:adapter,copilot:adapter,claude:adapter}});app.engine.schedules.save(schedule);
 for(const provider of ['codex','copilot','claude']){
  const current=app.engine.schedules.get(schedule.id);app.engine.schedules.save({...current,provider},revision(current));const run=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');
  await until(()=>run.pending||['completed','failed'].includes(run.status));
  if(run.pending){asks++;assert.equal(provider,'codex');assert.equal(run.pending.details.kind,'scoped-command');app.engine.reply(run.id,'allow-schedule',run.pending.id);}
  await until(()=>['completed','failed'].includes(run.status));assert.equal(run.status,'completed',JSON.stringify(run.events.slice(-2)));
 }
 assert.equal(asks,1);assert.deepEqual(outputs,[{count:2,total:10},{count:2,total:10},{count:2,total:10}]);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'artifacts','totals.json'))),{count:2,total:10});
 const saved=app.engine.schedules.get(schedule.id);assert.equal(saved.accessOverlay.grants.filter(grant=>grant.command).length,1);
 const revoked=revokeScheduleAccess(saved,saved.accessOverlay.grants.find(grant=>grant.command).id);app.engine.schedules.save(revoked,revision(saved));
 const denied=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>denied.pending||denied.status==='failed');assert.ok(denied.pending);app.engine.reply(denied.id,'deny',denied.pending.id);await until(()=>denied.status==='failed');assert.equal(outputs.length,3);
 const before=commandIdentity(saved,argv);fs.appendFileSync(path.join(dir,'process.py'),'\n# changed source\n');assert.notEqual(commandIdentity(saved,argv).digest,before.digest);
 const run=app.engine.createRun(saved,'manual');await until(()=>run.pending||run.status==='failed');assert.ok(run.pending);app.engine.reply(run.id,'deny',run.pending.id);await until(()=>run.status==='failed');assert.equal(outputs.length,3);
});

test('native most-specific folders preserve read-only areas and writable nested exceptions',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t);t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const readonly=path.join(dir,'readonly'),writable=path.join(readonly,'inbox');fs.mkdirSync(writable,{recursive:true});
 schedule.executionPermissions.folders.push({path:readonly,access:'read'},{path:writable,access:'read-write'});
 const code='const fs=require("fs");let denied=false;try{fs.writeFileSync("readonly/no","no")}catch{denied=true}fs.writeFileSync("readonly/inbox/yes","yes");console.log(JSON.stringify({denied}))';
 const result=await runScopedCommand(schedule,[process.execPath,'-e',code]);assert.equal(result.exitCode,0,result.stderr);assert.equal(JSON.parse(result.stdout).denied,true);assert.equal(fs.readFileSync(path.join(writable,'yes'),'utf8'),'yes');
});

test('explicit command variations remain scoped and revocation stops an active child',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t);let app,step=0,results=[];
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});});
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({scopedTools,emit})=>{
  const argv=step++<2?[process.execPath,'-e','console.log(process.argv[1])',String(step)]:[process.execPath,'-e','require("fs").writeFileSync("started.json","true");setInterval(()=>{},1000)'];
  results.push(JSON.parse(await scopedTools.find(tool=>tool.name==='proteus_exec').handler({operationId:randomUUID(),argv})));emit('assistant','Synthetic scoped command finished.');
 }};
 app=await startServer({home:path.join(dir,'owner'),port:0,timers:false,withSeed:false,providers:{codex:adapter}});app.engine.schedules.save(schedule);
 const first=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>first.pending||first.status==='failed');assert.ok(first.pending);app.engine.reply(first.id,'allow-schedule-scoped',first.pending.id);await until(()=>first.status==='completed');
 const second=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>second.pending||['completed','failed'].includes(second.status));assert.equal(second.status,'completed');assert.equal(second.pending,null);assert.equal(results[1].stdout.trim(),'2');
 const third=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>fs.existsSync(path.join(dir,'started.json'))||third.pending||third.status==='failed');assert.equal(third.pending,null);assert.equal(third.status,'running');
 const saved=app.engine.schedules.get(schedule.id),grant=saved.accessOverlay.grants.find(grant=>grant.commandScope);
 const response=await fetch(app.origin+'/api/schedule-access/revoke',{method:'POST',headers:{Authorization:'Bearer '+app.token,'Content-Type':'application/json'},body:JSON.stringify({scheduleId:schedule.id,grantId:grant.id,expectedRevision:revision(saved)})});assert.equal(response.status,200);await until(()=>third.status==='completed');assert.equal(results[2].revoked,true);assert.notEqual(results[2].exitCode,0);
});

test('saved variation survives owner restart and reordered equivalent folder grants',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t),child=path.join(dir,'readonly'),home=path.join(dir,'owner');fs.mkdirSync(child);schedule.executionPermissions.folders.push({path:child,access:'read'});let app,count=0;
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});});
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({scopedTools})=>{count++;await scopedTools[0].handler({operationId:randomUUID(),argv:[process.execPath,'-e','console.log(process.argv[1])','2026-12-0'+count]});}};
 const launch=()=>startServer({home,port:0,timers:false,withSeed:false,providers:{codex:adapter}});
 app=await launch();app.engine.schedules.save(schedule);const first=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>first.pending||first.status==='failed');assert.ok(first.pending);app.engine.reply(first.id,'allow-schedule-scoped',first.pending.id);await until(()=>['completed','failed'].includes(first.status));assert.equal(first.status,'completed');
 const saved=app.engine.schedules.get(schedule.id),grant=saved.accessOverlay.grants.find(item=>item.commandScope);assert.ok(first.events.some(event=>event.data?.permission?.scheduleGrantId===grant.id));app.engine.schedules.save({...saved,executionPermissions:{...saved.executionPermissions,folders:[...saved.executionPermissions.folders].reverse()}},revision(saved));await app.close();app=await launch();
 const second=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>second.pending||['completed','failed'].includes(second.status));assert.equal(second.pending,null);assert.equal(second.status,'completed');assert.equal(count,2);
 const source=path.join(dir,'added.js');fs.writeFileSync(source,'console.log(1)');const third=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>third.pending||third.status==='failed');assert.ok(third.pending);const diagnostic=third.pending.details.grantDiagnostics[0];assert.equal(diagnostic.scopeChanged,false);assert.equal(diagnostic.sourceChanged,true);assert.deepEqual(diagnostic.changedSources,[{path:source,change:'added'}]);app.engine.reply(third.id,'deny',third.pending.id);await until(()=>third.status==='failed');
});
test('declarative cat grant permits changing data files but not options or other commands',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t);let app,count=0;fs.writeFileSync(path.join(dir,'one.txt'),'one');fs.writeFileSync(path.join(dir,'two.txt'),'two');
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});});
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({scopedTools})=>{count++;const argv=count===1?['/bin/cat','one.txt']:count===2?['/bin/cat','two.txt']:['/bin/cat','-n','two.txt'];await scopedTools[0].handler({operationId:randomUUID(),argv});}};
 app=await startServer({home:path.join(dir,'owner'),port:0,timers:false,withSeed:false,providers:{codex:adapter}});app.engine.schedules.save(schedule);
 const first=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>first.pending||first.status==='failed');assert.ok(first.pending.permissionChoices.some(choice=>choice.value==='allow-schedule-entrypoint'));app.engine.reply(first.id,'allow-schedule-entrypoint',first.pending.id);await until(()=>['completed','failed'].includes(first.status));assert.equal(first.status,'completed');
 fs.writeFileSync(path.join(dir,'unrelated.js'),'console.log(1)');const second=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>second.pending||['completed','failed'].includes(second.status));assert.equal(second.pending,null);assert.equal(second.status,'completed');
 const third=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');await until(()=>third.pending||third.status==='failed');assert.ok(third.pending);assert.ok(!third.pending.permissionChoices.some(choice=>choice.value==='allow-schedule-entrypoint'));app.engine.reply(third.id,'deny',third.pending.id);await until(()=>third.status==='failed');
});

test('saved typed arguments reuse consent across runs and require review for fixed arguments or source changes',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t),home=path.join(dir,'owner'),source=path.join(dir,'job.cjs');
 let app,command,declare=false;
 const output=[];
 fs.writeFileSync(source,'console.log(process.argv.slice(2).join(" "));\n');
 fs.writeFileSync(path.join(dir,'one.json'),'{}');
 fs.writeFileSync(path.join(dir,'two.json'),'{}');
 t.after(async()=>{await app?.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5});});
 const adapter={status:async()=>({available:true,models:[{id:'fixture'}]}),run:async({scopedTools})=>{
  const result=JSON.parse(await scopedTools[0].handler({operationId:randomUUID(),argv:[process.execPath,'job.cjs',...command],
   ...(declare?{variableArgs:[{index:2,type:'date'},{index:3,type:'data-file'}]}:{})}));
  assert.equal(result.exitCode,0,result.stderr);output.push(result.stdout.trim());
 }};
 const launch=()=>startServer({home,port:0,timers:false,withSeed:false,providers:{codex:adapter}});
 const start=async argv=>{
  command=argv;
  const run=app.engine.createRun(app.engine.schedules.get(schedule.id),'manual');
  await until(()=>run.pending||['completed','failed'].includes(run.status));
  return run;
 };
 app=await launch();app.engine.schedules.save(schedule);declare=true;
 const first=await start(['2026-12-02','one.json']);
 assert.equal(first.pending.details.commandEntrypoint.contract,'fixed-argv-data-v1');
 app.engine.reply(first.id,'allow-schedule-entrypoint',first.pending.id);
 await until(()=>['completed','failed'].includes(first.status));assert.equal(first.status,'completed');
 const stored=app.engine.schedules.get(schedule.id).accessOverlay;
 assert.doesNotMatch(JSON.stringify(stored),/2026-12-02|one\.json/);
 await app.close();app=await launch();declare=false;
 const later=await start(['2026-12-03','two.json']);assert.equal(later.status,'completed');assert.equal(later.pending,null);
 const reused=later.events.find(row=>row.data?.permission?.automatic)?.data.permission;
 assert.equal(reused.scheduleGrantId,stored.grants.find(grant=>grant.commandEntrypoint).id);
 assert.doesNotMatch(JSON.stringify(reused),/2026-12-03|two\.json/);
 assert.deepEqual(output,['2026-12-02 one.json','2026-12-03 two.json']);
 const different=await start(['2026-12-03','two.json','--different']);
 assert.equal(different.pending.details.grantDiagnostics[0].argumentContractChanged,true);
 app.engine.reply(different.id,'deny',different.pending.id);await until(()=>different.status==='failed');
 fs.appendFileSync(source,'// synthetic revision\n');
 const changed=await start(['2026-12-04','two.json']);
 assert.equal(changed.pending.details.grantDiagnostics[0].sourceChanged,true);
 assert.deepEqual(changed.pending.details.grantDiagnostics[0].changedSources,[{path:source,change:'changed'}]);
 app.engine.reply(changed.id,'deny',changed.pending.id);await until(()=>changed.status==='failed');
 assert.equal(output.length,2);
});

test('relative virtualenv invocation keeps its environment while pinning the actual interpreter',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t);t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const {execFileSync}=await import('node:child_process');execFileSync('/usr/bin/python3',['-m','venv','--without-pip',path.join(dir,'.venv')]);
 const argv=['./.venv/bin/python3','-c','import sys;print(sys.prefix)'];const identity=commandIdentity(schedule,argv);assert.ok(path.isAbsolute(identity.executable));
 const result=await runScopedCommand(schedule,argv);assert.equal(result.exitCode,0,result.stderr);assert.equal(result.stdout.trim(),path.join(dir,'.venv'));
});

test('data-volume aliases and unapproved executable identity reads cannot escape Mac scope',{skip:!supported},async t=>{
 const {dir,schedule}=fixture(t),outside=path.join(path.dirname(dir),randomUUID());fs.writeFileSync(outside,'synthetic outside scope');fs.chmodSync(outside,0o700);t.after(()=>{fs.rmSync(dir,{recursive:true,force:true});fs.rmSync(outside,{force:true});});
 assert.throws(()=>commandIdentity(schedule,[outside]),/outside/);
 const alias='/System/Volumes/Data'+outside,code='try{require("fs").readFileSync(process.argv[1]);console.log("escaped")}catch{console.log("denied")}';
 const result=await runScopedCommand(schedule,[process.execPath,'-e',code,alias]);assert.equal(result.exitCode,0,result.stderr);assert.equal(result.stdout.trim(),'denied');
});
