import {rebaseSchedule} from '../../shared/ui/schedule-conflicts.js';
import {confirmScheduleDeletion,requestScheduleStart} from '../../shared/ui/schedule-actions.js';
import {emptyProviderPicker,inferenceProviderChoices,modelsForInferenceChoice,visiblePickerDefaults} from '../../features/chats/provider-choices.js';
import {viewResidency} from '../../models/view-residency.js';
import {rememberArtifactPosition,savedArtifactPosition,restoreDocumentView} from '../../shared/navigation/view-position.js';
import {previewEnabled} from '../../shared/navigation/desktop-preview.js';
import {bindActiveTimePreference,bindAllowancePreference} from '../../features/chats/allowance-controls.js';
import {providerUsesModel} from '../../features/chats/model-choices.js';
import {modelPicker,modelControls,modelSelection,applyOwnerModelCatalog,updateModelChoices} from '../../shared/ui/features.js';
import {bindPermissionSidebar} from '../../shared/navigation/permission-sidebar.js';
import {previewApprovalChoices} from '../../shared/navigation/preview-permissions.js';
import {recoverRemoteChat} from './remote-chat-recovery.js';
import {mountQuestionAttachments} from '../../features/chats/question-attachments.js';
import {fileDocumentHeader} from '../../features/workspaces/file-browser.js';
import {lastChatMessageAt} from '../../features/chats/chat-heading.js';
import {sourceKindIcon} from '../../shared/ui/source-icons.js';
import { workingMessage } from '../../features/chats/chat-working.js';
import {computerName,computerPlatformLabel} from './computer-identity.js';
import {demoComputerDestinations,orderedComputers} from './computer-order.js';
import {remotePreviewOwner} from '../../features/workspaces/workspace-navigation.js';
import {refreshChatPreviews,isLoopbackPreview,verifyPreview} from '../../features/chats/chat-previews.js';
import { mergeChatHistory } from '../../features/chats/chat-history.js';
import { reconcileIndexedChat } from '../../features/chats/chats-index.js';
import { contextPlan } from '../../features/workspaces/context-plan.js';
import {changedChatSource,mountNewChatContext} from '../../features/chats/new-chat-context.js';
import {pairedChatStartAttempt} from '../../features/chats/paired-chat-start.js';
import {mountFileReferenceDraft,draftFileReferences,confirmFileReferenceSend,clearFileReferences,openFileReference} from '../../features/chats/file-references.js';
import { mountAttachmentPicker, restoreSentAttachments, selectedAttachments, clearAttachments, prepareAttachments, readRemoteAttachment } from '../../features/chats/chat-attachments.js';
import { conversation, forgetConversation, setConversationVerified } from '../../features/chats/conversation.js';
import {bindSharedDraftText,holdSharedDraftSend} from '../../features/chats/shared-draft-text.js';
let ui, peers=[], historyHost='', generation=0, runGeneration=0;
const drafts=new Map(), histories=new Map(), cursors=new Map(), operations=new Map(), olderPages=new Map(), nextModels=new Map(), attachmentTypes=new Map(), questionAttachmentTypes=new Map(), hostCapabilities=new Map(), hostContexts=new Map(), hostMcp=new Map();
const $=selector=>document.querySelector(selector);
const esc=value=>ui.escape(value);
const call=value=>{if(!window.desktop?.peers)return Promise.reject(new Error('Open Proteus desktop to pair another computer.'));return window.desktop.peers(value);};
const request=(hostId,method,args={},options)=>call({action:'request',hostId,method,args:['chat.start','chat.send','chat.reply','chat.answer-question','chat.resume'].includes(method)?{...args,inputOrigin:args.inputOrigin||{client:'remote-desktop',windowId:window.desktop?.windowId||'main'}}:args,options});
// Reuse the same protocol request ID after an ambiguous timeout; do not duplicate a turn.
async function mutate(hostId,method,args){if(['chat.start','chat.send','chat.reply','chat.answer-question','chat.resume'].includes(method))args={...args,inputOrigin:args.inputOrigin||{client:'remote-desktop',windowId:window.desktop?.windowId||'main'}};const key=hostId+':'+method+':'+(args.id||'new'),signature=JSON.stringify(args);let op=operations.get(key);if(!op||op.signature!==signature){op={signature,id:crypto.randomUUID(),issuedAt:new Date().toISOString()};operations.set(key,op);}const result=await request(hostId,method,args,{id:op.id,issuedAt:op.issuedAt});if(operations.get(key)===op)operations.delete(key);return result;}
import {openRouterCostText} from '../../features/chats/openrouter-models.js';
const providerLabel=id=>({copilot:'Copilot',codex:'Codex',claude:'Claude',openrouter:'OpenRouter',rehearsal:'Local rehearsal'}[id]||id);
const hostLabel=id=>peers.find(peer=>peer.hostId===id)?.label||'Paired computer';
export const peerTerminalLabel=hostLabel;
export async function peerTerminalRequest(hostId,action,args){
 if(action==='open'||action==='options')await call({action:'connect',hostId});
 const method='terminal.'+(action==='open'?'read':action);
 return action==='create'?mutate(hostId,method,args):request(hostId,method,args,{timeoutMs:5000});
}
const documentViews=new Map(), dismissedPreviews=new Set();
let pendingDocumentPosition;
export function remoteDocumentPositionVersion(tabId,previewVersion){
 const view=documentViews.get(tabId);
 return view?.mediaType==='text/html'&&(previewVersion===undefined||view.previewVersion===previewVersion)?view.version:null;
}
async function applyPendingDocumentPosition(tabId){
 const pending=pendingDocumentPosition,view=documentViews.get(tabId);
 if(!pending||pending.tabId!==tabId)return;
 if(!pending.current()){pendingDocumentPosition=null;return;}
 if(view?.mediaType!=='text/html'||view.version!==pending.version||!view.previewVersion)return;
 const result=await window.desktop.artifactPreview({action:'follow-scroll',tabId,version:view.previewVersion,positions:pending.positions});
 if(pendingDocumentPosition===pending&&result?.applied)pendingDocumentPosition=null;
}
export function restoreRemoteDocumentPosition(tabId,version,positions,current=()=>true){
 const pending={tabId,version,positions,current};pendingDocumentPosition=pending;
 void applyPendingDocumentPosition(tabId).catch(error=>console.debug('Document position:',error.message));
 return ()=>{if(pendingDocumentPosition===pending)pendingDocumentPosition=null;};
}
async function openRemoteDocument(hostId,run,source){
  const parentId=ui.selectedChatParent?.()||'peer:'+hostId+':'+run.id;
  const previous=ui.state.tabs.find(tab=>tab.type==='remote-document'&&tab.parentId===parentId&&tab.source===source);
  if(previous){ui.openTab(previous);return;}
  const pending=await mutate(hostId,'chat.documents.request',{id:run.id,source});
  const id='document:'+hostId+':'+run.id+':'+pending.documentId;
  documentViews.set(id,{requestId:pending.requestId,version:pending.version,enabled:false});
  ui.openTab({id,type:'remote-document',parentId,hostId,runId:run.id,workspaceId:run.workspaceId||run.context?.workspaceId,documentId:pending.documentId,label:pending.title,mediaType:pending.mediaType,source});
}
export function forgetRemoteConversation(hostId,runId){const key=hostId+':'+runId;runGeneration++;viewResidency.drop('chat:peer:'+key);olderPages.delete(key);forgetConversation('peer:'+key);}
export function forgetRemoteDocument(id){if(pendingDocumentPosition?.tabId===id)pendingDocumentPosition=null;if(documentViews.get(id)?.preview)dismissedPreviews.add(id);documentViews.delete(id);void window.desktop?.artifactPreview?.({action:'hide'}).catch(()=>{});}
export async function renderRemoteDocument(tab,options={}){
  if(tab.workspaceId&&!tab.runId){(options.container||$('#main')).innerHTML='<section class="card"><h1>Workspace document</h1><p>This document remains on the workspace’s computer. Open it there, or attach it to a workspace chat to request approved remote viewing.</p></section>';return;}
  const main=options.container||$('#main'),active=options.active||(()=>ui.state.tab===tab.id);
  void window.desktop?.artifactPreview?.({action:'hide'}).catch(()=>{});
  main.innerHTML='<div id="peer-document-header"></div><p id="peer-document-status" class="note"></p><div id="peer-document-body" class="card"></div>';
  const status=main.querySelector('#peer-document-status'),body=main.querySelector('#peer-document-body');
  const paintHeading=(document={})=>main.querySelector('#peer-document-header').replaceChildren(fileDocumentHeader({...document,file:document.displayPath,title:document.title||tab.label||'Document',mediaType:document.mediaType||tab.mediaType},{onLocation:async location=>{
    const run=tab.workspaceId?null:await request(tab.hostId,'chat.get',{id:tab.runId,watch:'none'});
    await ui.browseDocumentLocation(tab,tab.workspaceId||run?.workspaceId||run?.context?.workspaceId,location);
  },onError:error=>ui.toast(error.message)}).header);
  paintHeading();let view=documentViews.get(tab.id);if(view)view.active=active;
  if(tab.preview){try{const document=await verifyPreview(await request(tab.hostId,"chat.previews.read",{id:tab.runId,documentId:tab.documentId}));if(!active())return;paintHeading(document);view={...document,preview:true,enabled:view?.version===document.version&&view.enabled===true};view.active=active;documentViews.set(tab.id,view);status.textContent=document.stale?"Offline snapshot · "+(document.error||"Design server unavailable"):"Static design snapshot · version "+document.version.slice(0,12);showDocument(tab,view,body,status);}catch(error){status.textContent=error.message;}return;}
  const requestCurrent=async()=>{const pending=await mutate(tab.hostId,'chat.documents.request',{id:tab.runId,documentId:tab.documentId});if(!active())return;view={requestId:pending.requestId,version:pending.version,enabled:false,active};documentViews.set(tab.id,view);status.textContent='Waiting for exact-version approval on '+hostLabel(tab.hostId)+'…';body.innerHTML='<button id="peer-document-refresh">Check approval</button>';$('#peer-document-refresh').onclick=()=>void check();};
  const check=async()=>{if(!active()||!view?.requestId)return;try{const result=await request(tab.hostId,'chat.documents.status',{requestId:view.requestId});if(!active())return;if(result.status!=='approved'){status.textContent='Waiting for exact-version approval on '+hostLabel(tab.hostId)+'…';if(result.status==='pending')setTimeout(()=>{if(active()&&documentViews.get(tab.id)===view)void check();},2500);return;}const document=await request(tab.hostId,'chat.documents.read',{requestId:view.requestId});if(!active())return;if(document.documentId!==tab.documentId||document.version!==view.version)throw new Error('Document version changed. Request fresh approval.');paintHeading(document);status.textContent='Approved · version '+document.version.slice(0,12);view.content=document.content;if(document.displayPath)body.dataset.linkFile=document.displayPath;view.mediaType=document.mediaType;view.assets=document.assets||[];view.links=document.links||[];showDocument(tab,view,body,status);}catch(error){if(active()){status.textContent=error.message;body.innerHTML='<button id="peer-document-again">Request current version</button>';$('#peer-document-again').onclick=()=>void requestCurrent().then(check).catch(err=>status.textContent=err.message);}}};
  if(!view?.requestId){status.textContent='Request this linked document again to view its current version.';body.innerHTML='<button id="peer-document-request">Request current version</button>';$('#peer-document-request').onclick=()=>void requestCurrent().then(check).catch(error=>status.textContent=error.message);}
  else{status.textContent='Waiting for approval on '+hostLabel(tab.hostId)+'…';body.innerHTML='<button id="peer-document-refresh">Check approval</button>';$('#peer-document-refresh').onclick=()=>void check();void check();}

}
async function verifiedDocumentImage(tab,view,source){
  const listed=view.assets?.find(item=>item.source===source);if(!listed)throw new Error('Image is not in this approved document version.');
  const result=await request(tab.hostId,'chat.documents.asset',{requestId:view.requestId,assetId:listed.assetId});
  if(result.requestId!==view.requestId||result.documentId!==tab.documentId||result.version!==view.version||result.assetId!==listed.assetId||result.source!==source||result.mediaType!==listed.mediaType||result.size!==listed.size||result.sha256!==listed.version)throw new Error('Approved image version changed.');
  const binary=atob(result.dataBase64||'');if(binary.length!==listed.size||binary.length>512*1024)throw new Error('Approved image size changed.');
  const bytes=Uint8Array.from(binary,char=>char.charCodeAt(0));const digest=await crypto.subtle.digest('SHA-256',bytes),hex=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  if(hex!==listed.version)throw new Error('Approved image bytes changed.');
  return `data:${listed.mediaType};base64,${result.dataBase64}`;
}
async function preparedHtml(tab,view){
  const document=new DOMParser().parseFromString(view.content,'text/html');
  for(const element of document.querySelectorAll('img')){
    const source=element.getAttribute('src');element.removeAttribute('srcset');
    if(view.assets?.some(item=>item.source===source))element.setAttribute('src',await verifiedDocumentImage(tab,view,source));
    else if(!(view.preview&&/^data:image\//.test(source||'')))element.removeAttribute('src');
  }
  for(const element of document.querySelectorAll('source')){element.removeAttribute('src');element.removeAttribute('srcset');}
  for(const element of document.querySelectorAll('base,link[rel="stylesheet"]'))element.remove();
  return '<!doctype html>'+document.documentElement.outerHTML;
}
async function openRelativeDocument(tab,view,source){
  const listed=view.links?.find(item=>item.source===source);if(!listed)throw new Error('That relative document is not in the approved source.');
  const pending=await mutate(tab.hostId,'chat.documents.request',{id:tab.runId,fromRequestId:view.requestId,relativePath:source});
  if(pending.documentId!==listed.documentId)throw new Error('Relative document target changed.');
  const id='document:'+tab.hostId+':'+tab.runId+':'+pending.documentId;
  documentViews.set(id,{requestId:pending.requestId,version:pending.version,enabled:false});
  ui.openTab({id,type:'remote-document',parentId:'peer:'+tab.hostId+':'+tab.runId,hostId:tab.hostId,runId:tab.runId,documentId:pending.documentId,label:pending.title,mediaType:pending.mediaType});
}
function rememberDocumentScroll(value){const view=documentViews.get(value.tabId);if(view?.previewVersion!==value.version||!(view.active?.()??ui?.state.tab===value.tabId))return;rememberArtifactPosition('artifact:'+value.tabId,view.version,value.positions);}
function showDocument(tab,view,body,status){
  retainRemoteDocument(tab,view);
  if(view.mediaType==='text/html'){
    body.innerHTML='<div id="peer-artifact-area" role="document" aria-label="Isolated HTML preview"></div><div class="actions"><button id="peer-artifact-scripts">Enable scripts for this view</button></div><div id="peer-document-links"></div><details><summary>View HTML source</summary><pre id="peer-artifact-source"></pre></details>';
    $('#peer-artifact-source').textContent=view.content;
    const links=$('#peer-document-links');for(const item of view.links||[]){const button=document.createElement('button');button.textContent='Open linked document · '+item.title;button.onclick=()=>void openRelativeDocument(tab,view,item.source).catch(error=>ui.toast(error.message));links.append(button);}
    const show=async()=>{if(!(view.active?.()??ui.state.tab===tab.id))return;const area=$('#peer-artifact-area');if(!area?.isConnected)return;view.previewHtml??=await preparedHtml(tab,view);const bytes=new TextEncoder().encode(view.previewHtml);if(bytes.length>4_000_000)throw new Error('Approved preview is too large. View the source instead.');const digest=await crypto.subtle.digest('SHA-256',bytes),previewVersion=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');if(!(view.active?.()??ui.state.tab===tab.id)||documentViews.get(tab.id)!==view||!area.isConnected||area!==$('#peer-artifact-area'))return;const rect=area.getBoundingClientRect();await window.desktop.artifactPreview({action:'show',tabId:tab.id,html:view.previewHtml,version:previewVersion,enabled:view.enabled,bounds:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}});if(!(view.active?.()??ui.state.tab===tab.id))return;view.previewVersion=previewVersion;const saved=savedArtifactPosition('artifact:'+tab.id);if(saved?.version===view.version)await window.desktop.artifactPreview({action:'follow-scroll',tabId:tab.id,version:previewVersion,positions:saved.positions});await applyPendingDocumentPosition(tab.id);};
    $('#peer-artifact-scripts').onclick=()=>{view.enabled=true;$('#peer-artifact-scripts').hidden=true;void show().catch(error=>status.textContent=error.message);};
    void show().catch(error=>status.textContent=error.message);
  }else{body.innerHTML='<article class="card markdown-preview"></article><details><summary>View Markdown source</summary><pre id="peer-document-source"></pre></details>';$('#peer-document-source').textContent=view.content;ProteusMarkdown.mount(body.querySelector('article'),view.content,{copy:text=>window.desktop.copyText(text),allowExternalImages:false,link:source=>void openRelativeDocument(tab,view,source).catch(error=>ui.toast(error.message)),image:source=>verifiedDocumentImage(tab,view,source)});restoreRemoteMarkdownPosition(tab,body);}
}
function restoreRemoteMarkdownPosition(tab,body){const root=body.closest('#team-content')||body.closest('#main');if(!root)return;if(root.id==='team-content')root.dataset.viewKey='remote-document:'+tab.id;restoreDocumentView(root,root.dataset.viewKey);}
function retainRemoteDocument(tab,view){viewResidency.retain('document:'+tab.id,'document','remote',{active:()=>view.active?.()??ui.state.tab===tab.id,dispose:()=>{for(const key of ['content','previewHtml','assets','links'])delete view[key];}});}
async function openRemoteLink(hostId,run,source){try{const kind=ProteusMarkdown.linkKind(source);if(kind==='file')return await openRemoteDocument(hostId,run,source);if(kind==='web'&&isLoopbackPreview(source)){const result=await request(hostId,'chat.previews.list',{id:run.id});const preview=(result.previews||[]).find(item=>new URL(item.source).href===new URL(source.split('#')[0]).href);if(!preview)throw Error('This local preview is unavailable on the owning computer.');const id='document:'+hostId+':'+run.id+':'+preview.documentId;dismissedPreviews.delete(id);ui.openTab({id,type:'remote-document',parentId:ui.selectedChatParent?.()||'peer:'+hostId+':'+run.id,hostId,runId:run.id,documentId:preview.documentId,label:preview.title,mediaType:'text/html',preview:true,previewTabId:preview.tabId});return;}if(kind==='web')return ui.openMessageLink(source,'',ui.selectedChatParent?.()||'peer:'+hostId+':'+run.id);ui.toast('Open this link on the destination computer.');}catch(error){ui.toast(error.message);}}
export async function loadPeers(){peers=window.desktop?.peers?await call({action:'list'}):[];if(ui)for(const tab of ui.state.tabs){const host=tab.hostId||ui.state.tabs.find(parent=>parent.id===tab.parentId)?.hostId;tab.connectionPaused=!!host&&(ui.state.data?.computerAccess?.managed===true||!!peers.find(peer=>peer.hostId===host)?.paused);}return peers;}
let subscribedRefresh;
function scheduleRemoteChatRefresh(tab){
  if(subscribedRefresh?.tab.id!==tab.id){
    clearTimeout(subscribedRefresh?.timer);
    subscribedRefresh={tab,timer:null,busy:false,dirty:false};
  }
  const entry=subscribedRefresh;entry.dirty=true;
  if(entry.busy||entry.timer)return;
  entry.timer=setTimeout(async()=>{
    entry.timer=null;
    if(subscribedRefresh!==entry||ui.state.tab!==tab.id)return;
    entry.busy=true;entry.dirty=false;
    try{await renderRemoteRun(tab);}
    finally{
      entry.busy=false;
      if(subscribedRefresh===entry&&entry.dirty&&ui.state.tab===tab.id)scheduleRemoteChatRefresh(tab);
    }
  },350);
}
export function initRemoteDesktops(options){ui=options;window.desktop?.onArtifactScroll?.(rememberDocumentScroll);void loadPeers().catch(()=>{});window.addEventListener('online',()=>void call({action:'network-restored'}).catch(()=>{}));window.desktop?.onPeer(event=>{
  if(event.status&&event.status!=='online')for(const tab of ui.state.tabs.filter(t=>t.type==='remote-run'&&t.hostId===event.hostId))setConversationVerified('peer:'+tab.hostId+':'+tab.runId,false);
  if(typeof event.paused==='boolean'){for(const tab of ui.state.tabs)if(tab.hostId===event.hostId||ui.state.tabs.find(parent=>parent.id===tab.parentId)?.hostId===event.hostId)tab.connectionPaused=event.paused;if(event.paused&&ui.state.tabs.find(t=>t.id===ui.state.tab)?.connectionPaused)ui.state.tab='overview';void ui.refresh?.(true);}
  const peer=peers.find(p=>p.hostId===event.hostId);if(peer){if(typeof event.paused==='boolean')peer.paused=event.paused;peer.status=event.status||peer.status;peer.unread=event.unread||peer.unread;}
  if(event.revoked||event.removed){ui.revokeHostContent?.(event.hostId);peers=peers.filter(p=>p.hostId!==event.hostId);histories.delete(event.hostId);cursors.delete(event.hostId);attachmentTypes.delete(event.hostId);hostCapabilities.delete(event.hostId);for(const collection of [drafts,operations,olderPages,nextModels])for(const key of collection.keys())if(key.startsWith(event.hostId+':'))collection.delete(key);}
  const tab=ui.state.tabs.find(tab=>tab.id===ui.state.tab);
  if(tab?.type==='remote-run'&&tab.hostId===event.hostId&&['offline','reconnecting','needs-action','disconnected'].includes(event.status)){
    $('#peer-working')?.remove();delete $('#main').dataset.peerControlSignature;const area=$('#peer-run-content');if(area){let banner=$('#peer-connection-status');if(!banner){banner=document.createElement('p');banner.id='peer-connection-status';banner.className='banner';area.before(banner);}banner.replaceChildren(document.createTextNode(event.status==='needs-action'?'Review this computer’s authentication in Connections. Saved pairing is preserved. ':event.status==='disconnected'?'This computer is disconnected. ':'Waiting for this computer or the network. Reconnecting automatically. '));const retry=document.createElement('button');retry.textContent='Retry now';retry.onclick=()=>void call({action:'connect',hostId:tab.hostId}).then(()=>renderRemoteRun(tab)).catch(error=>ui.toast(error.message));banner.append(retry);}return;
  }
  if(event.recovered)$('#peer-connection-status')?.remove();
  const chatChanged=event.recovered||event.event==='chat.lifecycle'||((event.event==='run.changed'||event.event==='run')&&event.runId===tab?.runId);
  if(tab?.type==='remote-run'&&tab.hostId===event.hostId&&event.changed&&chatChanged)scheduleRemoteChatRefresh(tab);
  else if($('#machine-history')&&(event.changed||event.revoked||event.removed||event.status==='offline'))renderMachineHistory();
});}
export async function attachChatDestinations(localDialog,selected='',options={}){
  const dialog=options.root||$('#dialog');if(!dialog?.open)return;const anchor=document.createElement('label');anchor.className='peer-destination';anchor.innerHTML=`<span>Run on</span><select id="${options.surface?.prefix||'chat'}-destination" aria-label="Chat destination"><option value="">${esc(computerName(ui.state.data?.hostName))}</option></select>`;dialog.querySelector('h2').after(anchor);const select=anchor.querySelector('select');if(selected){select.insertAdjacentHTML('beforeend',`<option value="${esc(selected)}">${esc(hostLabel(selected))}</option>`);}select.value=selected;
  select.onchange=()=>{const id=select.value,draft={...options,prompt:dialog.querySelector('textarea[data-chat-setup-prompt],textarea[id$="-prompt"]')?.value||'',title:dialog.querySelector('input[id$="-title"]')?.value||''};options.surface?.update({hostId:id||undefined,prompt:draft.prompt,title:draft.title,form:{},selection:undefined,peerSources:[]});id?remoteChatDialog(id,localDialog,draft):localDialog(draft);};
  try{await loadPeers();if(!anchor.isConnected)return;select.innerHTML=`<option value="">${esc(computerName(ui.state.data?.hostName))}</option>`+peers.filter(p=>!p.paused).map(p=>`<option value="${esc(p.hostId)}">${esc(p.label)}${p.status==='online'?'':' · connect'}</option>`).join('');select.value=selected;}catch(error){ui.toast(error.message);}
}
async function acknowledge(hostId){peers=await call({action:'read',hostId});const peer=peers.find(p=>p.hostId===hostId);if(peer?.status!=='online')throw new Error('The selected computer disconnected. Reconnect to request current history.');for(const button of document.querySelectorAll('[data-machine]'))if(button.dataset.machine===hostId&&peer)button.textContent=peer.label+' · '+peer.status+(peer.unread?' · unread':'');}
const option=(id,label,current)=>`<option value="${esc(id)}" ${id===current?'selected':''}>${esc(label)}</option>`;
export function openWorkspaceChatDialog(hostId,workspaceId,onCreated,options={}){return remoteChatDialog(hostId,()=>{}, {...options,workspaceId,lockedWorkspace:true,onCreated});}
// Remote source folders as the owner reports them. Library roots are registered
// source folders; universal folders are always granted. Never an empty dark box.
function sourceFolderList(context,workspace){
  const merged=key=>[...new Set([...(context[key]||[]),...(workspace?.[key]||[])].map(item=>typeof item==='string'?item:item?.path||item?.root||'').filter(Boolean))];
  const groups=[['Registered source folders',merged('libraryFolders')],['Always-available folders',merged('universalFolders')]].filter(([,items])=>items.length);
  if(!groups.length)return '<p class="note">This computer has no other source folders configured.</p>';
  return groups.map(([label,items])=>`<p class="note">${esc(label)}</p><ul class="peer-folder-list">${items.map(item=>`<li><code>${esc(item)}</code></li>`).join('')}</ul>`).join('');
}
function renderChatSourceRows({context, selected, knownEntries}) {
  for (const entry of context.entries || []) knownEntries.set(entry.id,entry);
  const entries = [...(context.entries || [])];
  for (const id of new Set([...selected.selectedIds, selected.agentId].filter(Boolean))) {
    if (!entries.some(entry=>entry.id===id)) entries.push({id, kind:'instruction', name:id, ...knownEntries.get(id), missing:true});
  }
  const unavailable = entry => entry.mode==='disabled'||entry.missing||entry.unsupportedAgentFields?.length;
  const agents = entries.filter(entry=>entry.id===selected.agentId||entry.kind==='agent'&&!unavailable(entry)&&entry.userInvocable!==false&&entry.agent?.userInvocable!==false);
  return {
    rows: entries.map(entry=>{
      const checked = selected.selectedIds.includes(entry.id);
      const state = entry.mode==='disabled'?' · disabled':entry.missing?' · missing source':entry.unsupportedAgentFields?.length?' · unavailable':'';
      return `<label><input type="checkbox" data-peer-source="${esc(entry.id)}" ${checked?'checked':''} ${unavailable(entry)?`data-unavailable ${checked?'':'disabled'}`:''}>${sourceKindIcon(entry.kind)}<span>${esc(entry.name)} · ${esc(entry.kind)}<small>${esc(entry.path||entry.description||'')}${state}</small></span></label>`;
    }).join(''),
    agents: '<option value="">Default agent</option>'+agents.map(entry=>`<option value="${esc(entry.id)}" ${entry.id===selected.agentId?'selected':''} ${unavailable(entry)||entry.userInvocable===false||entry.agent?.userInvocable===false?'disabled':''}>${esc(entry.name)}${unavailable(entry)?' · unavailable':''}</option>`).join('')
  };
}
function remoteChatDialog(hostId,localDialog,draft={}){
  const token=++generation,surface=draft.surface,attachmentKey=surface?.attachmentKey||'new-chat',prefix=surface?.prefix,modelId=surface?prefix+'-peer-model':'peer-model';let root;const $=selector=>selector==='#dialog'?root:root?.querySelector(surface?selector.replaceAll('#peer-','#'+prefix+'-peer-').replaceAll('#chat-destination','#'+prefix+'-destination').replaceAll('#dialog-submit','#'+prefix+'-submit').replaceAll('#close-dialog','#'+prefix+'-cancel'):selector);const all=selector=>root.querySelectorAll(surface?selector.replaceAll('#peer-','#'+prefix+'-peer-'):selector);const markup=html=>surface?.html(html)||html;
  const workspaceId=draft.lockedWorkspace?draft.workspaceId:draft.form?.['peer-workspace']||draft.workspaceId;
  root=(surface?.mount||ui.showDialog)(`<h2>Start a chat on ${esc(hostLabel(hostId))}</h2><div id="peer-chat-fields"><p>Connecting and loading this computer’s catalog…</p></div><div class="actions"><button id="close-dialog">Cancel</button><button class="primary" id="dialog-submit" disabled>Start on ${esc(hostLabel(hostId))}</button></div>`,async()=>{throw new Error('Wait for the selected computer to load.');});
  $('#dialog').classList.add('new-chat-dialog');$('#dialog').addEventListener('close',()=>$('#dialog').classList.remove('new-chat-dialog'),{once:true});
  const destinationReady=attachChatDestinations(localDialog,hostId,{...draft,root});
  const alive=()=>(surface||token===generation)&&root?.isConnected&&root?.open&&$('#chat-destination')?.value===hostId;
  (async()=>{
    await call({action:'connect',hostId});const {state}=await request(hostId,'sync',{cursor:''});
    await destinationReady;
    if(state.capabilities?.includes('workspaces.v1'))state.context=await request(hostId,'context.get',{workspaceId});attachmentTypes.set(hostId,state.attachmentMediaTypes||{});questionAttachmentTypes.set(hostId,state.questionAttachmentMediaTypes||{});hostCapabilities.set(hostId,state.capabilities||[]);
    if(!alive())return;
    let context=state.context||{};const statuses=state.providerStatuses||{};
    const inherited={...(state.defaults||{}),...(context.workspaces?.find(w=>w.id===(workspaceId||context.defaultWorkspaceId))?.defaults||{})};
    const defaults=visiblePickerDefaults(inherited,statuses,state.providerPicker);
    const providers=[...new Set([...Object.keys(statuses),inherited.provider||'copilot',draft.form?.['peer-provider'],'rehearsal','shared-llm'])].filter(id=>id&&id!=='local-process');
    $('#peer-chat-fields').innerHTML=markup(`<p class="note">All folders, instructions and model choices below belong to ${esc(hostLabel(hostId))}.</p><label>Chat name (optional)<input id="peer-chat-title" maxlength="200"></label><label>Workspace<select id="peer-workspace">${(context.workspaces||[]).map(w=>option(w.id,w.name||w.label||w.cwd,w.id===context.defaultWorkspaceId?w.id:'')).join('')}</select></label><label>Starting folder<select id="peer-chat-cwd"></select></label><div id="peer-folders" class="note" aria-live="polite"></div><details class="peer-source-folders"><summary>Other configured source folders</summary><div class="peer-source-folder-list"></div></details><label>Agent<select id="peer-agent"></select></label><div class="row"><label>Provider<select id="peer-provider"><option value="">Select provider first</option>${providers.map(id=>option(id,providerLabel(id),'')).join('')}</select></label><label>Model<select id="peer-model"></select></label></div>${modelControls(modelId,{})}<button id="peer-refresh-models" type="button" hidden>Refresh models</button><details class="peer-sources"><summary>Skills, instructions and context sources</summary><label><input type="checkbox" id="peer-defaults" checked> Include workspace defaults</label><label>Filter sources<input id="peer-source-filter"></label><div class="context-options" data-peer-source-list></div><button type="button" class="subtle" data-refresh-picker>↻ Refresh sources</button></details><button id="peer-preview" type="button">Preview selected context</button><pre id="peer-context-preview" class="peer-preview"></pre><label>Message<textarea id="peer-prompt" rows="4"></textarea></label>`);
    $('#peer-workspace').value=workspaceId||context.defaultWorkspaceId;$('#peer-workspace').disabled=!!draft.lockedWorkspace;$('#chat-destination').disabled=!!draft.lockedWorkspace;
    $('#peer-defaults').checked=defaults.includeDefaults!==false;
    if(draft.lockedWorkspace)$('#peer-provider').value=defaults.provider||'';
    $('#peer-prompt').value=draft.prompt||'';$('#peer-chat-title').value=draft.title||'';
    const composer=document.createElement('section');composer.className='composer new-chat-composer';const label=$('#peer-prompt').closest('label');label.before(composer);composer.append(label);const toolbar=document.createElement('div');toolbar.className='new-chat-toolbar';composer.append(toolbar);toolbar.append(Object.assign(document.createElement('div'),{id:surface?prefix+'-peer-new-attachments':'peer-new-attachments'}),...(()=>{const row=$('#peer-provider').closest('.row'),labels=[$('#peer-provider').closest('label'),$('#peer-model').closest('label')];row.remove();return labels;})(),root.querySelector('[data-model-picker="'+modelId+'"]'),$('#peer-refresh-models'));const submit=document.createElement('div');submit.className='new-chat-submit';composer.append(submit);toolbar.append($('#dialog-submit'));submit.remove();
    const destination=$('#chat-destination').closest('label'),workspace=$('#peer-workspace').closest('label'),grid=document.createElement('div');grid.className='new-chat-grid';workspace.before(grid);grid.append(destination,workspace);
    const attachmentPicker=mountAttachmentPicker({key:attachmentKey,host:$('#peer-new-attachments'),textarea:$('#peer-prompt'),provider:()=>$('#peer-provider').value,mediaTypes:attachmentTypes.get(hostId),notify:ui.toast});
    if(state.capabilities?.includes('chat.file-references.v1'))mountFileReferenceDraft({key:attachmentKey,ownerId:hostId,host:$('#peer-new-attachments'),textarea:$('#peer-prompt'),notify:ui.toast});
    mountNewChatComposer(composer);
    let modelVersion=0;
    const selection=()=>({workspaceId:$('#peer-workspace').value,agentId:$('#peer-agent').value,includeDefaults:$('#peer-defaults').checked,selectedIds:[...all('[data-peer-source]:checked')].map(e=>e.dataset.peerSource).sort()});
    const contextFields=()=>({...selection(),...(draft.projectId?{projectId:draft.projectId}:{}),chatType:draft.chatType==='internet'?'internet':'chat',commandFolder:$('#peer-chat-cwd').value});
    const sourceList=root.querySelector('[data-peer-source-list]'),sourceDetails=root.querySelector('.peer-sources'),sourceFilter=$('#peer-source-filter');
    const knownEntries=new Map();
    const filterSources=()=>{const filter=sourceFilter.value.toLowerCase();for(const row of sourceList.children)row.hidden=!row.textContent.toLowerCase().includes(filter);};
    sourceFilter.oninput=filterSources;
    const paintSources=selected=>{
      const focused=document.activeElement?.dataset?.peerSource,top=sourceList.scrollTop;
      const {rows,agents}=renderChatSourceRows({context,selected,knownEntries});
      sourceList.innerHTML=rows;$('#peer-agent').innerHTML=agents;filterSources();sourceList.scrollTop=top;
      if(focused)sourceList.querySelector(`[data-peer-source="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});
    };
    paintSources({agentId:draft.form?.['peer-agent']??defaults.agentId,selectedIds:draft.peerSources||defaults.selectedIds||[]});
    const folders=({keepFolder=false,keepPreview=false}={})=>{
      const selected=selection(),w=context.workspaces.find(w=>w.id===selected.workspaceId),plan=contextPlan(context,selected),roots=[...new Set([...plan.roots,...plan.entries.flatMap(entry=>entry.roots||[])])].filter(Boolean);
      const cwd=$('#peer-chat-cwd'),previous=cwd.value;
      if(!keepFolder){cwd.innerHTML=[...new Set([w?.cwd,...(w?.additionalDirectories||[])].filter(Boolean))].map(p=>option(p,p,'')).join('');cwd.value=[...cwd.options].some(o=>o.value===previous)?previous:w?.cwd||'';}
      $('#peer-folders').textContent='Starting folder: '+(cwd.value||w?.path||'')+'\nFolder access on '+hostLabel(hostId)+':\n'+roots.join('\n')+'\nWill load: '+plan.entries.length+' sources. Workspace/default sources can add their configured folders; only selected sources does not remove universal folder access.';
      const preview=$('#peer-context-preview');
      if(!keepPreview){preview.textContent='';preview.hidden=true;}
      else if(!preview.hidden){const top=preview.scrollTop;preview.textContent=JSON.stringify(plan,null,2);preview.scrollTop=top;}
      root.querySelector('.peer-source-folder-list').innerHTML=sourceFolderList(context,w);
    };
    folders();
    for(const element of all('#peer-agent,#peer-defaults,#peer-chat-cwd'))element.addEventListener('change',()=>folders({keepFolder:true}));
    sourceList.addEventListener('change',event=>{
      const input=event.target;
      if(!input.checked&&input.hasAttribute('data-unavailable'))input.disabled=true;
      folders({keepFolder:true});
    });
    let status,statusProvider;
    // Shared composer controls render effort/context/speed exactly like local chats and
    // hide choices the remote model does not offer; this only gates Start.
    const ready=()=>!!statusProvider&&statusProvider===$('#peer-provider').value&&(!providerUsesModel(statusProvider)||status?.models?.some(m=>m.id===$('#peer-model').value));
    const attemptStore=pairedChatStartAttempt(hostId,surface?.tab.id);
    let attempt=attemptStore.read(),submitting=false,checking=false,recovery,sendCompleted=false;
    const checkButton=document.createElement('button');checkButton.type='button';checkButton.dataset.checkStart='';checkButton.textContent='Check Send status';checkButton.hidden=true;
    const receiptStatus=document.createElement('p');receiptStatus.className='note new-chat-start-status';receiptStatus.setAttribute('role','status');receiptStatus.setAttribute('aria-atomic','true');receiptStatus.hidden=true;
    $('#dialog-submit').before(checkButton);composer.append(receiptStatus);
    function pendingSend(message){receiptStatus.textContent=message;receiptStatus.hidden=!message;}
    const controls=()=>{
      if(!alive())return;
      const unknown=attempt?.phase==='unknown',locked=!!draft.lockedWorkspace||submitting||!!attempt;
      $('#chat-destination').disabled=locked;$('#peer-workspace').disabled=locked;
      $('#peer-prompt').readOnly=unknown;
      checkButton.hidden=!unknown;checkButton.disabled=submitting||checking;
      const send=$('#dialog-submit');
      send.disabled=sendCompleted||submitting||checking||!!recovery?.blocking||(!unknown&&!ready())||attempt?.phase==='context-stale';
      const label=unknown?'Retry original Send':'Send message';send.dataset.composerLabel=label;send.setAttribute('aria-label',label);send.title=label;
    };
    const modelRoot=()=>root.querySelector('[data-model-picker="'+modelId+'"]');
    const applyCatalog=selected=>{
      const select=$('#peer-model');select.dataset.provider=statusProvider;select.dataset.selected=selected||'';select.value=selected||'';
      // Restore saved options for the default provider/model before the shared update.
      const saved=statusProvider===defaults.provider&&selected===defaults.model?defaults:{};
      for(const [key,suffix,empty] of [['reasoningEffort','effort',''],['contextTier','context','default'],['serviceTier','speed','']]){const input=document.getElementById(modelId+'-'+suffix);if(input){input.innerHTML=option(saved[key]||empty,saved[key]||empty,saved[key]||empty);input.value=saved[key]||empty;}}
      applyOwnerModelCatalog(modelId,status);
      const shared=select.onchange;select.onchange=()=>{shared?.();controls();};controls();
    };
    const catalog=async(force=false)=>{const version=++modelVersion,provider=$('#peer-provider').value;const selected=force&&statusProvider===provider?$('#peer-model').value:draft.form?.['peer-provider']===provider?draft.form['peer-model']:provider===defaults.provider?defaults.model:'';status=null;statusProvider=null;$('#dialog-submit').disabled=true;$('#peer-model').innerHTML='';$('#peer-model').dataset.modelOwner='remote';$('#peer-model').closest('label').hidden=!providerUsesModel(provider);if(modelRoot())modelRoot().hidden=!providerUsesModel(provider);$('#peer-refresh-models').hidden=true;
      if(!providerUsesModel(provider)){statusProvider=provider;controls();return;}try{const result=await request(hostId,'provider.status',{provider,force});if(!alive()||version!==modelVersion)return;if(result.available===false||result.error)throw new Error(result.error||'This provider is unavailable on the selected computer.');status={...result,models:modelsForInferenceChoice(result.models||[],routeChoice).filter(model=>model.policy?.state!=='disabled')};statusProvider=provider;applyCatalog(status.models.some(model=>model.id===selected)?selected:'');surface?.restore({modelsOnly:true});surface?.capture();}catch(error){if(alive())ui.toast(error.message);}};
    const providerInput=$('#peer-provider'),routeInput=document.createElement('select');
    routeInput.id=surface?prefix+'-peer-provider-route':'peer-provider-route';routeInput.setAttribute('aria-label','Provider');
    const routeChoices=inferenceProviderChoices(statuses, {ownerLabel:hostLabel(hostId),ownerId:hostId,selected:draft.form?.['peer-provider-route']||draft.form?.['peer-provider']||defaults.provider||'',preferences:state.providerPicker});
    routeInput.innerHTML='<option value="">'+(routeChoices.length?'Select provider first':'No providers shown')+'</option>'+routeChoices.map(choice=>option(choice.id,choice.label+(choice.available?'':' · unavailable'),'')).join('');
    routeInput.title=routeChoices.length?'':emptyProviderPicker;
    const providerField=providerInput.closest('.model-field,label');providerInput.hidden=true;providerInput.after(routeInput);root.append(providerInput);if(providerField)providerField.hidden=false;let routeChoice;
    const applyRoute=()=>{routeChoice=routeChoices.find(choice=>choice.id===routeInput.value);providerInput.value=routeChoice?.provider||'';};
    routeInput.value=draft.form?.['peer-provider-route']||routeChoices.find(choice=>choice.provider===(draft.form?.['peer-provider']||providerInput.value))?.id||'';applyRoute();
    routeInput.onchange=()=>{applyRoute();providerInput.dispatchEvent(new Event('change',{bubbles:true}));};
    $('#peer-provider').onchange=()=>{if(routeChoice?.provider!==providerInput.value)routeChoice=routeChoices.find(choice=>choice.provider===providerInput.value);attachmentPicker.refresh();catalog(true);};$('#peer-refresh-models').onclick=()=>catalog(true);
    $('#peer-preview').onclick=async()=>{try{const result=await request(hostId,'context.preview',selection());if(alive()){const box=$('#peer-context-preview');box.textContent=JSON.stringify(result,null,2);box.hidden=false;}}catch(error){ui.toast(error.message);}};
    const storeAttempt=value=>{attempt=attemptStore.save(value);controls();};
    const supportsRecovery=async()=>{
      if(hostCapabilities.get(hostId)?.includes('chat.context.refresh.v1'))return true;
      const {state}=await request(hostId,'sync',{cursor:''});
      hostCapabilities.set(hostId,state?.capabilities||[]);
      return hostCapabilities.get(hostId).includes('chat.context.refresh.v1');
    };
    const finishSend=async(runId,original)=>{
      if(sendCompleted)return;
      sendCompleted=true;storeAttempt(null);clearAttachments(attachmentKey);clearFileReferences(attachmentKey);
      if(!alive())return;
      if(alive()&&!surface)$('#dialog').close();
      if(draft.onCreated)await draft.onCreated(runId,original.args.name,hostId);
      else await openPeerRun(hostId,runId,original.args.name,original.args.workspaceId);
    };
    const handleReceipt=async(receipt,original,{notify=true}={})=>{
      if(attempt?.id!==original.id)return true;
      if(receipt.status==='created'&&receipt.runId){await finishSend(receipt.runId,original);return true;}
      if(receipt.status==='context-stale'){
        storeAttempt({...original,phase:'context-stale',problem:{sourceId:receipt.sourceId,sourceName:receipt.sourceName}});
        pendingSend('');recovery.warn(attempt.problem,{notify});return true;
      }
      if(receipt.status==='rejected'){
        storeAttempt(null);pendingSend(receipt.message||'The owning computer rejected this Send. Review the draft and try again.');
        return true;
      }
      return false;
    };
    const checkReceipt=async original=>await supportsRecovery()?request(hostId,'chat.start.status',{requestId:original.id}):{status:'unknown'};
    const unknownSend=message=>pendingSend((message?message+' ':'')+'The original Send is still unresolved. Check its status or retry the original Send.');
    checkButton.onclick=async()=>{
      if(!attempt||checking||submitting||!alive())return;
      const original=attempt;checking=true;pendingSend('Checking the original Send…');controls();
      try{if(!await handleReceipt(await checkReceipt(original),original))unknownSend();}
      catch(error){unknownSend(error.message);}
      finally{checking=false;controls();}
    };
    recovery=mountNewChatContext({
      composer,surface,ownerId:hostId,alive,active:()=>surface?.active()??alive(),selection:contextFields,picker:()=>sourceDetails,toast:ui.toast,changed:controls,
      refresh:async args=>{
        if(!await supportsRecovery())throw Error('This computer needs a Proteus update before it can refresh New Chat context.');
        const original=attempt;
        const result=await request(hostId,'chat.context.refresh',{...args,...(original?{previousStartId:original.id}:{})});
        if(original&&attempt?.id===original.id){
          const receipt=result.previousStart;
          if(receipt?.status==='created'&&receipt.runId){await finishSend(receipt.runId,original);return {handled:true};}
          if(receipt?.status==='context-stale'&&result.refreshed===true)storeAttempt(null);
          else if(receipt?.status==='context-stale'&&original.phase!=='context-stale')storeAttempt({...original,phase:'context-stale',problem:receipt});
          else if(receipt?.status==='rejected'){storeAttempt(null);pendingSend(receipt.message||'The original Send was rejected.');}
          else if(original.phase==='context-stale')return {...result,refreshed:false,issues:[...(result.issues||[]),{code:'CONTEXT_SCOPE_CHANGED',message:'The owning computer could not confirm that the original Send was rejected before chat creation.'}]};
          if(!attempt||attempt.phase==='context-stale')pendingSend('');
        }
        return result;
      },
      accept:result=>{
        if(!result.catalog)return;
        const selected=selection(),main=root.closest('#main'),top=main?.scrollTop;
        context=result.catalog;paintSources(selected);folders({keepFolder:true,keepPreview:true});surface?.capture();
        if(main)main.scrollTop=top;
      }
    });
    const refreshPicker=sourceDetails.querySelector('[data-refresh-picker]');
    refreshPicker.addEventListener('mousedown',event=>event.preventDefault());
    refreshPicker.onclick=()=>{if(!submitting&&!checking)void recovery.run();};
    $('#peer-workspace').onchange=()=>{recovery.scopeChanged();folders();};
    let workspaceLoad=0;
    if(state.capabilities?.includes('workspaces.v1'))$('#peer-workspace').addEventListener('change',async()=>{
      const id=$('#peer-workspace').value,version=++workspaceLoad;
      try{
        const next=await request(hostId,'context.get',{workspaceId:id});
        if(!alive()||version!==workspaceLoad||id!==$('#peer-workspace').value)return;
        const selected=selection();
        context=next;paintSources(selected);folders({keepFolder:true});surface?.capture();
      }catch(error){if(alive()&&version===workspaceLoad)ui.toast(error.message);}
    });
    $('#dialog-submit').onclick=async()=>{
      if(!alive()||sendCompleted||submitting||checking||recovery.blocking||$('#dialog-submit').disabled)return;
      const previous=attempt;submitting=true;pendingSend('');controls();
      try{
        if(!previous){
          if(!ready())throw Error('Choose an available model for this provider.');
          const prompt=$('#peer-prompt').value;
          if(!prompt.trim()&&!selectedAttachments(attachmentKey).length&&!draftFileReferences(attachmentKey).length)throw Error('Enter a message.');
          const providerId=$('#peer-provider').value;
          const args={...(surface?.tab?ui.sharedSetupArgs?.(surface.tab):{}),...contextFields(),name:$('#peer-chat-title').value,prompt,provider:providerId,...(providerUsesModel(providerId)?{model:$('#peer-model').value,...modelSelection(modelId)}:{model:''}),inputOrigin:{client:'remote-desktop',windowId:window.desktop?.windowId||'main'}};
          await draft.beforeStart?.();
          const references=await confirmFileReferenceSend(attachmentKey,hostId,'The new chat on '+hostLabel(hostId));
          const delivery=await prepareAttachments({key:attachmentKey,providerId,destination:hostLabel(hostId)+' · new chat',draftId:crypto.randomUUID(),messageId:crypto.randomUUID(),mediaTypes:attachmentTypes.get(hostId)||{},send:(action,payload)=>mutate(hostId,'chat.attachments.'+action,payload)});
          await draft.beforeStart?.();
          storeAttempt({id:crypto.randomUUID(),issuedAt:new Date().toISOString(),phase:'unknown',args:{...args,...references,...delivery}});
        }else await draft.beforeStart?.();
        const original=attempt;
        let result;
        try{result=await request(hostId,'chat.start',original.args,{id:original.id,issuedAt:original.issuedAt});}
        catch(error){
          const problem=changedChatSource(error);
          if(problem){await handleReceipt({status:'context-stale',...problem},original);return;}
          if(!previous&&/This request was not sent/i.test(error.message)){storeAttempt(null);throw error;}
          try{if(await handleReceipt(await checkReceipt(original),original))return;}catch{}
          unknownSend(error.message);return;
        }
        await finishSend(result.runId,original);
      }catch(error){ui.toast(error.message);if(attempt?.phase==='unknown')unknownSend();}
      finally{submitting=false;controls();}
    };
    surface?.restore();folders();surface?.restore();applyRoute();surface?.ready();surface?.resume(controls);
    if(attempt?.phase==='context-stale'&&!recovery.blocking)recovery.warn(attempt.problem||{},{notify:false});
    if(attempt?.phase==='unknown')unknownSend();
    $('#peer-prompt').dataset.chatSetupPrompt='';await catalog();
  })().catch(error=>{if(!alive())return;$('#peer-chat-fields').innerHTML=markup(`<p class="banner">${esc(error.message)} No local action was taken.</p><button id="peer-retry">Retry this computer</button>`);$('#peer-retry')?.addEventListener('click',()=>remoteChatDialog(hostId,localDialog,draft));});
}
export function mountMachineHistory(){const main=$('#main');main.insertAdjacentHTML('afterbegin','<div id="machine-history" class="machine-tabs" role="group" aria-label="Chat destination"></div>');main.insertAdjacentHTML('beforeend','<section id="peer-history"></section>');void renderMachineHistory();}
async function renderMachineHistory(){const bar=$('#machine-history');if(!bar)return;try{await loadPeers();if(!bar.isConnected)return;if(historyHost&&!peers.some(p=>p.hostId===historyHost&&!p.paused))historyHost='';bar.innerHTML=`<button data-machine="" aria-pressed="${!historyHost}">${esc(computerName(ui.state.data?.hostName))}</button>`+peers.filter(p=>!p.paused).map(p=>`<button data-machine="${esc(p.hostId)}" aria-pressed="${historyHost===p.hostId}">${esc(p.label)} · ${esc(p.status)}${p.unread?' · unread':''}</button>`).join('');bar.querySelectorAll('[data-machine]').forEach(button=>button.onclick=()=>{historyHost=button.dataset.machine;void renderMachineHistory();});const local=bar.parentElement.querySelector(':scope > .card');if(local)local.hidden=!!historyHost;const area=$('#peer-history');if(!historyHost){area.innerHTML='';return;}const hostId=historyHost;area.innerHTML=`<h2>${esc(hostLabel(hostId))}</h2><button id="peer-history-connect">${peers.find(p=>p.hostId===hostId)?.status==='online'?'Refresh history':'Connect and load history'}</button><div id="peer-history-rows"></div>`;$('#peer-history-connect').onclick=async()=>{try{await call({action:'connect',hostId});const result=await request(hostId,'sync',{cursor:cursors.get(hostId)||''});cursors.set(hostId,result.cursor);histories.set(hostId,result.state);await acknowledge(hostId);if(historyHost===hostId){paintHistory(hostId);}}catch(error){if(historyHost===hostId&&$('#peer-history-rows'))$('#peer-history-rows').textContent=error.message;}};if(peers.find(p=>p.hostId===hostId)?.status==='online')$('#peer-history-connect').click();else $('#peer-history-rows').textContent='Offline. Connect to request current history; cached rows are hidden.';}catch(error){if(bar.isConnected)bar.textContent='This computer · '+error.message;}}
function paintHistory(hostId){const area=$('#peer-history-rows');if(!area||hostId!==historyHost)return;const data=histories.get(hostId);area.innerHTML=(data?.runs||[]).map(run=>`<button class="peer-run-row" data-peer-run="${esc(run.id)}"><strong>${esc(run.title||'Chat')}</strong><span>${esc(run.status)}</span><small>${esc(ui.time(run.createdAt))}</small></button>`).join('')||'<p>No runs on this computer yet.</p>';area.querySelectorAll('[data-peer-run]').forEach(button=>button.onclick=()=>openPeerRun(hostId,button.dataset.peerRun,data.runs.find(r=>r.id===button.dataset.peerRun)?.title));if(data.runs.length<data.runCount){area.insertAdjacentHTML('beforeend','<button id="peer-more-runs">More runs</button>');$('#peer-more-runs').onclick=async()=>{try{const rows=await request(hostId,'runs.list',{offset:data.runs.length});data.runs.push(...rows);paintHistory(hostId);}catch(error){ui.toast(error.message);}};}}
let peerOpenGeneration=0;
async function openPeerRun(hostId,runId,title,workspaceId){
 const generation=++peerOpenGeneration,selected=ui.state.tab;
 try{const run=await request(hostId,'chat.get',{id:runId});if(generation!==peerOpenGeneration||ui.state.tab!==selected)return;
  const membership=Object.hasOwn(run,'workspaceId')?run.workspaceId:run.schedule?.context?.workspaceId;
  if(membership&&ui.openAssociatedChat){await ui.openAssociatedChat({...run,hostId,chatId:runId,local:false,workspaceId:membership,title:run.title||title});return;}
  ui.openTab({id:'peer:'+hostId+':'+runId,type:'remote-run',hostId,runId,label:(run.title||title||'Chat')+' · '+hostLabel(hostId)});
 }catch(error){ui.toast(error.message);}
}
export function openRemoteChat(hostId,runId,title,workspaceId){return openPeerRun(hostId,runId,title,workspaceId);}
export async function renameRemoteChat(hostId,id,title,expectedTitleRevision){const result=await mutate(hostId,'chat.rename',{id,title,expectedTitleRevision});const cached=olderPages.get(hostId+':'+id);if(cached)Object.assign(cached,result);return result;}
export async function renderRemoteRun(tab){if(ui.state.tab!==tab.id)return;const version=++runGeneration;const main=$('#main');const key=tab.hostId+':'+tab.runId;const focused=document.activeElement;const focus=focused?.dataset.key===key?focused.id:null,selectionStart=focused?.selectionStart,selectionEnd=focused?.selectionEnd;const sameConversation=main.dataset.peerRunKey===key&&!!$('#peer-conversation');const active=()=>ui.state.tab===tab.id&&main.dataset.peerRunKey===key;main.dataset.peerRunKey=key;main.classList.add('run-main','remote-run-main');
  const existing=$('#peer-followup');if(existing&&existing.dataset.key===key)drafts.set(key,existing.value);
  const existingAnswer=$('#peer-answer');if(existingAnswer?.dataset.key===key&&existingAnswer.dataset.requestId)drafts.set(key+':answer:'+existingAnswer.dataset.requestId,existingAnswer.value);
  if(!sameConversation)ui.replaceChatContent(`<div class="heading resource-heading chat-resource-heading"><div class="resource-heading-row"><button id="peer-run-location" type="button" class="subtle">${esc(hostLabel(tab.hostId))}</button><div id="peer-run-actions" class="actions resource-heading-actions"></div></div><div class="resource-heading-row"><div class="chat-title-line"><h1 id="peer-run-title">${esc(tab.label)}</h1><button id="peer-chat-rename" class="chat-rename" type="button" aria-label="Rename chat" title="Rename chat">✎</button></div><div id="peer-chat-content-size"></div></div><div class="resource-heading-row"><span class="resource-heading-details" id="peer-run-metadata"></span><div data-chat-draft-status></div></div></div><div id="peer-run-content" class="grid chat-grid"><p>Loading this computer…</p></div>`);ui.renderChatSubtabs?.();
  try{await loadPeers();if(!peers.some(p=>p.hostId===tab.hostId))throw new Error('This computer is no longer paired. Add a fresh pairing in Connections.');await call({action:'connect',hostId:tab.hostId,automatic:true});if(!attachmentTypes.has(tab.hostId)){const sync=await request(tab.hostId,'sync',{cursor:''});attachmentTypes.set(tab.hostId,sync.state?.attachmentMediaTypes||{});questionAttachmentTypes.set(tab.hostId,sync.state?.questionAttachmentMediaTypes||{});hostCapabilities.set(tab.hostId,sync.state?.capabilities||[]);hostContexts.set(tab.hostId,sync.state?.context||{});hostMcp.set(tab.hostId,!!sync.state?.mcpStatusProviders?.length);}const previous=olderPages.get(key),incoming=await request(tab.hostId,'chat.get',{id:tab.runId,watch:'summary',fieldDelta:'v1',...(previous?.historyCursor?{historyCursor:previous.historyCursor}:{})});if(!active()||version!==runGeneration)return;const merged=mergeChatHistory(previous,incoming),run=previous?Object.assign(previous,merged):merged;void ui.syncContentTabs?.();olderPages.delete(key);olderPages.set(key,run);viewResidency.retain('chat:peer:'+key,'chat','history',{active,dispose:()=>{olderPages.delete(key);forgetConversation('peer:'+key);}});await acknowledge(tab.hostId);if(!active()||version!==runGeneration)return;$('#peer-connection-status')?.remove();if(!run.storage&&hostCapabilities.get(tab.hostId)?.includes('chat.paths.v1'))run.storage=await request(tab.hostId,'chat.paths',{id:run.id});
    if(!active()||version!==runGeneration)return;
    tab.workspaceId=run.schedule?.context?.workspaceId||tab.workspaceId;
    const location=$('#peer-run-location');
    location.textContent=[run.workspaceName,run.projectName].filter(Boolean).join(' › ')||hostLabel(tab.hostId);
    location.disabled=!run.workspaceId;location.onclick=()=>void ui.openAssociatedChat({...run,hostId:tab.hostId,local:false});
    const lastMessage=lastChatMessageAt(run);
    const metadata=$('#peer-run-metadata');
    metadata.textContent=[run.createdAt?'Created '+ui.time(run.createdAt):'',lastMessage?'Last message '+ui.time(lastMessage):'',run.schedule?.provider,run.nextModelOptions?.model||run.schedule?.model].filter(Boolean).join(' · ');
    metadata.title=metadata.textContent;
    const pending=run.pending,answerDraftKey=key+':answer:'+(pending?.id||'');
    const signature=JSON.stringify([hostLabel(tab.hostId),run.status,run.chatControls,run.runtimeVerified,run.queueReason,run.pending,run.queuedMessages,run.archivedAt,run.chatType,run.title,run.permissionContext,run.permissionRevision,run.schedule,run.nextModelOptions,run.allowanceContinuation,run.allowanceStatus]);
    const mountConversation=()=>conversation($('#peer-conversation'),{...run,id:'peer:'+key,chatControls:{...run.chatControls,allowanceContinuation:run.chatControls?.allowanceContinuation===true}},{zoomControls:$('#peer-chat-content-size'),openFileReference:async referenceId=>openFileReference(await request(tab.hostId,'chat.file-reference',{id:run.id,referenceId}),folder=>ui.openReferenceFolder(tab,folder),ui.toast),agentPage:(agentId,before)=>request(tab.hostId,'chat.get',{id:run.id,agentId,...(before===undefined?{}:{beforeEvent:before}),watch:'none'}),questionAttachments:{providerId:run.schedule.provider,mediaTypes:questionAttachmentTypes.get(tab.hostId)||{},destination:hostLabel(tab.hostId)+' · '+run.title,chatId:run.id,send:(action,args)=>mutate(tab.hostId,'chat.attachments.'+action,args)},clearQuestion:(hostCapabilities.get(tab.hostId)||[]).includes('chat.questions.clear.v1')?async question=>{await mutate(tab.hostId,'chat.clear-question',{id:run.id,questionId:question.id});await renderRemoteRun(tab);}:undefined,answerQuestion:async(question,answer,messageId,delivery)=>{await mutate(tab.hostId,question.blocking?'chat.reply':'chat.answer-question',{id:run.id,answer,messageId,...delivery,...(question.blocking?{requestId:question.id}:{questionId:question.id})});await renderRemoteRun(tab);},notify:ui.toast,reviewScheduleAccess:(hostCapabilities.get(tab.hostId)||[]).includes('schedule.access.review.v1')?values=>mutate(tab.hostId,'schedule.access.review',{id:run.id,...values}):undefined,loadEarlier:async()=>{if(!active()||!run.earlier)return;const older=await request(tab.hostId,'chat.get',{id:run.id,watch:'summary',offset:run.eventCount-run.eventStart,beforeEvent:run.eventStart});if(!active())return;Object.assign(run,mergeChatHistory(run,older));olderPages.set(key,run);mountConversation();},time:ui.time,activityTime:value=>ui.time(value,undefined,true),copy:text=>window.desktop.copyText(text),link:source=>void openRemoteLink(tab.hostId,run,source),image:async source=>(await request(tab.hostId,'chat.image',{id:run.id,source})).dataURL,edit:entry=>reuseRemoteMessage(key,entry),...(run.chatControls?.recovery?{readAttachment:(hostCapabilities.get(tab.hostId)||[]).includes('chat.attachments.view.v1')?sha256=>readRemoteAttachment((method,args)=>request(tab.hostId,method,args),run.id,sha256):undefined,setAllowanceAuto:run.chatControls?.allowanceContinuation===true?async enabled=>{await mutate(tab.hostId,'chat.recover',{id:run.id,action:'allowance-auto',enabled});if(active())void renderRemoteRun(tab);}:undefined,recover:async(action,expectedFailureEventAt)=>{await recoverRemoteChat({run,action,expectedFailureEventAt,request:(method,args)=>request(tab.hostId,method,args),mutate:(method,args)=>mutate(tab.hostId,method,args)});await renderRemoteRun(tab);},notify:ui.toast}:{})});
    if(sameConversation&&main.dataset.peerControlSignature===signature){
      const usage=run.usage||{},details=$('#peer-run-details');
      for(const [attribute,value] of [['input',usage.inputTokens],['output',usage.outputTokens]]){
        const count=details?.querySelector('[data-usage-'+attribute+']');
        if(count)count.textContent=usage.observed&&Number.isFinite(value)?value.toLocaleString():'—';
      }
      const note=details?.querySelector('[data-usage-note]'),approvals=details?.querySelector('[data-auto-approvals]');
      if(note)note.textContent=usage.observed?'Observed provider usage.':'Provider usage unavailable.';
      if(approvals)approvals.textContent=run.automaticApprovals||0;
      const cost=details?.querySelector('[data-openrouter-cost]');if(cost)cost.textContent=openRouterCostText(run.openRouterCost,run.status);
      updateDeepSeekCosts(details,run);
      updateRunContext(details,run.contextUsage);
      mountConversation();return;
    }
    // Capture the latest local position immediately before replacing controls.
    if(sameConversation)ui.rememberView?.();
    main.dataset.peerControlSignature=signature;
    $('#peer-run-title').textContent=run.title||tab.label;tab.chatTitle=run.title;tab.titleRevision=run.titleRevision;tab.hostLabel=hostLabel(tab.hostId);tab.label=(run.title||tab.label)+' · '+tab.hostLabel;const lifecycle=$('#peer-run-actions');$('#peer-chat-rename').onclick=()=>ui.rename?.({chatId:run.id,title:run.title,titleRevision:run.titleRevision,hostId:tab.hostId});lifecycle.innerHTML=`<button id="peer-toggle-chat-details" type="button">Details</button>${run.chatType==='internet'?'<button id="peer-chat-promote" class="chat-secondary-action">Promote to User Chat</button>':''}<button id="peer-chat-move" class="chat-secondary-action">Move</button><button id="peer-chat-archive" class="chat-secondary-action">${run.archivedAt?'Unarchive':'Archive'}</button><button id="peer-chat-delete" class="chat-secondary-action danger">Delete</button>`;
    $('#peer-chat-promote')?.addEventListener('click',async()=>{try{await mutate(tab.hostId,'chat.promote',{id:run.id,expectedUpdatedAt:run.updatedAt});await renderRemoteRun(tab);}catch(error){ui.toast(error.message);}});
    $('#peer-toggle-chat-details').onclick=()=>main.classList.toggle('show-chat-details');
    $('#peer-chat-move').onclick=()=>void ui.moveChat({...run,hostId:tab.hostId,local:false}).catch(error=>ui.toast(error.message));
    $('#peer-chat-archive').onclick=async()=>{try{await mutate(tab.hostId,'chat.archive',{id:run.id,archived:!run.archivedAt,expectedUpdatedAt:run.updatedAt,expectedArchivedAt:run.archivedAt||null});await ui.refresh?.(true);if(active())void renderRemoteRun(tab);}catch(error){ui.toast(error.message);}};
    $('#peer-chat-delete').onclick=()=>ui.showDialog(`<h2>Delete ${esc(run.title)}?</h2><p>This removes only the Proteus chat record on ${esc(hostLabel(tab.hostId))}. Generated files and the provider's original session remain untouched. Independent browser and terminal tabs stay open. Running or queued work must finish or be stopped first.</p><button id="close-dialog">Cancel</button><button id="dialog-submit" class="danger">Delete chat</button>`,async()=>{await mutate(tab.hostId,'chat.delete',{id:run.id,expectedUpdatedAt:run.updatedAt,expectedArchivedAt:run.archivedAt||null});ui.onDeleted?.({chatId:run.id,hostId:tab.hostId,local:false});await ui.refresh?.(true);});
    const playbackFocus=document.activeElement?.closest('.message-actions')?{key:document.activeElement.closest('.message').dataset.key,action:document.activeElement.dataset.messageAction,seek:document.activeElement.hasAttribute('data-message-seek')}:null;
    $('#peer-run-content').innerHTML=`<section class="card chat-pane"><div class="note peer-status">${esc(run.status)} · ${esc(providerLabel(run.schedule?.provider||''))} · ${esc(run.schedule?.model||'Provider default')}</div><div id="peer-conversation"></div><section id="peer-pending" class="pending" ${pending?'':'hidden'}>${pending?`<h2>${pending.type==='permission'?'Approval needed':'Input requested'} on ${esc(hostLabel(tab.hostId))}</h2><pre>${esc(pending.question||JSON.stringify(pending.details||pending,null,2))}</pre>${pending.type==='permission'?`<button data-peer-answer="approve">${pending.details?.kind==='folder-access'?'Add folder to this chat':'Approve once'}</button><button data-peer-answer="deny">Deny</button>${run.permissionContext&&!run.permissionContext.scopedCommands&&hostCapabilities.get(tab.hostId)?.includes('chat.permissions.pending.v1')?`<button id="peer-pending-autoapprove" ${run.permissionContext.chatMode==='autopilot'?'disabled':''}>Auto-approve this chat and future continuations</button><p class="note">This chat only, using existing granted resources. Workspace settings stay unchanged. Mandatory approvals still require a decision.</p>`:''}<div class="permission-options">${(pending.permissionChoices||[]).map(choice=>`<button data-peer-answer="${esc(choice.value)}">${esc(choice.label)}</button>`).join('')}</div><p class="note">Saved workspace approvals also apply to other chats and schedules with the same configuration, until revoked.</p><p class="note">${esc(pending.permissionReason||'')}</p>`:`<label>Your answer<textarea id="peer-answer" data-key="${esc(key)}" data-request-id="${esc(pending.id)}"></textarea></label><div id="peer-question-attachments"></div><button id="peer-send-answer">Send answer</button>`}`:''}</section>${workingMessage(run)?`<p id="peer-working" class="note" role="status"><span class="spinner" aria-hidden="true"></span>${esc(workingMessage(run))}</p>`:''}${run.status==='queued'?`<p class="note" role="status">${esc(run.queueReason||'Preparing this chat…')}</p>`:''}<form id="peer-reply-form" class="composer"><label class="sr-only" for="peer-followup">Message to ${esc(hostLabel(tab.hostId))}</label><textarea id="peer-followup" data-key="${esc(key)}" rows="2" placeholder="Continue this conversation…">${esc(drafts.get(key)||'')}</textarea><div class="composer-footer"><div id="peer-run-attachments"></div><div id="peer-model-slot" class="composer-models"></div><div class="composer-actions">${['running','awaiting_input','queued'].includes(run.status)?'<button type="button" id="peer-steer" data-steer-mode="'+(run.schedule.provider==='claude'?'interrupt-and-continue':'steer')+'" '+(run.chatControls?.steering?'':'hidden ')+(run.status==='running'?'':'disabled')+'>Steer</button><button type="submit" class="primary" id="peer-send" data-mode="queue">Queue</button><button type="button" id="peer-cancel" class="danger">Stop</button>':'<button type="submit" class="primary" id="peer-send" data-mode="queue">Send ↑</button>'}</div></div>${(run.queuedMessages||[]).map(message=>`<div class="queued-message"><span>${esc(message.prompt)}</span>${run.status==='running'&&run.chatControls?.steering&&(!message.hasAttachments||message.canSteer)?`<button type="button" data-peer-steer-queued="${esc(message.id)}">Steer now</button>`:''}${hostCapabilities.get(tab.hostId)?.includes('chat.queue-edit.v1')?`<button type="button" data-peer-edit-queued="${esc(message.id)}">Edit</button>`:''}<button type="button" data-peer-unqueue="${esc(message.id)}">Remove</button></div>`).join('')}</form></section><div id="peer-run-details" class="stack chat-details">${renderRunDetails(run,{remote:true,desktopPreview:previewEnabled(ui.state)||hostCapabilities.get(tab.hostId)?.includes("chat.permissions.shared.v1"),permissionHTML:approvalDetails(run.permissionContext,{remote:true,prefix:"peer",desktopPreview:previewEnabled(ui.state)||hostCapabilities.get(tab.hostId)?.includes("chat.permissions.shared.v1"),workspaceName:run.context?.workspaceName}),mcp:hostMcp.get(tab.hostId),mcpID:"peer-mcp-connections",contextID:"peer-refresh-context"})}</div>`;
    $('#peer-conversation').dataset.linkCwd=run.schedule?.workspace?.cwd||'';
    const pickerKey='remote-run:'+key;mountAttachmentPicker({key:pickerKey,host:$('#peer-run-attachments'),textarea:$('#peer-followup'),provider:()=>run.schedule.provider,mediaTypes:attachmentTypes.get(tab.hostId)||{},notify:ui.toast});
    if(hostCapabilities.get(tab.hostId)?.includes('chat.file-references.v1'))mountFileReferenceDraft({key:pickerKey,ownerId:tab.hostId,host:$('#peer-run-attachments'),textarea:$('#peer-followup'),notify:ui.toast});
    const currentOptions={...run.schedule,...run.nextModelOptions},selectedOptions=nextModels.get(key)||currentOptions;
    const modelSlot=$('#peer-model-slot');
    const hasModel=providerUsesModel(run.schedule.provider);
    modelSlot.hidden=!hasModel;
    if(hasModel){
      const modelPanel=document.createElement('div');modelPanel.className='composer-models';modelPanel.innerHTML=`${modelPicker('peer-next-model',selectedOptions.model,run.schedule.provider,null)}${modelControls('peer-next-model',selectedOptions,true)}<button type="button" id="peer-refresh-models" class="subtle" aria-label="Refresh model choices" title="Refresh model choices">↻</button>`;
      modelSlot.append(modelPanel);
      const captured=run.modelCapabilities;
      applyOwnerModelCatalog('peer-next-model',captured?.controls&&captured.id===selectedOptions.model?{models:[captured]}:null);
      const modelNote=document.createElement('p');modelNote.id='peer-model-note';modelNote.className='note';modelNote.setAttribute('role','status');modelNote.hidden=true;$('#peer-reply-form').append(modelNote);
      let catalogGeneration=0;
      const loadCatalog=async(force=false)=>{const generation=++catalogGeneration;try{const catalog=await request(tab.hostId,'provider.status',{provider:run.schedule.provider,force});if(!active()||!modelPanel.isConnected||generation!==catalogGeneration)return;if(!catalog.models?.length)throw Error(catalog.error||'Model choices are unavailable. Current settings are preserved.');applyOwnerModelCatalog('peer-next-model',catalog);modelNote.hidden=true;}catch(error){if(active()&&modelPanel.isConnected&&generation===catalogGeneration){modelNote.hidden=false;modelNote.textContent=error.message;}}};void loadCatalog();$('#peer-refresh-models').onclick=()=>void loadCatalog(true);
      modelPanel.addEventListener('change',()=>{
        const choices={model:$('#peer-next-model').value,...modelSelection('peer-next-model')};
        const changed=Object.entries(choices).some(([field,value])=>value!==(currentOptions[field]||(field==='contextTier'?'default':'')));
        if(changed)nextModels.set(key,choices);
        else nextModels.delete(key);
      });
    }
    const sharedPermissions=hostCapabilities.get(tab.hostId)?.includes('chat.permissions.shared.v1');
    if(sharedPermissions||previewEnabled(ui.state)||pending?.details?.kind==='scoped-command'){
      if(pending?.type==='permission')$('#peer-pending').innerHTML=`<h2>Approval needed on ${esc(hostLabel(tab.hostId))}</h2>`+previewApprovalChoices(pending).replace('id="approve"','data-peer-answer="approve"').replace('id="deny"','data-peer-answer="deny"');
      bindPermissionSidebar(main,{run,request:payload=>mutate(tab.hostId,'chat.permissions',{...payload,id:run.id,scope:'chat'}),reply:(answer,requestId)=>mutate(tab.hostId,'chat.reply',{id:run.id,answer,requestId}),reload:()=>renderRemoteRun(tab),dialog:ui.showDialog,notify:ui.toast,openWorkspace:()=>{const workspaceId=run.context?.workspaceId||run.permissionContext?.workspaceId,workspace=hostContexts.get(tab.hostId)?.workspaces?.find(item=>item.id===workspaceId);if(!workspace){ui.toast('The original workspace is unavailable on its owner.');return;}ui.openWorkspace?.({...workspace,hostId:tab.hostId},'configuration');}});
    }
    if(run.permissionContext){const p=run.permissionContext;for(const [selector,mode] of [['#peer-chat-autoapprove','autopilot'],['#peer-chat-inherit','inherit'],['#peer-pending-autoapprove','autopilot']])if($(selector))$(selector).onclick=async()=>{const button=$(selector);button.disabled=true;try{await mutate(tab.hostId,'chat.permissions',{id:run.id,scope:'chat',mode,expectedContextId:p.id,expectedChatRevision:p.chatRevision,...(pending?.type==='permission'?{expectedRequestId:pending.id}:{})});void renderRemoteRun(tab);}catch(error){ui.toast(error.message);}finally{if(button.isConnected)button.disabled=mode==='autopilot'?p.chatMode==='autopilot':p.scopedCommands?p.chatMode==='inherit':p.chatMode!=='autopilot';}};}
    if(!sharedPermissions&&previewEnabled(ui.state)){
      const panel=main.querySelector('[data-preview-permissions]');
      if(panel){const note=document.createElement('p');note.className='note';note.textContent='Some permission controls require an update on the executing computer.';panel.append(note);
        panel.querySelectorAll('[data-preview-chat-mode="ask"],[data-preview-chat-mode="custom"],[data-preview-read-only],[data-preview-read-only-inherit],[data-preview-revoke-rule]').forEach(control=>{control.disabled=true;control.title='Update the executing computer to use this permission control.';});
        if(!hostCapabilities.get(tab.hostId)?.includes('chat.permissions.chat.v1'))panel.querySelectorAll('[data-preview-chat-mode]').forEach(control=>control.disabled=true);
        if(!hostCapabilities.get(tab.hostId)?.includes('chat.permissions.folders.v1'))panel.querySelector('[data-preview-add-folder]').disabled=true;
      }
    }
    bindActiveTimePreference(main,{run,command:payload=>mutate(tab.hostId,'chat.recover',{id:run.id,...payload}),reload:()=>renderRemoteRun(tab),notify:ui.toast});
    bindAllowancePreference(main,{run,command:payload=>mutate(tab.hostId,'chat.recover',{id:run.id,...payload}),reload:()=>renderRemoteRun(tab),notify:ui.toast});
    bindChatFolderTrust(main,{run,request:payload=>mutate(tab.hostId,'chat.permissions',{...payload,id:run.id,scope:'chat'}),refresh:()=>renderRemoteRun(tab),notify:ui.toast});
    const mount=mountConversation;mount();
    if(hostCapabilities.get(tab.hostId)?.includes('draft.text.v1'))bindSharedDraftText({input:$('#peer-followup'),identity:{kind:'reply',id:run.id,hostKey:tab.hostId},request:(action,args)=>request(tab.hostId,'draft.text.'+action,args),changed:text=>drafts.set(key,text)});
    ui.renderChatSubtabs?.();
    if(['failed','interrupted'].includes(run.status)&&run.attentionRequired===true)void mutate(tab.hostId,'chat.review',{id:run.id,expectedFailureEventAt:run.failureEventAt}).then(result=>{reconcileIndexedChat({...run,...result,hostId:tab.hostId,chatId:run.id,local:false});if(active())void ui.refresh?.();}).catch(error=>ui.toast(error.message));
    if(playbackFocus){const message=[...$('#peer-conversation').querySelectorAll('.message')].find(node=>node.dataset.key===playbackFocus.key);const control=message?.querySelector(playbackFocus.seek?'[data-message-seek]':'[data-message-action="'+playbackFocus.action+'"]');control?.focus({preventScroll:true});}
    $('#peer-followup').oninput=event=>drafts.set(key,event.target.value);const answerInput=$('#peer-answer');if(answerInput?.dataset.key===key&&answerInput.dataset.requestId===pending?.id){answerInput.value=drafts.get(answerDraftKey)||'';answerInput.oninput=event=>drafts.set(answerDraftKey,event.target.value);}if(['peer-followup','peer-answer'].includes(focus)&&$('#'+focus)?.dataset.key===key){$('#'+focus).focus({preventScroll:true});if(Number.isInteger(selectionStart))$('#'+focus).setSelectionRange(selectionStart,selectionEnd);}
    main.querySelectorAll('[data-peer-edit-queued]').forEach(button=>button.onclick=()=>{const message=run.queuedMessages.find(m=>m.id===button.dataset.peerEditQueued);ui.showDialog(`<h2>Edit queued message</h2><textarea id="peer-queued-edit" rows="5">${esc(message.prompt)}</textarea><div class="actions"><button id="close-dialog">Cancel</button><button id="dialog-submit" class="primary">Save queued message</button></div>`,async()=>{await mutate(tab.hostId,'chat.edit-queued',{id:run.id,messageId:message.id,prompt:$('#peer-queued-edit').value,expectedPrompt:message.prompt});await renderRemoteRun(tab);});});
    const refresh=()=>{if(active())void renderRemoteRun(tab);};
    for(const [attribute,method] of [['data-peer-steer-queued','chat.steer-queued'],['data-peer-unqueue','chat.remove-queued']])main.querySelectorAll('['+attribute+']').forEach(button=>button.onclick=async()=>{try{button.disabled=true;await mutate(tab.hostId,method,{id:run.id,messageId:button.getAttribute(attribute)});await renderRemoteRun(tab);}catch(error){ui.toast(error.message);}finally{button.disabled=false;}});
    $('#peer-steer')?.addEventListener('click',()=>{const send=$('#peer-send');send.dataset.mode='steer';$('#peer-reply-form').requestSubmit();send.dataset.mode='queue';});$('#peer-reply-form').onsubmit=async event=>{event.preventDefault();const form=event.target,button=form.querySelector('#peer-send');button.disabled=true;let draftSend;try{const composer=form.querySelector('#peer-followup'),prompt=composer.value;if(!prompt.trim()&&!selectedAttachments(pickerKey).length&&!draftFileReferences(pickerKey).length)throw new Error('Enter a message.');const modelOptions=hasModel?nextModels.get(key):undefined,mode=$('#peer-send').dataset.mode||'queue';if(mode==='steer'&&modelOptions)throw new Error('Steering keeps the current turn’s model. Choose Queue next to change it.');if(mode==='steer'&&selectedAttachments(pickerKey).some(item=>!run.chatControls?.steeringMediaTypes?.includes(item.file.type)))throw new Error('This owner cannot steer with these attachment types. Queue this message instead.');const messageId=crypto.randomUUID();draftSend=await holdSharedDraftSend(composer);if(mode==='steer'&&draftFileReferences(pickerKey).length)throw Error('Queue this message to share workspace references.');const references=await confirmFileReferenceSend(pickerKey,tab.hostId,run.title+' · '+hostLabel(tab.hostId));const delivery=selectedAttachments(pickerKey).length?await prepareAttachments({key:pickerKey,providerId:run.schedule.provider,destination:hostLabel(tab.hostId)+' · '+run.title,chatId:run.id,messageId,mediaTypes:attachmentTypes.get(tab.hostId)||{},send:(action,payload)=>mutate(tab.hostId,'chat.attachments.'+action,payload)}):null;await mutate(tab.hostId,'chat.send',{id:run.id,prompt,mode,messageId,draftRevision:draftSend.revision,...references,...(delivery||{}),...(modelOptions?{modelOptions}:{})});clearAttachments(pickerKey);clearFileReferences(pickerKey);if(drafts.get(key)===prompt)drafts.delete(key);if(nextModels.get(key)===modelOptions)nextModels.delete(key);if(active()&&$('#peer-followup')?.value===prompt)$('#peer-followup').value='';refresh();}catch(error){ui.toast(error.message);}finally{draftSend?.release();if(button.isConnected)button.disabled=false;}};
    const questionAttachments=mountQuestionAttachments({key:'question:'+answerDraftKey,host:$('#peer-question-attachments'),textarea:$('#peer-answer'),providerId:run.schedule.provider,mediaTypes:questionAttachmentTypes.get(tab.hostId)||{},destination:hostLabel(tab.hostId)+' · '+run.title,chatId:run.id,requestId:pending?.id,send:(action,args)=>mutate(tab.hostId,'chat.attachments.'+action,args),notify:ui.toast});
    let answering=false;const answer=async value=>{if(answering)return;answering=true;try{const delivery=pending.type==='permission'?{}:await questionAttachments.payload(value);await mutate(tab.hostId,'chat.reply',{id:run.id,requestId:pending.id,answer:value,...delivery});questionAttachments.clear();drafts.delete(answerDraftKey);if(active()&&$('#peer-answer')?.dataset.requestId===pending.id)$('#peer-answer').closest('.pending')?.remove();refresh();}catch(error){ui.toast(error.message);}finally{answering=false;}};
    document.querySelectorAll('[data-peer-answer]').forEach(button=>button.onclick=()=>answer(button.dataset.peerAnswer));$('#peer-send-answer')?.addEventListener('click',()=>answer($('#peer-answer').value));
    $('#peer-cancel')?.addEventListener('click',async()=>{try{await mutate(tab.hostId,'chat.cancel',{id:run.id});refresh();}catch(error){ui.toast(error.message);}});
    mountChatComposer($('#peer-reply-form'),{active:['running','awaiting_input','queued'].includes(run.status),models:$('#peer-model-slot')});
    bindRemotePaths($('#peer-run-details'),{copy:text=>window.desktop.copyText(text),notify:ui.toast});
    if(hostCapabilities.get(tab.hostId)?.includes('chat.paths.v1')){bindRemoteDetails($('#peer-run-details'),{run,autoRefreshSupported:hostCapabilities.get(tab.hostId)?.includes('context.auto-refresh.v1'),request:(method,args)=>request(tab.hostId,method,args),mutate:(method,args)=>mutate(tab.hostId,method,args),refresh:()=>renderRemoteRun(tab),notify:ui.toast,context:hostContexts.get(tab.hostId)||{}});}
    ui.restoreView?.();
  }catch(error){if(active()&&version===runGeneration){setConversationVerified('peer:'+key,false);$('#peer-working')?.remove();delete main.dataset.peerControlSignature;const area=$('#peer-run-content');let banner=$('#peer-connection-status');if(!banner){banner=document.createElement('p');banner.id='peer-connection-status';banner.className='banner';area.before(banner);}banner.textContent=String(error.message).replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')+' Your draft is preserved. ';const retry=document.createElement('button');retry.id='peer-run-retry';retry.textContent='Retry now';retry.onclick=()=>void call({action:'connect',hostId:tab.hostId}).then(()=>renderRemoteRun(tab)).catch(error=>ui.toast(error.message));banner.append(retry);}}
}
export async function renderDesktopDestinations(container,{access}={}){if(!window.desktop?.peers)return;const section=document.createElement('section');section.className='card desktop-destinations';container.append(section);if(access&&ui?.state.data)ui.state.data.computerAccess=access;if(access?.managed){section.innerHTML='<h2>Other desktop computers</h2><p class="note" data-outgoing-blocked>Outgoing computer access is blocked on this managed computer. Incoming management and originating task feedback remain available.</p>';return;}try{await loadPeers();if(!section.isConnected)return;section.innerHTML=`<h2>Other desktop computers</h2><p class="note">To connect to another computer: open Proteus there, go to Engine Room → Computer Connections, and choose Create pairing code. Paste that fresh code here. The relay website does not issue pairing codes, and you do not need to enable incoming access on this computer.</p><p class="note">Pair this desktop separately with each destination. Your new chats start with ${esc(computerName(ui.state.data?.hostName))} selected.</p><p class="note">The destination name comes from that computer’s Connections settings. This pairing lets you manage that computer; it does not let that computer see or control this one. Do not create a reverse pairing for task feedback.</p><div class="desktop-pair-form"><label>Pairing code from the other computer<textarea id="peer-code" rows="3" autocomplete="off" spellcheck="false"></textarea></label><button id="peer-pair">Pair desktop destination</button><p class="note" id="peer-pair-status" role="status"></p></div><div class="desktop-peer-list">${peers.map(peer=>`<div class="device-row"><div class="desktop-peer-summary"><strong>${esc(peer.label)}</strong><p>${computerPlatformLabel(peer)==='Computer'?'':esc(computerPlatformLabel(peer))+' · '}${esc(peer.status)}</p></div><div class="actions desktop-peer-actions">${peer.paused?'<button data-peer-resume="'+esc(peer.hostId)+'">Resume</button>':'<button data-peer-connect="'+esc(peer.hostId)+'">Connect</button><button data-peer-pause="'+esc(peer.hostId)+'">Pause here</button>'}<button data-peer-access="${esc(peer.hostId)}">Computer role…</button><button data-peer-remove="${esc(peer.hostId)}">Forget here</button></div></div>`).join('')}</div><p class="note">Forget removes this computer’s protected credentials. Revoke its device entry on the destination to invalidate that device key there.</p>`;
    const redraw=()=>{section.remove();void renderDesktopDestinations(container,{access});};
    mountComputerOrder(section,redraw);
    section.querySelectorAll('[data-peer-access]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{const hostId=button.dataset.peerAccess,value=await request(hostId,'computer.access.get',{});ui.showDialog(`<h2>Computer role · ${esc(hostLabel(hostId))}</h2>${computerAccessFields(value,{escape:esc,id:'peer-computer-managed'})}<button id="close-dialog">Cancel</button><button id="dialog-submit">Save computer role</button>`,async()=>{await mutate(hostId,'computer.access.update',{managed:document.querySelector('#peer-computer-managed').checked,expectedRevision:value.revision});ui.toast('Computer role saved on the destination.');});}catch(error){ui.toast(error.message);}finally{if(button.isConnected)button.disabled=false;}});section.querySelector('#peer-pair').onclick=async()=>{const button=section.querySelector('#peer-pair'),input=section.querySelector('#peer-code'),status=section.querySelector('#peer-pair-status'),code=input.value.trim();if(!code){status.textContent='Paste a fresh pairing code from Proteus on the other computer.';input.focus();return;}button.disabled=true;status.textContent='Pairing with the other computer…';try{await call({action:'pair',code,label:''});if(section.isConnected){input.value='';ui.toast('Computer paired.');redraw();}}catch(error){if(section.isConnected)status.textContent=String(error.message).replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/,'');}finally{if(button.isConnected)button.disabled=false;}};
    for(const action of ['pause','resume'])section.querySelectorAll('[data-peer-'+action+']').forEach(button=>button.onclick=async()=>{try{await call({action,hostId:button.getAttribute('data-peer-'+action)});redraw();}catch(error){ui.toast(error.message);}});
    section.querySelectorAll('[data-peer-connect]').forEach(button=>button.onclick=async()=>{try{await call({action:'connect',hostId:button.dataset.peerConnect});redraw();}catch(error){ui.toast(error.message);}});section.querySelectorAll('[data-peer-remove]').forEach(button=>button.onclick=async()=>{try{await call({action:'remove',hostId:button.dataset.peerRemove});redraw();}catch(error){ui.toast(error.message);}});
  }catch(error){section.textContent=error.message;}}

function mountComputerOrder(section,redraw){
  const list=section.querySelector('.desktop-peer-list');
  if(!list)return;
  const demo=ui.state.data.desktopPreview?.designDemo===true&&!peers.length;
  const settings=ui.state.data.settings;
  const computers=demo?orderedComputers(demoComputerDestinations,settings.preferences?.computerOrder):peers;
  const preference=document.createElement('section');
  preference.className='computer-order';
  preference.innerHTML='<h3>Computer order</h3><p class="note">Set the order for other computers in the sidebar, link picker and destination menus. Paired iPhones and iPads receive this order. This computer stays first here.</p>';
  list.before(preference);
  if(demo){
    preference.append(Object.assign(document.createElement('p'),{className:'note',textContent:'Demo computers'}));
    list.innerHTML=computers.map(peer=>`<div class="device-row"><strong>${esc(peer.label)}</strong><div class="actions desktop-peer-actions"></div></div>`).join('');
  }
  Array.from(list.children).forEach((row,index)=>{
    const actions=row.querySelector('.desktop-peer-actions'),peer=computers[index];
    if(computers.length<2)return;
    for(const [offset,label,arrow] of [[-1,'Move up','↑'],[1,'Move down','↓']]){
      const button=document.createElement('button');
      button.type='button';button.textContent=arrow;button.title=label+' '+peer.label;button.setAttribute('aria-label',button.title);
      button.disabled=!computers[index+offset];
      button.onclick=async()=>{
        Array.from(list.querySelectorAll('button')).forEach(control=>{control.disabled=true;});
        const ids=computers.map(peer=>peer.hostId);
        [ids[index],ids[index+offset]]=[ids[index+offset],ids[index]];
        try{
          const saved=await ui.api('/api/settings',{settings:{...settings,preferences:{...settings.preferences,computerOrder:ids}},expectedRevision:settings.revision});
          ui.state.data.settings=saved;
        }catch(error){ui.toast(error.message);}
        if(section.isConnected)redraw();
      };
      actions.prepend(button);
    }
  });
}

export async function mountRemoteSchedules(){
  if(!window.desktop?.peers)return;
  const main=$('#main'),section=document.createElement('section');section.id='remote-schedules';section.className='card';main.append(section);
  try{await loadPeers();if(!section.isConnected)return;if(!peers.length){section.remove();return;}
    section.innerHTML=`<h2>Schedules on another computer</h2><label>Destination<select id="schedule-destination"><option value="">Choose a computer</option>${peers.filter(peer=>!peer.paused).map(peer=>option(peer.hostId,peer.label+' · '+peer.status,'')).join('')}</select></label><div id="peer-schedules-list"></div>`;
    const load=async()=>{const hostId=$('#schedule-destination')?.value,area=$('#peer-schedules-list');if(!hostId){area.innerHTML='';return;}area.innerHTML='<p>Connecting to the selected computer…</p>';try{await call({action:'connect',hostId});const value=await request(hostId,'sync',{cursor:''});if(!area.isConnected||$('#schedule-destination').value!==hostId)return;const schedules=value.state?.schedules||[];area.innerHTML=schedules.map((s,i)=>`<div class="resource-row"><div><strong>${esc(s.name||s.id)}</strong><p class="note">${esc(s.cron)} · ${esc(s.timezone)} · ${s.enabled?'Enabled':'Paused'}</p></div><button data-remote-schedule="${i}">Open</button></div>`).join('')||'<p>No schedules on this computer.</p>';area.querySelectorAll('[data-remote-schedule]').forEach(button=>button.onclick=()=>editRemoteSchedule(hostId,schedules[Number(button.dataset.remoteSchedule)],load,value.state));}catch(error){if(area.isConnected)area.innerHTML=`<p class="banner">${esc(error.message)}</p>`;}};
    $('#schedule-destination').onchange=load;
  }catch(error){if(section.isConnected)section.textContent=error.message;}
}
function editRemoteSchedule(hostId,s,reload,hostState={}){
  const owned=!!s.source?.manifest;let availableScheduleModels=null;
  ui.showDialog(`<h2>${esc(s.name)} · ${esc(hostLabel(hostId))}</h2><p class="note">${owned?'Repository-owned schedule. Edit its source manifest on this computer.':'Changes are saved on this computer with revision protection.'}</p><label>Name<input id="peer-schedule-name" value="${esc(s.name)}" ${owned?'disabled':''}></label><div class="row"><label>Cron<input id="peer-schedule-cron" value="${esc(s.cron)}" ${owned?'disabled':''}></label><label>Time zone<input id="peer-schedule-timezone" value="${esc(s.timezone)}" ${owned?'disabled':''}></label></div><div class="row"><label>Provider<select id="peer-schedule-provider" ${owned?'disabled':''}>${[...new Set([s.provider,...Object.keys(hostState.providerStatuses||{})])].filter(Boolean).map(id=>option(id,providerLabel(id),s.provider)).join('')}</select></label><label>Model<select id="peer-schedule-model" ${owned?'disabled':''}>${option(s.model||'',s.model||'Provider default',s.model||'')}</select></label></div><div id="peer-schedule-controls" class="row"></div><p id="peer-schedule-catalog" class="note"></p><label>After missed runs<select id="peer-schedule-misfire" ${owned?'disabled':''}>${option('skip','Wait for next time',s.misfire)}${option('coalesce','Catch up once',s.misfire)}</select></label><details><summary>Workspace context on ${esc(hostLabel(hostId))}</summary><label>Workspace<select id="peer-schedule-workspace" ${owned?'disabled':''}>${(hostState.context?.workspaces||[]).map(w=>option(w.id,w.name||w.label||w.id,s.contextSelection?.workspaceId||hostState.context?.defaultWorkspaceId)).join('')}</select></label><label class="checkbox-row"><input id="peer-schedule-defaults" type="checkbox" ${s.contextSelection?.includeDefaults!==false?'checked':''} ${owned?'disabled':''}>Include workspace defaults</label>${(hostState.context?.entries||[]).filter(e=>e.kind!=='agent').map(e=>`<label class="checkbox-row"><input type="checkbox" data-peer-schedule-source="${esc(e.id)}" ${s.contextSelection?.selectedIds?.includes(e.id)?'checked':''} ${owned||e.mode==='disabled'||e.missing?'disabled':''}>${esc(e.name)} · ${esc(e.kind)}</label>`).join('')}</details><label>Instructions<textarea id="peer-schedule-prompt" rows="5" ${owned?'disabled':''}>${esc(s.prompt)}</textarea></label><label class="checkbox-row"><input id="peer-schedule-enabled" type="checkbox" ${s.enabled?'checked':''} ${owned?'disabled':''}>Enabled</label><label class="checkbox-row"><input id="peer-schedule-notify" type="checkbox" ${s.notifications?.onCompletion?'checked':''} ${owned?'disabled':''}>Notify on completion</label>${!owned&&hostState.capabilities?.includes('context.auto-refresh.v1')?`<label class="checkbox-row"><input id="peer-schedule-auto-source-refresh" type="checkbox" ${s.autoRefreshSources?'checked':''}> Refresh instruction and skill edits automatically</label>`:''}<button id="peer-schedule-preview">Preview upcoming times</button><p id="peer-schedule-times" class="note"></p><div class="actions"><button id="close-dialog">Close</button><button id="peer-schedule-run">Run on ${esc(hostLabel(hostId))}</button>${!owned&&s.provider!=='local-process'&&hostState.capabilities?.includes('schedule.delete.v1')?'<button id="peer-schedule-delete" class="danger">Delete schedule</button>':''}${owned?'':'<button id="dialog-submit">Save changes</button>'}</div><div data-peer-schedule-error aria-live="polite"></div>`,()=>{});
  const submitButton = $('#dialog-submit');
  const saveArea = document.querySelector('[data-peer-schedule-error]');
  function readDraft() {
    if ($('#peer-schedule-provider').value !== s.provider && !availableScheduleModels?.some(model => model.id === $('#peer-schedule-model').value)) {
      throw Error('Choose an available model for the selected provider.');
    }
    const sourceInputs = [...document.querySelectorAll('[data-peer-schedule-source]')];
    const selectedIds = new Set(s.contextSelection?.selectedIds || []);
    for (const input of sourceInputs) {
      if (input.disabled) continue;
      if (input.checked) selectedIds.add(input.dataset.peerScheduleSource);
      else selectedIds.delete(input.dataset.peerScheduleSource);
    }
    const workspaceId = $('#peer-schedule-workspace').value;
    const contextSelection = {
      ...s.contextSelection,
      ...(workspaceId ? {workspaceId} : {}),
      includeDefaults: $('#peer-schedule-defaults').checked,
      selectedIds: [...selectedIds],
    };
    return {
      provider: $('#peer-schedule-provider').value,
      model: $('#peer-schedule-model').value,
      ...Object.fromEntries(['reasoningEffort','contextTier','serviceTier']
        .filter(key => $('#peer-schedule-'+key)).map(key => [key,$('#peer-schedule-'+key).value])),
      misfire: $('#peer-schedule-misfire').value,
      contextSelection,
      name: $('#peer-schedule-name').value,
      cron: $('#peer-schedule-cron').value,
      timezone: $('#peer-schedule-timezone').value,
      prompt: $('#peer-schedule-prompt').value,
      enabled: $('#peer-schedule-enabled').checked,
      ...($('#peer-schedule-auto-source-refresh')?{autoRefreshSources:$('#peer-schedule-auto-source-refresh').checked}:{}),
      notifications: {...s.notifications,onCompletion:$('#peer-schedule-notify').checked},
    };
  }
  let saving = false;
  async function submitSchedule(newest = s, reviewedDraft, refresh = false) {
    if (saving || !saveArea.isConnected) return;
    saving = true;
    submitButton.disabled = true;
    saveArea.textContent = refresh ? 'Refreshing context and saving…' : 'Saving on the owning computer…';
    try {
      const changes = reviewedDraft || readDraft();
      if (refresh) await mutate(hostId,'context.refresh',{workspaceId:changes.contextSelection?.workspaceId});
      if (!saveArea.isConnected) return;
      await mutate(hostId,'schedule.save',{id:s.id,expectedRevision:newest.revision,changes});
      if (saveArea.isConnected) $('#dialog').close();
      void reload();
      ui.toast('Schedule saved.');
    } catch(error) {
      if (!saveArea.isConnected) return;
      saveArea.textContent = error.message;
      if (/Instructions changed\. Refresh context before starting:/i.test(error.message)) {
        // The owner settled this rejection before saving. A reviewed retry needs a new operation.
        operations.delete(hostId+':schedule.save:'+s.id);
        const retry = document.createElement('button');
        retry.textContent = 'Refresh context and save';
        retry.onclick = () => void submitSchedule(newest,reviewedDraft,true);
        saveArea.append(' ',retry);
      } else if (/schedule changed|reload before saving/i.test(error.message)) {
        const review = document.createElement('button');
        review.textContent = 'Review conflicts';
        review.onclick = () => void reviewScheduleChanges(review);
        saveArea.append(' ',review);
      }
    } finally {
      saving = false;
      submitButton.disabled = false;
    }
  }
  async function reviewScheduleChanges(button) {
    button.disabled = true;
    submitButton.disabled = true;
    const details = document.createElement('p');
    details.textContent = 'Fetching the latest schedule…';
    saveArea.append(details);
    try {
      const value = await request(hostId,'sync',{cursor:''});
      if (!saveArea.isConnected) return;
      const newest = value.state?.schedules?.find(item => item.id === s.id);
      if (!newest || newest.source?.manifest) throw Error('The saved schedule is no longer editable here.');
      const draft = readDraft();
      const project = source => Object.fromEntries(Object.keys(draft).map(key => [key,source[key]]));
      const base = project(s), latest = project(newest);
      const {conflicts} = rebaseSchedule(base,draft,latest);
      if (!conflicts.length) {
        await submitSchedule(newest,rebaseSchedule(base,draft,latest).value);
        return;
      }
      const review = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = 'Review concurrent schedule edits';
      review.append(legend);
      const choices = {};
      for (const conflict of conflicts) {
        const field = document.createElement('label');
        field.textContent = conflict.label;
        const choice = document.createElement('select');
        choice.required = true;
        choice.append(new Option('Choose a value',''));
        for (const [key,label] of [['draft','Keep draft'],['saved','Use saved']]) {
          const value = typeof conflict[key] === 'string' ? conflict[key] : JSON.stringify(conflict[key]) ?? 'Removed';
          choice.append(new Option(label+' · '+value,key));
        }
        choice.onchange = () => { choices[conflict.key] = choice.value; };
        field.append(choice);
        review.append(field);
      }
      const apply = document.createElement('button');
      apply.textContent = 'Apply choices and save';
      apply.onclick = () => {
        if ([...review.querySelectorAll('select')].some(choice => !choice.reportValidity())) return;
        let unchanged = false;
        try { unchanged = JSON.stringify(readDraft()) === JSON.stringify(draft); } catch {}
        if (!unchanged) {
          details.textContent = 'The draft changed during review. Review conflicts again.';
          button.disabled = false;
          saveArea.append(button,details);
          return;
        }
        void submitSchedule(newest,rebaseSchedule(base,draft,latest,choices).value);
      };
      review.append(apply);
      saveArea.replaceChildren(review);
      review.querySelector('select')?.focus();
    } catch(error) {
      details.textContent = error.message;
    } finally {
      button.disabled = false;
      submitButton.disabled = false;
    }
  }
  if (submitButton) submitButton.onclick = () => void submitSchedule();
  let catalogVersion=0;
  const catalog=async()=>{const version=++catalogVersion,provider=$('#peer-schedule-provider').value;availableScheduleModels=null;updateModelChoices($('#peer-schedule-model'),null,'');$('#peer-schedule-model').innerHTML=provider===s.provider?option(s.model||'',s.model||'Provider default',s.model||''):'<option value="">Choose a model</option>';$('#peer-schedule-controls').innerHTML='';try{const status=await request(hostId,'provider.status',{provider,force:false});if(version!==catalogVersion||!$('#peer-schedule-model'))return;const models=(status.models||[]).filter(model=>model.policy?.state!=='disabled');availableScheduleModels=models;if(!models.length){$('#peer-schedule-catalog').textContent=status.error||'Model metadata is unavailable on this computer. Existing settings are preserved.';return;}$('#peer-schedule-catalog').textContent='Model capabilities reported by '+hostLabel(hostId)+'.';$('#peer-schedule-model').innerHTML='<option value="" disabled>Choose a model</option>'+(provider===s.provider&&s.model&&!models.some(m=>m.id===s.model)?option(s.model,s.model+' · saved',s.model):'')+models.map(model=>option(model.id,model.name||model.id,provider===s.provider?s.model:'')).join('');$('#peer-schedule-model').value=provider===s.provider?s.model||'':'';$('#peer-schedule-model').dataset.provider=provider;if(provider==='openrouter')updateModelChoices($('#peer-schedule-model'),status,$('#peer-schedule-model').value,models);const controls=()=>{const model=models.find(m=>m.id===$('#peer-schedule-model').value);if(!model){$('#peer-schedule-controls').innerHTML='';return;}$('#peer-schedule-controls').innerHTML=[['reasoningEffort','Reasoning','reasoningEfforts'],['contextTier','Context','contextTiers'],['serviceTier','Speed','serviceTiers']].map(([key,label,field])=>`<label>${label}<select id="peer-schedule-${key}"><option value="">Provider default</option>${(model?.controls?.[field]||[]).map(v=>option(typeof v==='string'?v:v.id,typeof v==='string'?(model?.controls?.reasoningEffortLabels?.[v]||v):v.name||v.id,provider===s.provider&&model?.id===s.model?s[key]:'')).join('')}</select></label>`).join('');};$('#peer-schedule-model').onchange=controls;controls();}catch(error){if($('#peer-schedule-catalog'))$('#peer-schedule-catalog').textContent=error.message;}};
  if(!owned){$('#peer-schedule-provider').onchange=catalog;void catalog();}
  $('#peer-schedule-preview').onclick=async()=>{try{const value=await request(hostId,'schedule.preview',{cron:$('#peer-schedule-cron').value,timezone:$('#peer-schedule-timezone').value});if($('#peer-schedule-times'))$('#peer-schedule-times').textContent=(value.nextRuns||[]).map(date=>ui.time(date,$('#peer-schedule-timezone').value)).join('\n');}catch(error){ui.toast(error.message);}};
  const startButton = $('#peer-schedule-run');
  const startStatus = document.createElement('p');
  startStatus.className = 'note';
  startStatus.setAttribute('role', 'status');
  startButton.parentElement.before(startStatus);
  const deleteButton = $('#peer-schedule-delete');
  if (deleteButton) deleteButton.onclick = async () => {
    if (deleteButton.disabled) return;
    deleteButton.disabled = true;
    try {
      if (await confirmScheduleDeletion(s,hostId,hostLabel(hostId),args=>mutate(hostId,'schedule.delete',args))) {
        if (deleteButton.isConnected) $('#dialog').close();
        await reload();
      }
    } catch(error) { if(startStatus.isConnected)startStatus.textContent=error.message;else ui.toast(error.message); }
    finally { deleteButton.disabled = false; }
  };

  startButton.onclick = async () => {
    if (startButton.disabled) return;
    startButton.disabled = true;
    startStatus.textContent = 'Starting on ' + hostLabel(hostId) + '…';
    try {
      const value = await requestScheduleStart(s,hostId,args=>mutate(hostId,'schedule.run',args));
      if (startButton.isConnected) {
        $('#dialog').close();
        openPeerRun(hostId, value.runId, s.name);
      } else ui.toast('Schedule run recorded on ' + hostLabel(hostId) + '.');
    } catch (error) {
      if (startStatus.isConnected) startStatus.textContent = error.message;
      else ui.toast(error.message);
    } finally {
      startButton.disabled = false;
    }
  };
}

function reuseRemoteMessage(key,entry){const input=$('#peer-followup');if(!input)return;if((input.value.trim()&&input.value!==entry.text||selectedAttachments('remote-run:'+key).length)&&!confirm('Replace the current unsent draft with this message?'))return;input.value=entry.text||'';drafts.set(key,input.value);input.focus();const restored=restoreSentAttachments('remote-run:'+key,entry.data?.delivery?.id);if((entry.data?.attachments?.length||0)>restored)ui.toast('Text restored. Some files are no longer available here; reattach them before sending.');}
import {mountChatComposer,mountNewChatComposer} from '../../features/chats/chat-composer.js';
import {computerAccessFields} from './computer-access.js';
import {renderRunDetails,updateRunContext,updateDeepSeekCosts,approvalDetails,bindRemotePaths,bindRemoteDetails,bindChatFolderTrust} from '../../features/chats/chat-details.js';

let previewsBusy=false;
setInterval(async()=>{
 if(!ui||previewsBusy)return;const owner=remotePreviewOwner(ui.state.tabs,ui.state.tab);if(!owner)return;const parent=owner.run,displayParentId=owner.parentId;
 previewsBusy=true;try{await refreshChatPreviews({chatId:parent.runId,versionFor:id=>documentViews.get("document:"+parent.hostId+":"+parent.runId+":"+id),request:(method,args)=>request(parent.hostId,method,args),current:()=>ui.state.tabs.includes(parent),onPreview:async preview=>{
  const id='document:'+parent.hostId+':'+parent.runId+':'+preview.documentId,prior=documentViews.get(id);
  if(dismissedPreviews.has(id)||prior?.version===preview.version&&prior.stale===preview.stale)return;
  documentViews.set(id,{...preview,enabled:false});let tab=ui.state.tabs.find(tab=>tab.id===id);
  if(!tab){tab={id,type:'remote-document',parentId:displayParentId,hostId:parent.hostId,runId:parent.runId,documentId:preview.documentId,label:preview.title,mediaType:'text/html',preview:true,previewTabId:preview.tabId};ui.state.tabs.push(tab);}
  tab.label=preview.title+(preview.stale?' · Offline snapshot':'');ui.renderChatSubtabs?.();ui.saveWorkspace?.();if(ui.state.tab===id)await renderRemoteDocument(tab);
  else retainRemoteDocument(tab,documentViews.get(id));
 },onRemove:seen=>{ui.state.tabs=ui.state.tabs.filter(tab=>!tab.preview||tab.parentId!==displayParentId||tab.hostId!==parent.hostId||tab.runId!==parent.runId||seen.has(tab.documentId));ui.renderChatSubtabs?.();}});}catch{/* Existing viewing grants and offline behavior apply. */}finally{previewsBusy=false;}
},2500);
