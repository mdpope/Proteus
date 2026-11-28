import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {readFilePreview} from '../workspaces/workspace-preview.js';
import {workspaceFileKind} from '../workspaces/workspace-explorer.js';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const prohibited=new Set(['.git','.agents','.codex','.aws','.env','.ssh','.gnupg','.obsidian']);
const safePath=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&value.split('/').every(part=>part&&part!=='.'&&part!=='..'&&!prohibited.has(part.toLowerCase())&&!/^\.env\./i.test(part)&&!/[\\\x00-\x1f\x7f]/.test(part));
const identity=stat=>[stat.dev,stat.ino,stat.birthtimeMs].join(':');
const selectedIdentity=stat=>[stat.dev,stat.ino,stat.size,stat.mtimeMs].join(':');

function resolve(explorer, binding, relative){
 if(!safePath(relative))throw Error('Choose a regular workspace file or folder without linked or protected paths.');
 const {resolved,canonicalRoot}=explorer.files(binding.workspaceId).resolve(binding.rootId,relative);
 if(resolved!==path.join(canonicalRoot,...relative.split('/')))throw Error('Linked files and folders cannot be shared as a chat reference.');
 const stat=fs.lstatSync(resolved);
 if(!stat.isDirectory()&&!stat.isFile())throw Error('Choose a regular file or folder.');
 return {resolved,stat};
}

export function prepareFileReferences(explorer,value,{deviceId,authorize=()=>{}}={}){
 if(value===undefined)return [];
 if(!Array.isArray(value)||!value.length||value.length>20)throw Error('Choose up to 20 workspace file references.');
 const targets=new Set();
 return value.map(item=>{
  if(!item||typeof item.workspaceId!=='string'||typeof item.rootId!=='string'||typeof item.identity!=='string')throw Error('Select a file or folder in Workspace Files.');
  authorize(item.workspaceId);
  const target=resolve(explorer,item,item.path);
  if(item.identity!==selectedIdentity(target.stat))throw Error(`${path.posix.basename(item.path)} changed. Copy it again from Workspace Files.`);
  if(targets.has(target.resolved))throw Error('Remove duplicate workspace file references.');
  targets.add(target.resolved);
  return {id:randomUUID(),name:path.posix.basename(item.path),kind:workspaceFileKind(target.resolved,target.stat.isDirectory()),workspaceId:item.workspaceId,rootId:item.rootId,path:item.path,identity:identity(target.stat),...(deviceId?{deviceId}:{})};
 });
}

export const publicFileReference=({id,name,kind})=>({id,name,kind});
export function projectedFileReferenceEvent(event){
 if(!event.data?.fileReferences?.length)return event;
 return {...event,data:{...event.data,fileReferences:event.data.fileReferences.map(publicFileReference)}};
}

export function referencePrompt(prompt,references){
 if(!references?.length)return prompt;
 return `${prompt || 'Review the attached workspace references.'}\n\nThe user attached read-only Workspace Files references. Use the Proteus tool proteus_file_references to list or read them. Reference IDs: ${references.map(ref=>ref.id).join(', ')}.`;
}

function references(run){
 return run.events.filter(event=>event.role==='user'&&(!event.data?.delivery||event.data.delivery.state==='delivered')).flatMap(event=>event.data?.fileReferences||[]);
}
function getReference(run,id,{includeQueued=false}={}){
 if(!uuid.test(id||''))throw Error('Choose an attached workspace reference.');
 const items=includeQueued?run.events.filter(event=>event.role==='user'&&event.data?.delivery?.state!=='removed').flatMap(event=>event.data?.fileReferences||[]):references(run);
 const reference=items.find(item=>item.id===id);
 if(!reference)throw Error('This chat has no such workspace reference.');
 return reference;
}
function readTarget(explorer,reference,relative){
 const base=resolve(explorer,reference,reference.path);
 if(identity(base.stat)!==reference.identity)throw Error(`${reference.name} changed location or was replaced. Ask the user to attach it again.`);
 if(relative===undefined||relative==='')return base;
 if(reference.kind!=='folder'||!safePath(relative))throw Error('Choose a path relative to the attached folder.');
 return resolve(explorer,reference,`${reference.path}/${relative}`);
}

export function previewChatReference(explorer,run,id,{authorize=()=>{}}={}){
 const ref=getReference(run,id,{includeQueued:true});
 authorize(ref.workspaceId);
 const target=readTarget(explorer,ref);
 if(target.stat.isDirectory())return {kind:'folder',name:ref.name,workspaceId:ref.workspaceId,rootId:ref.rootId,directory:ref.path};
 const file=readFilePreview(target.resolved,[path.dirname(target.resolved)]);
 if(file.mediaType==='application/pdf'){
  if(target.stat.size>8*1024*1024)throw Error('Reference PDF preview limit is 8 MB.');
  const bytes=fs.readFileSync(target.resolved);
  if(bytes.subarray(0,5).toString()!=='%PDF-')throw Error('The referenced file is not a valid PDF.');
  file.dataURL='data:application/pdf;base64,'+bytes.toString('base64');
 }
 if(selectedIdentity(readTarget(explorer,ref).stat)!==selectedIdentity(target.stat))throw Error('The referenced file changed while opening it.');
 authorize(ref.workspaceId);
 return {kind:ref.kind,name:ref.name,document:{...file,editable:false}};
}

export function fileReferenceTools(service,runId){
 const engine=service?.engine,turn=runId&&engine?.running.get(runId);
 if(!turn||!service.workspaceExplorer||!references(engine.getRun(runId)).length)return [];
 return [{name:'proteus_file_references',defer:'never',description:'Read exact workspace files and folders the user attached to this chat. Use attachments to list the reference IDs, browse for bounded folder metadata, or read for the file content (paged as UTF-8 text or base64 bytes). Use a relative path only inside an attached folder. Attachments do not grant provider shell permissions, writes, access through symlinks, or access to any other chat.',
  parameters:{type:'object',properties:{action:{type:'string',enum:['attachments','browse','read']},id:{type:'string'},path:{type:'string'},offset:{type:'integer',minimum:0,maximum:Number.MAX_SAFE_INTEGER}},required:['action'],additionalProperties:false},
  handler:({action,id,path:relative,offset=0})=>{
   if(engine.running.get(runId)!==turn||turn.controller.signal.aborted)throw Error('This reference tool no longer belongs to an active turn.');
   const run=engine.getRun(runId),explorer=service.workspaceExplorer;
   const authorize=ref=>{
    if(ref.deviceId&&!service.remote?.config.devices.find(device=>device.id===ref.deviceId)?.workspaceFileAccess?.includes(ref.workspaceId))throw Error('The sending device’s access to this workspace has been revoked.');
    return readTarget(explorer,ref,relative);
   };
   if(action==='attachments')return JSON.stringify({references:references(run).slice(-100).map(publicFileReference)});
   if(!Number.isSafeInteger(offset)||offset<0)throw Error('Choose a valid nonnegative offset.');
   const ref=getReference(run,id),target=authorize(ref);
   if(action==='browse'&&target.stat.isDirectory()){
    if(offset>5000)throw Error('Choose a narrower folder.');
    const handle=fs.opendirSync(target.resolved),entries=[];
    let next=null,index=0;
    try{
     for(let entry;(entry=handle.readSync());index++){
      if(index<offset||!safePath(entry.name)||entry.isSymbolicLink()||!entry.isDirectory()&&!entry.isFile())continue;
      if(entries.length===100){next=index;break;}
      entries.push({name:entry.name,kind:entry.isDirectory()?'folder':'file'});
      if(index>=5000)break;
     }
    }finally{handle.closeSync();}
    authorize(ref);
    return JSON.stringify({entries,nextOffset:next});
   }
   if(action!=='read'||!target.stat.isFile())throw Error('Use browse for folders and read for files.');
   const descriptor=fs.openSync(target.resolved,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
   try{
    if(selectedIdentity(fs.fstatSync(descriptor))!==selectedIdentity(target.stat))throw Error('The referenced file changed while opening it.');
    const bytes=Buffer.alloc(Math.min(24000,Math.max(0,target.stat.size-offset)));
    const count=bytes.length?fs.readSync(descriptor,bytes,0,bytes.length,offset):0;
    if(selectedIdentity(authorize(ref).stat)!==selectedIdentity(target.stat))throw Error('The referenced file changed while reading it.');
    const page=bytes.subarray(0,count);
    let text;
    try{if(!page.includes(0))text=new TextDecoder('utf-8',{fatal:true}).decode(page);}catch{/* Preserve exact bytes for binary or split characters. */}
    return JSON.stringify({encoding:text===undefined?'base64':'utf-8',content:text??page.toString('base64'),size:target.stat.size,nextOffset:offset+count<target.stat.size?offset+count:null});
   }finally{fs.closeSync(descriptor);}
  }}];
}
