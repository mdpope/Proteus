import fs from 'node:fs';

const archivedResults=new WeakMap();
const eventsKey=Buffer.from('"events"');
const space=byte=>byte===32||byte===9||byte===10||byte===13;

function readRange(fd,start,length){
 const buffer=Buffer.allocUnsafe(length);
 let offset=0;
 while(offset<length){
  const read=fs.readSync(fd,buffer,offset,length-offset,start+offset);
  if(!read)throw Error('Unexpected end of the chat checkpoint.');
  offset+=read;
 }
 return buffer;
}

function readOutput(reference){
 const fd=fs.openSync(reference.file,'r');
 try{return JSON.parse(readRange(fd,reference.start,reference.length)).data.tool.output;}
 finally{fs.closeSync(fd);}
}

function archiveResult(event,file,start,length){
 const tool=event.data?.tool;
 if(typeof tool?.output!=='string'||tool.output.length<4096||tool.status==='running')return 0;
 const savedBytes=Buffer.byteLength(tool.output);
 const reference={file,start,length};
 const get=()=>readOutput(reference);
 Object.defineProperty(tool,'output',{
  enumerable:true,configurable:true,get,
  set(value){archivedResults.delete(tool);Object.defineProperty(tool,'output',{enumerable:true,configurable:true,writable:true,value});},
 });
 archivedResults.set(tool,reference);
 return savedBytes;
}

export function archivedResult(event){return archivedResults.get(event.data?.tool);}

/** Index the top-level events array in an existing JSON checkpoint. Parse one
 * event at a time and leave oversized historical results in the original bytes.
 * Other chat fields use ordinary JSON.parse, including their original ordering. */
export function loadLegacyEventPages(file,fileSize){
 const fd=fs.openSync(file,'r'),buffer=Buffer.allocUnsafe(256*1024),events=[];
 let offset=0,depth=0,quoted=false,escaped=false,stringStart=-1,keyStep=0;
 let arrayStart=-1,arrayEnd=-1,eventStart=-1,expectEvent=true,afterComma=false;
 let savedBytes=0;
 try{
  scan:while(offset<fileSize){
   const bytes=fs.readSync(fd,buffer,0,Math.min(buffer.length,fileSize-offset),offset);
   if(!bytes)throw Error('Unexpected end of the chat checkpoint.');
   for(let index=0;index<bytes;index++){
    const byte=buffer[index],position=offset+index;
    if(quoted){
     if(escaped)escaped=false;
     else if(byte===92)escaped=true;
     else if(byte===34){
      quoted=false;
      if(arrayStart<0&&depth===1&&position-stringStart===eventsKey.length-1&&
         readRange(fd,stringStart,eventsKey.length).equals(eventsKey))keyStep=1;
     }
     continue;
    }
    if(space(byte))continue;
    if(keyStep===1){keyStep=byte===58?2:0;if(keyStep)continue;}
    else if(keyStep===2){
     if(byte!==91)throw Error('Invalid chat events array.');
     arrayStart=position;keyStep=0;depth++;continue;
    }
    if(arrayStart>=0&&depth===2){
     if(byte===93&&!afterComma){arrayEnd=position;break scan;}
     if(byte===44&&!expectEvent){expectEvent=true;afterComma=true;continue;}
     if(byte!==123||!expectEvent)throw Error('Invalid event in the chat checkpoint.');
     eventStart=position;expectEvent=false;afterComma=false;
    }
    if(byte===34){quoted=true;stringStart=position;}
    else if(byte===123||byte===91)depth++;
    else if(byte===125||byte===93){
     depth--;
     if(eventStart>=0&&depth===2){
      const length=position-eventStart+1,event=JSON.parse(readRange(fd,eventStart,length));
      savedBytes+=archiveResult(event,file,eventStart,length);
      events.push(event);eventStart=-1;
     }
    }
   }
   offset+=bytes;
  }
  if(arrayStart<0)return undefined;
  if(arrayEnd<0)throw Error('Incomplete chat events array.');
  const prefix=readRange(fd,0,arrayStart),suffix=readRange(fd,arrayEnd+1,fileSize-arrayEnd-1);
  const run=JSON.parse(Buffer.concat([prefix,Buffer.from('[]'),suffix]));
  return {run:{...run,events},savedBytes};
 }finally{fs.closeSync(fd);}
}
