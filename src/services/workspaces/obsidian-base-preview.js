import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {assertSameFileSnapshot} from '../../shared/file-metadata.js';
import {baseRow,markdownBases,parseBase,renderBaseView} from './obsidian-base.js';

const noteLimit=128*1024;
const excluded=name=>name.startsWith('.')||['node_modules','vendor'].includes(name);
const permittedPath=relative=>relative.split('/').every(part=>!excluded(part)&&!/[\\\x00-\x1f\x7f]/.test(part));
const encodePath=file=>file.split('/').map(part=>encodeURIComponent(part).replace(/[!'()*]/g,char=>'%'+char.charCodeAt(0).toString(16))).join('/');
export const mayContainBases=(file,content)=>/\.base$/i.test(file)||/(?:```|~~~|!\[\[).*base/i.test(content);

async function vaultDirectory(target){
 let directory=path.posix.dirname(target.relative);
 while(directory!=='.'){
  try{if((await fs.lstat(path.join(target.canonicalRoot,directory,'.obsidian'))).isDirectory())return directory;}
  catch(error){if(error.code!=='ENOENT')throw error;}
  directory=path.posix.dirname(directory);
 }
 return '';
}

async function readNote(file,budget){
 if(await fs.realpath(file)!==file)return null;
 const handle=await fs.open(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0));
 try{
  const stat=await handle.stat();
  if(!stat.isFile()||stat.size>noteLimit||stat.size>budget.bytes)return null;
  const bytes=Buffer.alloc(stat.size);
  let total=0,read;
  while(total<bytes.length&&(read=await handle.read(bytes,total,bytes.length-total,null)).bytesRead)total+=read.bytesRead;
  budget.bytes-=total;
  assertSameFileSnapshot(stat,await handle.stat());
  assertSameFileSnapshot(stat,await fs.stat(file));
  if(await fs.realpath(file)!==file||total!==bytes.length)return null;
  return {text:new TextDecoder('utf-8',{fatal:true}).decode(bytes),stat};
 }finally{await handle.close();}
}

async function scanFolder({root,vault,folder,budget,signal,authorize}){
 const start=[vault,folder].filter(Boolean).join('/'),rows=[],pending=[start];let partial=false;
 if(start&&!permittedPath(start))throw Error('The Base folder is outside the available vault folders.');
 while(pending.length){
  signal?.throwIfAborted();authorize?.();
  const current=pending.pop(),absolute=path.join(root,current);
  let handle;
  try{
   if(await fs.realpath(absolute)!==absolute){partial=true;continue;}
   handle=await fs.opendir(absolute);
  }catch(error){if(current!==start||error.code!=='ENOENT')partial=true;continue;}
  for await(const entry of handle){
   signal?.throwIfAborted();
   if(--budget.entries<0||budget.bytes<=0)return {rows,partial:true};
   if(excluded(entry.name)||entry.isSymbolicLink()||!permittedPath(entry.name))continue;
   const relative=current?current+'/'+entry.name:entry.name;
   if(entry.isDirectory()){
    if(relative.split('/').length>30)partial=true;
    else pending.push(relative);
   }else if(entry.isFile()&&/\.(?:md|markdown)$/i.test(entry.name)){
    try{
     const note=await readNote(path.join(root,relative),budget);
     if(note)rows.push(baseRow(note.text,path.posix.relative(vault,relative),note.stat));
     else partial=true;
    }catch{partial=true;}
   }
  }
 }
 return {rows,partial};
}

function sourceBlock(source){
 const ticks='`'.repeat(Math.max(2,...(source.match(/`+/g)||[]).map(run=>run.length))+1);
 return `${ticks}yaml\n${source.trimEnd()}\n${ticks}`;
}

// Produce a read-only Markdown projection. Clients keep the original bytes for
// editing and need no authority to issue a separate vault query.
export async function renderDocumentBases(document,target,{loadBase,signal,authorize}={}){
 const standalone=/\.base$/i.test(target.relative);
 if(!standalone&&(document.mediaType!=='text/markdown'||!mayContainBases(target.relative,document.content)))return undefined;
 if(!permittedPath(target.relative)||target.resolved!==path.join(target.canonicalRoot,target.relative))return undefined;
 const entries=standalone?[{source:document.content}]:markdownBases(document.content);
 if(!entries.length)return undefined;
 const vault=await vaultDirectory(target),lines=document.content.split(/\r?\n/);
 const budget={entries:5000,bytes:24*1024*1024},scans=new Map(),replacements=[];
 const linkFor=relative=>encodePath('./'+path.posix.relative(path.posix.dirname(target.relative),[vault,relative].filter(Boolean).join('/')));
 let outputSize=0;
 for(const [index,entry] of entries.entries()){
  signal?.throwIfAborted();authorize?.();
  let rendered;
  try{
   if(index>=8)throw Error('Open this Base separately to preview more views.');
   const source=entry.file?await loadBase(encodePath(entry.file.trim()),vault):entry.source;
   const views=parseBase(source,entry.view?.trim()),sections=[];
   const preceding=entry.lines&&lines.slice(0,entry.lines[0]).findLast(line=>line.trim());
   const sectionTitle=views.length===1?preceding?.match(/^#{1,6}\s+(.*?)\s*#*$/)?.[1]:undefined;
   for(const view of views){
    if(!view.error&&!scans.has(view.folder))scans.set(view.folder,await scanFolder({root:target.canonicalRoot,vault,folder:view.folder,budget,signal,authorize}));
    const {rows,partial}=scans.get(view.folder)||{rows:[],partial:false};
    const section=renderBaseView(view,rows,partial,linkFor,sectionTitle);
    outputSize+=section.length;
    if(outputSize>384000)throw Error('This Base exceeds the document preview limit. Use a smaller row limit.');
    sections.push(section);
   }
   rendered=sections.join('\n\n');
  }catch(error){
   signal?.throwIfAborted();authorize?.();
   // Error text comes from our parser/limits; a failed embed has its own safe
   // message. Escape Markdown punctuation before inserting any error.
   const message=String(error.message).replace(/[\r\n]/g,' ').slice(0,250).replace(/[\\`*_[\]<>|!&~]/g,char=>'\\'+char);
   rendered=`**Base preview unavailable.** ${message}`;
   if(entry.lines)rendered+='\n\n'+lines.slice(...entry.lines).join('\n');
  }
  if(standalone)return document.content.length<=64000?rendered+'\n\n#### Base definition\n\n'+sourceBlock(document.content):rendered;
  replacements.push({lines:entry.lines,rendered});
 }
 for(const {lines:[first,last],rendered} of replacements.reverse())lines.splice(first,last-first,'',rendered,'');
 return lines.join('\n');
}
