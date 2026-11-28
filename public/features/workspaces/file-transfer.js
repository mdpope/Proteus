export const fileTransferType='application/x-proteus-files';
const clipboardPrefix='proteus-workspace-files:';
const clipboardKey='proteus.workspace-file-transfer.v1';
const expiresIn=10*60*1000;

export function fileTransfer({ownerId,workspaceId,rootId,action,entries}){
 return {ownerId,workspaceId,rootId,action,createdAt:Date.now(),items:entries.map(({path,identity,name,kind})=>({path,identity,name,kind}))};
}

export function parseFileTransfer(value){
 try{
  const record=JSON.parse(value);
  if(!record||!['copy','move'].includes(record.action)||Date.now()-record.createdAt>expiresIn||
    !Number.isFinite(record.createdAt)||record.createdAt>Date.now()+1000||
    ![record.ownerId,record.workspaceId,record.rootId].every(id=>typeof id==='string'&&id.length>0&&id.length<=256)||
    !Array.isArray(record.items)||!record.items.length||record.items.length>200||record.items.some(item=>!item||
     typeof item.path!=='string'||!item.path||item.path.length>4096||typeof item.identity!=='string'||item.identity.length>160))return null;
  return record;
 }catch{return null;}
}

export function getFileClipboard(){try{return parseFileTransfer(localStorage.getItem(clipboardKey));}catch{return null;}}
export function setFileClipboard(record){if(record?.items.length)localStorage.setItem(clipboardKey,JSON.stringify(record));else localStorage.removeItem(clipboardKey);}
export async function copyFileClipboard(record){
 const item={...record,clipboardId:crypto.randomUUID()};
 setFileClipboard(item);
 const marker=clipboardPrefix+item.clipboardId;
 await (window.desktop?.copyText(marker)??navigator.clipboard.writeText(marker));
}
export function pastedFileClipboard(text){
 if(!text?.startsWith(clipboardPrefix))return null;
 const record=getFileClipboard();
 return record?.clipboardId&&text===clipboardPrefix+record.clipboardId?record:null;
}
