import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {assignExecutableUUIDs,readExecutableUUIDs,executableRole} from '../scripts/mac-executable-uuid.mjs';

const stock=path.resolve('node_modules/electron/dist/Electron.app/Contents');

test('executable roles ignore the Electron-to-Proteus rename',()=>{
 assert.equal(executableRole('MacOS/Electron'),'main');
 assert.equal(executableRole('MacOS/Proteus'),'main');
 assert.equal(executableRole('MacOS\\Electron'),'main');
 assert.equal(executableRole('Frameworks/Electron Helper (Renderer).app/Contents/MacOS/Electron Helper (Renderer)'),'helper (Renderer)');
 assert.equal(executableRole('Frameworks/Proteus Helper (Renderer).app/Contents/MacOS/Proteus Helper (Renderer)'),'helper (Renderer)');
 assert.equal(executableRole('Frameworks/Proteus Helper.app/Contents/MacOS/Proteus Helper'),'helper');
 assert.equal(executableRole('Frameworks\\Proteus Helper (Renderer).app\\Contents\\MacOS\\Proteus Helper (Renderer)'),'helper (Renderer)');
});

test('Proteus executables get unique, stable Mach-O UUIDs distinct from stock Electron',{skip:process.platform!=='darwin'||!fs.existsSync(stock)},()=>{
 const make=()=>{
  const contents=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-uuid-')),'Contents');
  fs.mkdirSync(path.join(contents,'MacOS'),{recursive:true});
  fs.copyFileSync(path.join(stock,'MacOS/Electron'),path.join(contents,'MacOS/Electron'));
  for(const helper of ['Electron Helper','Electron Helper (Renderer)']){
   const dir=path.join(contents,'Frameworks',helper+'.app','Contents','MacOS');fs.mkdirSync(dir,{recursive:true});
   fs.copyFileSync(path.join(stock,'Frameworks',helper+'.app','Contents','MacOS',helper),path.join(dir,helper));
  }
  return contents;
 };
 const signed=[];
 const first=make(),second=make();
 try{
  const changed=assignExecutableUUIDs(first,{identity:'org.proteusapp.proteus.desktop',sign:file=>signed.push(file)});
  assignExecutableUUIDs(second,{identity:'org.proteusapp.proteus.desktop',sign:()=>{}});
  assert.equal(changed.length,3);assert.equal(signed.length,3,'Each rewritten executable is re-signed');
  const main=readExecutableUUIDs(path.join(first,'MacOS/Electron'));
  assert.notDeepEqual(main,readExecutableUUIDs(path.join(stock,'MacOS/Electron')),'Differs from stock Electron');
  assert.deepEqual(main,readExecutableUUIDs(path.join(second,'MacOS/Electron')),'Deterministic for the same identity');
  const renderer=readExecutableUUIDs(path.join(first,'Frameworks/Electron Helper (Renderer).app/Contents/MacOS/Electron Helper (Renderer)'));
  assert.notDeepEqual(main,renderer,'Each role has its own UUID');
  const reported=execFileSync('dwarfdump',['--uuid',path.join(first,'MacOS/Electron')],{encoding:'utf8'});
  assert.ok(reported.replaceAll('-','').toLowerCase().includes(main[0]),'macOS tools read the rewritten UUID');
  const preview=make();assignExecutableUUIDs(preview,{identity:'org.proteusapp.proteus.desktop.preview',sign:()=>{}});
  assert.notDeepEqual(readExecutableUUIDs(path.join(preview,'MacOS/Electron')),main,'Preview builds are a different program');
  fs.rmSync(path.dirname(preview),{recursive:true,force:true});
 }finally{for(const contents of [first,second])fs.rmSync(path.dirname(contents),{recursive:true,force:true});}
});
