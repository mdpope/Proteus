import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readJSON} from '../../shared/files.js';
import {atomicRename} from '../../shared/atomic-rename.cjs';
import {archivedResult,loadLegacyEventPages} from './legacy-event-pages.js';

export const largeRunBytes=4*1024*1024;
const checkpointKey='__proteusEventCheckpoint';
const mutableData=['tool','activity','question','delivery','permission'];
const equalFields=(left,right)=>{
 if(!left||!right)return left===right;
 for(const key of Object.keys(left)){
  if(key==='output'){
   const a=Object.getOwnPropertyDescriptor(left,key),b=Object.getOwnPropertyDescriptor(right,key);
   if(a.get||b?.get){if(a.get!==b?.get)return false;continue;}
  }
  if(left[key]!==right[key])return false;
 }
 for(const key of Object.keys(right))if(!Object.hasOwn(left,key))return false;
 return true;
};
// Adapters update these nested rows after emitting their enclosing events.
// Keep references to string values, so checking old output never serializes it.
function remember(event){
 return {event:{...event},data:event.data&&{...event.data},
  nested:mutableData.map(key=>{
   const value=event.data?.[key];
   return value&&(key==='tool'&&archivedResult(event)?Object.defineProperties({},Object.getOwnPropertyDescriptors(value)):{...value});
  })};
}
function unchanged(event,prior){
 return prior&&equalFields(event,prior.event)&&equalFields(event.data,prior.data)&&
  mutableData.every((key,index)=>equalFields(event.data?.[key],prior.nested[index]));
}
/** A committed JSON file is the base. A SQLite transaction saves current run
 * fields plus changed events together. Immutable legacy text stays in its
 * original file and remains available for paging and export. */
export class RunEventJournal {
 constructor(file){this.file=file;this.large=new Set();this.events=new WeakMap();this.bindings=new Map();this.archivedBytes=new Map();}
 open(){
  if(this.db)return this.db;
  fs.closeSync(fs.openSync(this.file,'a',0o600));
  const db=new DatabaseSync(this.file);
  try{
   db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA journal_size_limit=4194304; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, base TEXT NOT NULL, metadata TEXT NOT NULL,
     event_count INTEGER NOT NULL, total_bytes INTEGER NOT NULL, checkpoint TEXT) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS events (id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
     position INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(id,position)) WITHOUT ROWID;`);
   this.readRow=db.prepare('SELECT * FROM runs WHERE id=?');
   this.readBinding=db.prepare('SELECT base,event_count,total_bytes FROM runs WHERE id=?');
   this.readCheckpoint=db.prepare('SELECT checkpoint FROM runs WHERE id=?');
   this.readEvents=db.prepare('SELECT position,payload FROM events WHERE id=? ORDER BY position');
   this.remove=db.prepare('DELETE FROM runs WHERE id=?');
   this.removeTail=db.prepare('DELETE FROM events WHERE id=? AND position>=?');
   this.saveRow=db.prepare(`INSERT INTO runs(id,base,metadata,event_count,total_bytes) VALUES (?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET metadata=excluded.metadata,event_count=excluded.event_count,total_bytes=excluded.total_bytes,checkpoint=NULL`);
   this.saveEvent=db.prepare(`INSERT INTO events(id,position,payload) VALUES (?,?,?)
    ON CONFLICT(id,position) DO UPDATE SET payload=excluded.payload`);
   return this.db=db;
  }catch(error){db.close();throw error;}
 }
 capture(events){return events.map(remember);}
 track(id,events,entries){this.large.add(id);this.events.set(events,entries??this.capture(events));}
 identity(file){
  const stat=fs.statSync(file,{bigint:true}),version=[stat.size,stat.mtimeNs,stat.ctimeNs,stat.ino].join(':');
  const cached=this.bindings.get(file);
  if(cached?.version===version)return cached.digest;
  const hash=createHash('sha256'),buffer=Buffer.allocUnsafe(256*1024);
  const fd=fs.openSync(file,'r');
  try{
   let bytes;
   while((bytes=fs.readSync(fd,buffer,0,buffer.length,null))>0)hash.update(buffer.subarray(0,bytes));
  }finally{fs.closeSync(fd);}
  const digest=hash.digest('hex');this.bindings.set(file,{version,digest});return digest;
 }
 load(file){
  const size=fs.statSync(file).size,archived=size>=largeRunBytes?loadLegacyEventPages(file,size):undefined;
  const base=archived?.run??readJSON(file),marker=base[checkpointKey];
  if(archived)this.archivedBytes.set(file,Math.max(0,archived.savedBytes-base.events.length*256));
  delete base[checkpointKey];
  const row=(this.db||fs.existsSync(this.file))?(this.open(),this.readRow.get(base.id)):undefined;
  if(!row||marker&&marker===row.checkpoint){
   if(row)this.remove.run(base.id);
   if(size>=largeRunBytes)this.track(base.id,base.events);
   return base;
  }
  if(this.identity(file)!==row.base)throw Error('The chat checkpoint and its event journal do not match. Both copies were retained.');
  const events=base.events;
  events.length=row.event_count;
  for(const {position,payload} of this.readEvents.iterate(base.id))events[position]=JSON.parse(payload);
  if(events.includes(undefined))throw Error('The chat event journal is incomplete. Both copies were retained.');
  this.track(base.id,events);
  return {...JSON.parse(row.metadata),events};
 }
 save(file,run){
  const {events,...metadata}=run,id=run.id,saved=this.events.get(events)||[];
  const db=this.open(),old=this.readBinding.get(id),base=this.identity(file);
  if(old&&old.base!==base)throw Error('The chat checkpoint changed. The event journal was retained.');
  const changed=[];
  for(let index=0;index<events.length;index++)if(!unchanged(events[index],saved[index])){
   changed.push({index,text:JSON.stringify(events[index]),state:remember(events[index])});
  }
  const meta=JSON.stringify(metadata);
  // This budget intentionally overestimates replaced rows for cache eviction.
  const bytes=(old?.total_bytes??fs.statSync(file).size)+changed.reduce((sum,row)=>sum+Buffer.byteLength(row.text),0);
  db.exec('BEGIN IMMEDIATE');
  try{
   this.saveRow.run(id,base,meta,events.length,bytes);
   if(old&&old.event_count>events.length)this.removeTail.run(id,events.length);
   for(const row of changed)this.saveEvent.run(id,row.index,row.text);
   db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  saved.length=events.length;
  for(const row of changed)saved[row.index]=row.state;
  this.events.set(events,saved);
  return bytes-(this.archivedBytes.get(file)||0);
 }
 size(id,file){
  const bytes=(this.large.has(id)&&this.db&&this.readBinding.get(id)?.total_bytes)||fs.statSync(file).size;
  return bytes-(this.archivedBytes.get(file)||0);
 }
 discard(id){
  if(this.db||fs.existsSync(this.file)){this.open();this.remove.run(id);}
  this.large.delete(id);
  const file=path.join(path.dirname(this.file),id+'.json');
  this.bindings.delete(file);this.archivedBytes.delete(file);
 }
 /** Stream a compatible JSON snapshot on clean shutdown. The marker makes
  * interruption before or after the atomic rename safe on the next launch. */
 async checkpoint(file,run){
  if(!this.db||!this.readBinding.get(run.id))return;
  const id=run.id,key=randomUUID(),temporary=file+'.'+key+'.tmp';
  this.db.prepare('UPDATE runs SET checkpoint=? WHERE id=?').run(key,id);
  const {events,...metadata}=run;
  let handle,created=false;
  try{
   handle=await fsp.open(temporary,'wx',0o600);created=true;
   if(this.readCheckpoint.get(id)?.checkpoint!==key)return;
   const header=JSON.stringify({...metadata,[checkpointKey]:key});
   const prefix=header.slice(0,-1)+',"events":[';
   await handle.writeFile(prefix);
   let bulk='',position=Buffer.byteLength(prefix);
   const references=[];
   for(let index=0;index<events.length;index++){
    const event=events[index],text=JSON.stringify(event),length=Buffer.byteLength(text);
    if(index)position++;
    const reference=archivedResult(event);
    if(reference)references.push({reference,start:position,length});
    bulk+=(index?',':'')+text;position+=length;
    if(bulk.length>=128*1024){await handle.writeFile(bulk);bulk='';}
   }
   await handle.writeFile(bulk+']}');await handle.sync();await handle.close();handle=undefined;
   // Another durable save or deletion can win while this file is being built.
   // The check and rename must happen without yielding to a concurrent writer.
   if(this.readCheckpoint.get(id)?.checkpoint!==key)return;
   atomicRename(temporary,file);created=false;
   for(const {reference,start,length} of references)Object.assign(reference,{start,length});
   this.remove.run(id);
  }finally{
   if(handle)await handle.close().catch(()=>{});
   if(created)await fsp.unlink(temporary).catch(()=>{});
  }
 }
 close(){this.db?.close();this.db=undefined;}
}
