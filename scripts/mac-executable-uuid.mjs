// macOS local network privacy (Apple TN3179) identifies a program by its main executable's
// Mach-O UUID. Every app built from the same Electron release ships the same UUIDs, so the
// system can attribute Proteus traffic to another Electron app (or a stock Electron.app)
// that lacks the user's Local Network approval, and block LAN access until a fresh launch.
// Give each Proteus executable its own UUID derived from the bundle identity: unique to
// Proteus, stable across Proteus updates, and set before any code signature is applied.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const LC_UUID=0x1b;
const MH_MAGIC_64=0xfeedfacf;
const FAT_MAGIC=0xcafebabe;
const FAT_MAGIC_64=0xcafebabf;

/** @returns {{offset:number,cputype:number}[]} */
function slices(data){
 if(data.length<8)return [];
 const fat=data.readUInt32BE(0);
 if(fat===FAT_MAGIC||fat===FAT_MAGIC_64){
  const wide=fat===FAT_MAGIC_64,count=data.readUInt32BE(4),size=wide?32:20,rows=[];
  for(let index=0;index<count;index++){const at=8+index*size;rows.push({cputype:data.readInt32BE(at),offset:wide?Number(data.readBigUInt64BE(at+8)):data.readUInt32BE(at+8)});}
  return rows;
 }
 return data.readUInt32LE(0)===MH_MAGIC_64?[{offset:0,cputype:data.readInt32LE(4)}]:[];
}

/** @returns {number|null} byte offset of the 16 UUID bytes in this 64-bit slice */
function uuidOffset(data,offset){
 if(data.readUInt32LE(offset)!==MH_MAGIC_64)throw Error('Only 64-bit Mach-O executables are supported.');
 const commands=data.readUInt32LE(offset+16);let at=offset+32;
 for(let index=0;index<commands;index++){
  const command=data.readUInt32LE(at),size=data.readUInt32LE(at+4);
  if(command===LC_UUID){if(size!==24)throw Error('Unexpected LC_UUID size.');return at+8;}
  if(size<8)throw Error('Malformed Mach-O load command.');
  at+=size;
 }
 return null;
}

export function executableUUID(identity,relative,cputype){
 const bytes=createHash('sha256').update('proteus-macho-uuid\0'+identity+'\0'+relative+'\0'+cputype).digest().subarray(0,16);
 bytes[6]=(bytes[6]&0x0f)|0x50;bytes[8]=(bytes[8]&0x3f)|0x80;
 return bytes;
}

export function readExecutableUUIDs(file){
 const data=fs.readFileSync(file);
 return slices(data).map(({offset})=>{const at=uuidOffset(data,offset);return at===null?null:data.subarray(at,at+16).toString('hex');});
}

/** Main executable and the Electron helper apps: the programs that run as processes. */
export function bundleExecutables(contents){
 const main=fs.readdirSync(path.join(contents,'MacOS')).map(name=>path.join('MacOS',name));
 const frameworks=path.join(contents,'Frameworks');
 const helpers=fs.readdirSync(frameworks).filter(name=>name.endsWith('.app')).flatMap(app=>
  fs.readdirSync(path.join(frameworks,app,'Contents','MacOS')).map(name=>path.join('Frameworks',app,'Contents','MacOS',name)));
 return [...main,...helpers].filter(relative=>slices(fs.readFileSync(path.join(contents,relative))).length);
}

/**
 * Rewrites LC_UUID in place for each executable in an unsigned or about-to-be-signed bundle.
 * The original signature becomes invalid, so each patched file gets an ad hoc signature;
 * the release signer replaces it. UUIDs depend on the executable's role (main or helper
 * kind), so renaming Electron to the app name during packaging does not change them.
 */
export function executableRole(relative){
 const parts=relative.split(/[/\\]/);
 if(parts[0]==='MacOS')return 'main';
 const name=parts.at(-1),helper=/ Helper( \(.+\))?$/.exec(name);
 return helper?'helper'+(helper[1]||''):'other:'+name;
}

export function assignExecutableUUIDs(contents,{identity,sign=file=>execFileSync('codesign',['--force','--sign','-',file],{stdio:'pipe'})}){
 if(!identity)throw Error('A bundle identity is required for executable UUIDs.');
 const changed=[];
 for(const relative of bundleExecutables(contents)){
  const file=path.join(contents,relative),data=fs.readFileSync(file);
  const role=executableRole(relative);
  let patched=false;
  for(const {offset,cputype} of slices(data)){
   const at=uuidOffset(data,offset);if(at===null)continue;
   executableUUID(identity,role,cputype).copy(data,at);patched=true;
  }
  if(!patched)continue;
  fs.writeFileSync(file,data);sign(file);changed.push(relative);
 }
 return changed;
}
