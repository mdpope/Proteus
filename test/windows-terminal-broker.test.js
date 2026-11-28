import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {EventEmitter} from 'node:events';

test('a stalled owner pipe backpressures terminal output and resumes in order before reporting exit',()=>{
 const code=fs.readFileSync(new URL('../src/services/tools/windows-terminal/broker.cjs',import.meta.url),'utf8');
 const stdin=new EventEmitter(),stdout=new EventEmitter(),process=new EventEmitter();
 Object.assign(process,{stdin,stdout});
 const pending=[],frames=[];
 let pendingBytes=0,peak=0,paused=false,pauseCount=0,resumes=0,data,exit;
 stdout.write=(line,done)=>{
  pendingBytes+=Buffer.byteLength(line);peak=Math.max(peak,pendingBytes);
  pending.push(()=>{frames.push(JSON.parse(line));pendingBytes-=Buffer.byteLength(line);done();});
 };
 const terminal={
  onData(handler){data=handler;},onExit(handler){exit=handler;},
  pause(){paused=true;pauseCount++;},resume(){paused=false;resumes++;},
 };
 vm.runInNewContext(code,{Buffer,TextDecoder,process,require:()=>({spawn:()=>terminal})});
 stdin.emit('data',Buffer.from(JSON.stringify({t:'start',shell:'synthetic',args:[],options:{cwd:'synthetic',env:{}}})+'\n'));
 const noisy='Loaded template 🧱\n'.repeat(180000);
 data(noisy);
 assert.ok(paused,'the PTY stops reading before the owner pipe fills');
 while(pending.length)pending.shift()();
 assert.equal(paused,false);
 assert.ok(pauseCount>0&&resumes>0);
 exit({exitCode:0,signal:0});
 while(pending.length)pending.shift()();
 assert.equal(frames[0].t,'ready');
 assert.equal(frames.at(-1).t,'exit');
 assert.equal(frames.some(row=>row.t==='error'),false);
 assert.equal(Buffer.concat(frames.filter(row=>row.t==='data').map(row=>Buffer.from(row.b,'base64'))).toString('utf8'),noisy);
 assert.ok(peak<280*1024);
});
