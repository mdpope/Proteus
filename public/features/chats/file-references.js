import {fileIcon} from '../workspaces/file-icons.js';
import {getFileClipboard,pastedFileClipboard} from '../workspaces/file-transfer.js';
import {mountFileDocument} from '../workspaces/file-browser.js';
import {openReferenceImage,showAttachmentConfirmation} from './chat-attachments.js';

const drafts=new Map();
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const draftFileReferences=key=>drafts.get(key)||[];

export function clearFileReferences(key){
 drafts.delete(key);
 for(const node of document.querySelectorAll('[data-reference-draft]'))if(node.dataset.referenceDraft===key)node.dispatchEvent(new Event('references-changed'));
}

export function mountFileReferenceDraft({key,ownerId,host,textarea,onChange=()=>{},notify}){
 if(!host||!textarea)return;
 const strip=document.createElement('div');
 strip.dataset.referenceDraft=key;
 strip.className='workspace-reference-draft';
 if(host.closest('.chat-attachment-picker')&&host.closest('.composer')?.contains(textarea)){
  (textarea.closest('label')||textarea).before(strip);
 }else{
  host.after(strip);
 }
 const copy=()=>getFileClipboard();
 const refresh=()=>{
  const current=copy(),available=current?.action==='copy'&&current.ownerId===ownerId;
  strip.innerHTML=(available?'<button type="button" class="subtle" data-paste-reference>Paste workspace reference</button>':'')+draftFileReferences(key).map((item,index)=>`<span class="workspace-reference-chip">${fileIcon(item.kind)}${escape(item.name)}<button type="button" data-remove-reference="${index}" aria-label="Remove ${escape(item.name)}">×</button></span>`).join('');
  onChange();
 };
 const paste=record=>{
  if(record?.action!=='copy'||record.ownerId!==ownerId){notify('Copy the item in Workspace Files on this chat’s owning computer.');return;}
  const items=draftFileReferences(key).slice();
  for(const {path,identity,name,kind} of record.items){
   if(items.some(item=>item.workspaceId===record.workspaceId&&item.rootId===record.rootId&&item.path===path))continue;
   if(items.length===20){notify('A message can include up to 20 workspace references.');break;}
   items.push({workspaceId:record.workspaceId,rootId:record.rootId,path,identity,name,kind,ownerId});
  }
  drafts.set(key,items);refresh();
 };
 strip.onclick=event=>{
  if(event.target.closest('[data-paste-reference]'))paste(copy());
  const remove=event.target.closest('[data-remove-reference]');
  if(remove){drafts.set(key,draftFileReferences(key).filter((_,index)=>index!==Number(remove.dataset.removeReference)));refresh();}
 };
 textarea.addEventListener('paste',event=>{
  const record=pastedFileClipboard(event.clipboardData?.getData('text/plain'));
  if(record){event.preventDefault();event.stopImmediatePropagation();paste(record);}
 },{capture:true});
 strip.addEventListener('references-changed',refresh);
 refresh();
}

export async function confirmFileReferenceSend(key,ownerId,destination){
 const references=draftFileReferences(key);
 if(!references.length)return {};
 if(references.some(item=>item.ownerId!==ownerId))throw Error('The chat owner changed. Remove these references or return to their owning computer.');
 const dialog=document.createElement('dialog');
 dialog.className='remote-attachment-confirm';
 dialog.innerHTML=`<h2>Share workspace references?</h2><p>${escape(destination)} will have read-only access to these files and folders.</p><ul>${references.map(item=>`<li>${fileIcon(item.kind)}${escape(item.name)}</li>`).join('')}</ul><div class="actions"><button type="button" data-cancel>Cancel</button><button type="button" class="primary" data-send>Share and send</button></div>`;
 if(!await showAttachmentConfirmation(dialog,{cancel:dialog.querySelector('[data-cancel]'),confirm:dialog.querySelector('[data-send]')})){
  const error=Error('Send cancelled.');error.cancelled=true;throw error;
 }
 return {fileReferences:references.map(({ownerId:_,...item})=>item)};
}

export function fileReferenceChips(references){
 if(!references?.length)return '';
 return `<div class="workspace-reference-chips">${references.map(item=>`<button type="button" class="workspace-reference-chip" data-open-file-reference="${escape(item.id)}">${fileIcon(item.kind)}${escape(item.name)}</button>`).join('')}</div>`;
}

export async function openFileReference(value,openFolder,notify){
 if(value.kind==='folder')return openFolder(value);
 const documentValue=value.document;
 if(documentValue.mediaType.startsWith('image/'))return openReferenceImage(value.name,documentValue.dataURL);
 const dialog=document.createElement('dialog');
 dialog.className='workspace-reference-preview';
 const close=document.createElement('button');close.type='button';close.textContent='Close';
 const body=document.createElement('div');body.className='workspace-reference-document';
 close.onclick=()=>dialog.close();
 dialog.append(close,body);document.body.append(dialog);dialog.showModal();
 let viewer;
 dialog.addEventListener('close',()=>{viewer?.dispose();dialog.remove();},{once:true});
 dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
 viewer=mountFileDocument(body,{value:documentValue,request:async action=>{
  if(action==='pdf'&&documentValue.dataURL)return {dataURL:documentValue.dataURL};
  throw Error('This reference covers the attached file. Attach linked files separately to preview them.');
 },onError:error=>notify(error.message)});
 await viewer.ready;
}
