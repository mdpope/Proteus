import fs from 'node:fs';
import path from 'node:path';
import {stripVTControlCharacters} from 'node:util';
import {atomicJSON,readJSON} from '../../shared/files.js';

const pageSize=128*1024;
const historyPageSize=64*1024;
const validId=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const transcriptText=data=>stripVTControlCharacters(data).replace(/\r\n/g,'\n').replace(/\r/g,'\n').replace(/[\x00-\x08\x0b-\x1f\x7f]/g,'');

function outputPage(buffer,count,offset,size){
 let end=Math.min(pageSize,count);
 if(end<count){while(end>0&&(buffer[end]&0xc0)===0x80)end--;}
 return {data:transcriptText(buffer.subarray(0,end).toString('utf8')),next:offset+end,more:offset+end<size};
}

function validateOffset(offset,size){
 if(!Number.isSafeInteger(offset)||offset<0||offset>size)throw Error('Invalid transcript position.');
}

function previousPage(buffer,count,from,end,size){
 // Each returned start is the next page's end, which keeps UTF-8 intact.
 let first=Math.max(0,count-historyPageSize);
 while(first<count&&(buffer[first]&0xc0)===0x80)first++;
 return {data:transcriptText(buffer.toString('utf8',first,count)),start:from+first,end,size};
}

// Keep the bytes separate from the index so appending output never rewrites the transcript.
export class TerminalTranscripts {
 constructor(home){
  this.root=path.join(home,'terminal-transcripts');
  this.index=path.join(this.root,'index.json');
  this.entries=readJSON(this.index,[]);
 }
 file(id){
  if(!validId.test(id||''))throw Error('Invalid terminal session.');
  return path.join(this.root,id+'.log');
 }
 remember(record,data){
  if(record.transcriptFailed)return;
  try{
   const file=this.file(record.id);
   if(record.transcriptFd===undefined){
    fs.mkdirSync(this.root,{recursive:true,mode:0o700});
    record.transcriptFd=fs.openSync(file,record.transcriptStarted?'a':'ax',0o600);
    record.transcriptStarted=true;
   }
   fs.appendFileSync(record.transcriptFd,data);
  }catch{record.transcriptFailed=true;this.release(record);}
 }
 release(record){
  if(record.transcriptFd===undefined)return;
  try{fs.closeSync(record.transcriptFd);}catch{record.transcriptFailed=true;}
  delete record.transcriptFd;
 }
 pageBefore(id,before){
  const fd=fs.openSync(this.file(id),'r');
  try{
   const size=fs.fstatSync(fd).size,end=before??size;
   validateOffset(end,size);
   const buffer=Buffer.alloc(Math.min(historyPageSize+4,end));
   const from=end-buffer.length,count=fs.readSync(fd,buffer,0,buffer.length,from);
   return previousPage(buffer,count,from,end,size);
  }finally{fs.closeSync(fd);}
 }
 legacyPageBefore(data,before){
  const buffer=Buffer.from(data||''),end=before??buffer.length;
  validateOffset(end,buffer.length);
  return previousPage(buffer,end,0,end,buffer.length);
 }
 save(snapshot,record,{projectId,title}){
  const {id,createdAt,name}=snapshot.session, existing=this.entries.find(item=>item.id===id);
  if(existing){if(existing.projectId!==projectId)throw Error('This session already has a transcript in another project.');return existing;}
  const file=this.file(id);
  const recovered=fs.existsSync(file);
  if(!recovered){
   fs.mkdirSync(this.root,{recursive:true,mode:0o700});
   fs.writeFileSync(file,snapshot.data,{flag:'wx',mode:0o600});
   if(record)record.transcriptStarted=true;
  }
  const item={id,projectId,title:String(title||name).trim().slice(0,200)||name,createdAt,savedAt:new Date().toISOString(),partial:!!(record?.transcriptFailed||(!recovered&&snapshot.truncated)||snapshot.session.transcriptIncomplete)};
  const next=[...this.entries,item];atomicJSON(this.index,next);this.entries=next;
  return item;
 }
 list(projectId,resolveProject){return this.entries.filter(item=>resolveProject(item.projectId)===projectId).toReversed();}
 read(projectId,id,offset,resolveProject){
  if(!this.list(projectId,resolveProject).some(item=>item.id===id))throw Error('Transcript is unavailable in this project.');
  return this.readOutput(id,offset);
 }
 outputSize(id){try{return fs.statSync(this.file(id)).size;}catch(error){if(error.code==='ENOENT')return null;throw error;}}
 readOutput(id,offset,limit=Infinity){
  const fd=fs.openSync(this.file(id),'r');
  try{
   const size=Math.min(fs.fstatSync(fd).size,limit);
   validateOffset(offset,size);
   const buffer=Buffer.alloc(Math.min(pageSize+4,size-offset));
   const count=fs.readSync(fd,buffer,0,buffer.length,offset);
   return outputPage(buffer,count,offset,size);
  }finally{fs.closeSync(fd);}
 }
 readLegacy(data,offset,limit){
  const buffer=Buffer.from(data),size=Math.min(buffer.length,limit);
  validateOffset(offset,size);
  const remaining=buffer.subarray(offset,size);
  return outputPage(remaining,remaining.length,offset,size);
 }
 prune(retain){
  const kept=new Set(this.entries.map(item=>item.id).concat([...retain]));
  if(!fs.existsSync(this.root))return;
  for(const file of fs.readdirSync(this.root)){
   const id=file.slice(0,-4);
   if(file.endsWith('.log')&&validId.test(id)&&!kept.has(id))fs.rmSync(this.file(id),{force:true});
  }
 }
}
