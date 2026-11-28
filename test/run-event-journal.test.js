import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {RunEventJournal} from '../src/services/chats/run-event-journal.js';
import {RunWriter} from '../src/services/chats/run-writer.js';
import {remoteRun} from '../src/services/remote/remote.js';

test('incremental saves recover old chat output and durable mutations even after an unclean stop',async t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-event-journal-'));
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const file=path.join(home,'run.json'),db=path.join(home,'.event-journal.sqlite');
 const full=process.env.PROTEUS_TERMINAL_FULL_PRESSURE==='1',count=full?4701:141,payloadBytes=full?41650:32768;
 const source=String.raw`
  import fs from 'node:fs';
  import {performance} from 'node:perf_hooks';
  import {RunEventJournal} from ${JSON.stringify(new URL('../src/services/chats/run-event-journal.js',import.meta.url).href)};
  import {RunWriter} from ${JSON.stringify(new URL('../src/services/chats/run-writer.js',import.meta.url).href)};
  const [file,db,count,bytes]=process.argv.slice(1),fd=fs.openSync(file,'wx',0o600);
  const metadata={id:'run',title:'Synthetic Minecraft workload',status:'running',createdAt:'2026-11-24T18:35:37.000Z',
    schedule:{id:'run',name:'Synthetic build',provider:'copilot',workspace:{cwd:process.cwd()}}};
  fs.writeSync(fd,JSON.stringify(metadata).slice(0,-1)+',"events":[');
  const body='[Server thread/INFO]: Loaded synthetic template\r\n'.repeat(1000).slice(0,Number(bytes));
  for(let position=0;position<Number(count);position++){
   const event={role:'tool',text:'Snapshot '+position,data:{tool:{name:'proteus_terminal',output:body,status:'completed'}}};
   if(position===0)event.data.question={id:'q',status:'pending'};
   fs.writeSync(fd,(position?',':'')+JSON.stringify(event));
  }
  fs.writeSync(fd,']}');fs.fsyncSync(fd);fs.closeSync(fd);
  const journal=new RunEventJournal(db),writer=new RunWriter({fileFor:()=>file,journal});
  const run=journal.load(file),started=performance.now();
  run.events[0].data.question.status='answered';
  run.events[0].data.question.answer='Synthetic answer';
  const event={role:'tool',text:'New snapshot',data:{tool:{name:'proteus_terminal',status:'running'}}};
  run.events.push(event);writer.writeNow(run);
  event.data.tool.status='completed';event.data.tool.output='Synthetic output';
  run.status='awaiting_input';run.pending={id:'next'};writer.writeNow(run);
  let maxSaveMs=0;
  for(let save=0;save<(Number(count)>1000?128:12);save++){
   event.data.tool.progress='Saved progress '+save;
   const at=performance.now();writer.writeNow(run);
   maxSaveMs=Math.max(maxSaveMs,performance.now()-at);
  }
  fs.writeFileSync(file+'.uncommitted.tmp','{"events":[{"text":"Interrupted replacement');
  console.log(JSON.stringify({baselineBytes:fs.statSync(file).size,incrementalSaveMs:Math.round(performance.now()-started),maxSaveMs:Math.round(maxSaveMs),memory:process.memoryUsage()}));
  const transaction=journal.open();transaction.exec('BEGIN IMMEDIATE');
  transaction.prepare('UPDATE runs SET metadata=? WHERE id=?').run('{"status":"incorrect"}','run');
  if(process.platform!=='win32')process.kill(process.pid,'SIGKILL');
  process.exit(71);
 `;
 const child=spawnSync(process.execPath,['--input-type=module','-e',source,file,db,String(count),String(payloadBytes)],{encoding:'utf8',timeout:120000});
 assert.equal(child.error,undefined);assert.equal(process.platform==='win32'?child.status:child.signal,process.platform==='win32'?71:'SIGKILL',child.stderr);
 const logged=JSON.parse(child.stdout),original=fs.statSync(file).size;
 assert.equal(logged.baselineBytes,original);
 const start=performance.now(),journal=new RunEventJournal(db);
 try{
  const run=journal.load(file);
  assert.equal(typeof Object.getOwnPropertyDescriptor(run.events[count-1].data.tool,'output').get,'function');
  assert.ok(journal.size(run.id,file)<original/4,'legacy output stays on disk until read');
  assert.equal(run.status,'awaiting_input');
  assert.deepEqual(run.pending,{id:'next'});
  assert.equal(run.events.length,count+1);
  assert.equal(run.events[0].data.question.answer,'Synthetic answer');
  assert.equal(run.events.at(-1).data.tool.output,'Synthetic output');
  assert.equal(run.events.at(-1).data.tool.progress,full?'Saved progress 127':'Saved progress 11');
  assert.equal(run.events[count-1].data.tool.output.includes('Loaded synthetic template'),true);
  const displayed=remoteRun(run),earlier=remoteRun(run,0,undefined,displayed.eventStart);
  assert.ok(displayed.events.length<100);
  assert.ok(Buffer.byteLength(JSON.stringify(displayed))<192*1024);
  assert.equal(earlier.eventStart+earlier.events.length,displayed.eventStart);
  assert.equal(displayed.eventCount,count+1);
  assert.ok(fs.statSync(db).size<1024*1024,'only changed event payloads enter the journal');
  assert.equal(fs.statSync(file).size,original);
  assert.equal(fs.existsSync(file+'.uncommitted.tmp'),true);
  const superseded=journal.checkpoint(file,run);
  run.pending={id:'newer-save'};
  journal.save(file,run);
  await superseded;
  assert.equal(fs.statSync(file).size,original,'a newer journal commit supersedes the streaming checkpoint');
  assert.equal(journal.load(file).pending.id,'newer-save');
  await journal.checkpoint(file,run);
  assert.equal(run.events[count-1].data.tool.output.includes('Loaded synthetic template'),true,'a retained view can still read the result after checkpoint replacement');
  assert.equal(journal.load(file).events.length,count+1);
  assert.equal(journal.load(file).events[0].data.question.status,'answered');
 }finally{journal.close();}
 t.diagnostic(JSON.stringify({...logged,recoveryAndCheckpointMs:Math.round(performance.now()-start),after:process.memoryUsage()}));
});
