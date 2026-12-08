import {mount as mountEditor} from './editor-runtime.js';
import {createFeatureWorkspaceTabs} from '../../shared/navigation/feature-workspace-tabs.js';
import {getInstantMessageDeviceId} from './delivery.js';
import {uploadMessageAttachment,readMessageAttachment,remainingAttachmentDays} from './attachments.js';
import {saveDraftAttachment,readDraftAttachment,removeDraftAttachment} from './draft-attachments.js';
import {openStoredAttachments,registerScreenshotAttachmentDestination} from '../chats/chat-attachments.js';
import {editMessageScratch,sanitizeScratchHTML} from './scratch-editor.js';
import {chooseMessageGIF,renderMessageGIF} from './giphy.js';
import {esc,inboxMarkup,conversationList,messageMarkup,composerMarkup} from './layout.js';
import {readMessageHistory} from './history.js';

export const instantMessagesIcon='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 4h16v12H9l-5 4z"/></svg>';

// Each mounted workspace is tied to the account session captured by its caller.
export function mountInstantMessages(host,{request,isCurrent,accountId,contentTabs,storageKey,single=false,initialConversation,onOpenRecord,onSelected,renderMarkdown,pickSources}={}) {
 const drafts=new Map(), attempts=new Map(), membershipAttempts=new Map(), tabs=new Map(), body=document.createElement('section');
 let selected='master',items=[],friends=[],disposed=false,thread=null,busy=false,error='',notice='',inviteUnconfirmed=false,groupAttempt=null,availability='automatic',giphyKey='';
 let expiryTimer=null,expiryUpdates=[],expiryDeadlines=[],inlineURLs=[],paneCleanup=[],refreshVisible=[];
 const scrollPositions=new Map();
 let inboxDraft={email:'',title:'',memberIds:[]};
 let inboxScroll=0;
 function captureInbox(){
  const inbox=body.querySelector('.im-inbox-scroll');
  if(!inbox)return;
  inboxScroll=inbox.scrollTop;
  const group=body.querySelector('[data-group]');
  inboxDraft={
   email:body.querySelector('[data-invite] [name=email]').value,
   title:group?.elements.namedItem('title')?.value||'',
   memberIds:group?new FormData(group).getAll('member'):[],
  };
 }
 let refreshGeneration=0;
 let focusedComposer=null;
 if(storageKey)try{const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');for(const [key,value] of Object.entries(saved.drafts||{}))if(typeof value?.text==='string')drafts.set(key,value);for(const [key,value] of Object.entries(saved.attempts||{}))if(typeof value?.id==='string'&&typeof value.body==='string')attempts.set(key,value);for(const [key,value] of Object.entries(saved.membershipAttempts||{}))if(typeof value==='string')membershipAttempts.set(key,value);if(saved.groupAttempt?.operationId)groupAttempt=saved.groupAttempt;}catch{}
 function persist(){if(!storageKey)return;localStorage.setItem(storageKey,JSON.stringify({drafts:Object.fromEntries(drafts),attempts:Object.fromEntries(attempts),membershipAttempts:Object.fromEntries(membershipAttempts),groupAttempt}));}
 const valid=()=>!disposed&&(isCurrent?.()??true);
 const conversationTitle=row=>row.title||(row.type==='self'?'Message yourself':(row.members||[]).filter(member=>member.accountId!==accountId&&member.membership==='active').map(member=>member.displayName).filter(Boolean).join(', ')||'Conversation');
 const call=async(command,input={})=>{if(!valid())throw Error('Life account changed. Reopen Instant Messages.');const result=await request(command,input);if(!valid())throw Error('Life account changed. Reopen Instant Messages.');return result;};
 async function membershipAction(command,input){const key=JSON.stringify([command,input.conversationId,input.accountId||'',input.inviteId||'']);let operationId=membershipAttempts.get(key);if(!operationId){operationId=crypto.randomUUID();membershipAttempts.set(key,operationId);}persist();const result=await call(command,{...input,operationId});membershipAttempts.delete(key);persist();return result;}
 async function reconcileMembership(){for(const [key,operationId] of membershipAttempts){try{const receipt=await call('operations.read',{operationId});if(receipt.applied){membershipAttempts.delete(key);persist();}}catch(error){if(error.status!==404)throw error;}}}
 function pause(){clearTimeout(expiryTimer);expiryTimer=null;}
 function resume(){pause();if(!valid()||!host.isConnected||document.visibilityState==='hidden')return;expiryUpdates.forEach(update=>update());if(!expiryDeadlines.length)return;const now=Date.now(),next=expiryDeadlines.map(deadline=>{const remaining=deadline-now;if(remaining<=0)return Infinity;const days=Math.ceil(remaining/86400000);return Math.max(1,remaining-(days-1)*86400000);});const delay=Math.min(...next);if(Number.isFinite(delay))expiryTimer=setTimeout(resume,Math.min(delay,2147483647));}
 const visibility=()=>document.visibilityState==='hidden'?pause():resume();document.addEventListener('visibilitychange',visibility);
 const delivery=event=>{const value=event.detail;if(!valid()||!host.isConnected||value?.accountId!==accountId||(selected!=='master'&&value.conversationId!==selected))return;if(selected==='master')void refresh();else for(const refreshPane of refreshVisible)void refreshPane();};
 window.addEventListener('proteus-im-delivery',delivery);
 const navigation=createFeatureWorkspaceTabs({title:'Inbox',label:'Instant Messages tabs',tabs:()=>[{id:'master',title:'Inbox'},...[...tabs.values()].map(row=>({id:row.id,title:row.title||'Conversation',closable:true}))],selected:()=>selected,select:show,close:id=>{tabs.delete(id);if(selected===id)show('master');else navigation.render();},resources:contentTabs});
 host.classList.add('im-workspace');host.replaceChildren(...(single?[body]:[navigation.bar,body]));
 function draft(key){
  if(!drafts.has(key))drafts.set(key,{text:'',mode:'live',attachments:[]});
  const value=drafts.get(key);value.attachments||=[];return value;
 }
 function show(id){if(!valid())return;selected=id;thread=null;error='';navigation.render();void refresh();}
 async function refresh(){
  if(!valid())return;
  const target=selected,parentId=thread,generation=++refreshGeneration;
  const current=()=>valid()&&selected===target&&thread===parentId&&refreshGeneration===generation;
  try{
   await reconcileMembership();
   const [catalog,people,settings,messages,replies]=await Promise.all([
    call('conversations.list'),call('friends.list'),call('settings.read'),
    target==='master'?null:readMessageHistory(call,{conversationId:target},current),
    parentId?readMessageHistory(call,{conversationId:target,parentId},current):null,
   ]);
   if(!current())return;
   let catalogItems=catalog.items||[];
   if(catalogItems.some(item=>item.membership==='pending')){
    const invitations=await call('invitations.list');
    if(!current())return;
    const names=new Map((invitations.groups||[]).map(group=>[group.inviteId,group.creatorName]));
    catalogItems=catalogItems.map(item=>({...item,inviter:names.get(item.inviteId)}));
   }
   items=catalogItems;friends=people.items||[];availability=settings.availability||'automatic';giphyKey=settings.giphyKey||'';
   if(messages&&tabs.has(target)){
    const tab=tabs.get(target),row=items.find(item=>item.id===target);
    if(row){Object.assign(tab,row,{title:conversationTitle(row)});onSelected?.(tab);}
    tab.messages=messages.items||[];
    if(replies){tab.replies||={};tab.replies[parentId]=replies.items||[];}
   }
   error='';
  }catch(e){if(!current())return;error=e.message;}
  draw();
 }
 function clearPanes(){
  pause();refreshVisible=[];paneCleanup.splice(0).forEach(cleanup=>cleanup());
  expiryUpdates=[];expiryDeadlines=[];inlineURLs.forEach(URL.revokeObjectURL);inlineURLs=[];
 }
 function open(row){row={...row,title:conversationTitle(row)};if(!single&&onOpenRecord){onOpenRecord(row);return;}tabs.set(row.id,{...tabs.get(row.id),...row});onSelected?.(row);show(row.id);}
 async function createSelf(){if(busy)return;busy=true;try{const row=await call('conversations.create',{type:'self'});open(row);}catch(e){error=e.message;draw();}finally{busy=false;}}
 function bindAvailability(){
  const menu=body.querySelector('[data-im-availability]');
  if(!menu)return;
  menu.onchange=async()=>{
   menu.disabled=true;
   try{
    const value=await call('settings.update',{availability:menu.value});
    availability=value.availability||'automatic';
    const current=body.querySelector('[data-im-availability]');
    if(current)current.value=availability;
   }catch(e){if(valid()){error=e.message;draw();}}
   finally{menu.disabled=false;}
  };
 }
 function draw({focusThread=false,focusParent=null}={}){
  if(!valid())return;
  const focused=document.activeElement;
  const focusedKey=focused?.closest('.im-pane')?.dataset.draftKey;
  const inboxFocus=focused?.closest('.im-inbox')?{name:focused.name,value:focused.value,refresh:focused.hasAttribute('data-refresh')}:null;
  captureInbox();
  clearPanes();
  if(selected==='master'){
   const accepted=friends.filter(row=>row.status==='accepted'),incoming=friends.filter(row=>row.status==='pending'&&row.direction==='incoming'),blocked=friends.filter(row=>row.status==='blocked');
   body.innerHTML=inboxMarkup({items,accepted,incoming,blocked,title:conversationTitle,availability,error,notice,inviteUnconfirmed});
   bindAvailability();
   const emailField=body.querySelector('[data-invite] [name=email]');
   emailField.value=inboxDraft.email;
   body.querySelector('.im-inbox-scroll').scrollTop=inboxScroll;
   if(inboxFocus?.name==='email')emailField.focus({preventScroll:true});
   if(inboxFocus?.refresh)body.querySelector('[data-refresh]').focus({preventScroll:true});
   body.querySelector('[data-refresh]').onclick=refresh;body.querySelector('[data-self]').onclick=createSelf;body.querySelectorAll('[data-open]').forEach(button=>button.onclick=()=>open(items.find(row=>row.id===button.dataset.open)));
   const perform=async(command,input,after)=>{if(busy)return;busy=true;try{const result=await call(command,input);if(after)await after(result);else await refresh();}catch(e){error=e.message;draw();}finally{busy=false;}};
   body.querySelectorAll('[data-direct]').forEach(button=>button.onclick=()=>void perform('conversations.create',{type:'direct',memberIds:[button.dataset.direct]},open));
   body.querySelectorAll('[data-accept-friend]').forEach(button=>button.onclick=()=>void perform('friends.accept',{id:button.dataset.acceptFriend}));
   for(const action of ['decline','remove','block','unblock'])body.querySelectorAll('[data-'+action+'-friend]').forEach(button=>button.onclick=()=>{if(['remove','block'].includes(action)&&!confirm(action==='block'?'Block this person? Direct messages will be unavailable to both of you.':'Remove this friend?'))return;void perform('friends.'+action,{id:button.dataset[action+'Friend']});});
   body.querySelectorAll('[data-accept-group]').forEach(button=>button.onclick=()=>{const row=items.find(item=>item.id===button.dataset.acceptGroup);void performGroup('conversations.accept',{conversationId:row.id,inviteId:row.inviteId});});
   body.querySelectorAll('[data-decline-group]').forEach(button=>button.onclick=()=>{
    const row=items.find(item=>item.id===button.dataset.declineGroup);
    if(row?.inviteId)void performGroup('conversations.leave',{conversationId:row.id,inviteId:row.inviteId});
   });
   const performGroup=async(command,input)=>{if(busy)return;busy=true;try{await membershipAction(command,input);await refresh();}catch(e){error=e.message;draw();}finally{busy=false;}};
   body.querySelector('[data-invite]').onsubmit=async event=>{event.preventDefault();if(busy||inviteUnconfirmed)return;const email=new FormData(event.currentTarget).get('email');busy=true;try{await call('friends.invite',{email});if(emailField.value===email)emailField.value='';notice='If the address is eligible, the invitation is available to its owner.';await refresh();}catch(e){inviteUnconfirmed=true;error='The invitation was not confirmed: '+e.message;draw();}finally{busy=false;}};
   body.querySelector('[data-withdraw]').onclick=()=>{const email=body.querySelector('[data-invite] [name=email]');if(!email.reportValidity())return;void perform('friends.withdraw',{email:email.value},async()=>{notice='The withdrawal request was processed.';await refresh();});};
   if(body.querySelector('[data-group]')){
    const groupDraft=groupAttempt||inboxDraft;
    const titleField=body.querySelector('[data-group] [name=title]');
    titleField.value=groupDraft.title;
    if(inboxFocus?.name==='title')titleField.focus({preventScroll:true});
    body.querySelectorAll('[data-group] [name=member]').forEach(input=>{
     input.checked=groupDraft.memberIds.includes(input.value);
     if(inboxFocus?.name==='member'&&inboxFocus.value===input.value)input.focus({preventScroll:true});
    });
   }
   body.querySelector('[data-group]')?.addEventListener('submit',event=>{event.preventDefault();const form=new FormData(event.currentTarget),memberIds=form.getAll('member').sort(),title=String(form.get('title')||'').trim();if(memberIds.length<2||!title){error='Choose a group name and at least two friends.';draw();return;}if(groupAttempt&&(groupAttempt.title!==title||JSON.stringify(groupAttempt.memberIds)!==JSON.stringify(memberIds))){error='The previous group creation is unconfirmed. Restore its name and members to retry.';draw();return;}groupAttempt||={type:'group',title,memberIds,operationId:crypto.randomUUID()};try{persist();}catch{error='Could not save the group creation retry on this device.';draw();return;}void perform('conversations.create',groupAttempt,async row=>{groupAttempt=null;persist();open(row);});});return;
  }
  const tab=tabs.get(selected);
  if(!tab){show('master');return;}
  body.innerHTML='<div class="im-workbench'+(thread?' has-thread':'')+'">'+conversationList(items,tab,conversationTitle,availability)+
    '<section class="im-pane im-conversation" aria-label="Conversation"></section>'+
    (thread?'<section class="im-pane im-thread" aria-label="Thread"></section>':'')+'</div>';
  bindAvailability();
  body.querySelector('[data-inbox]').onclick=()=>show('master');
  body.querySelectorAll('[data-conversation]').forEach(button=>button.onclick=()=>{
   if(button.dataset.conversation!==selected){const row=items.find(item=>item.id===button.dataset.conversation);if(row)open(row);}
  });
  renderPane(body.querySelector('.im-conversation'),tab,null);
  if(thread)renderPane(body.querySelector('.im-thread'),tab,thread);
  const focusKey=focusThread?selected+':'+thread:focusedKey;
  if(focusParent)body.querySelector('[data-thread="'+CSS.escape(focusParent)+'"]')?.focus();
  else if(focusKey)body.querySelector('[data-draft-key="'+CSS.escape(focusKey)+'"] [data-message-field]')?.focus();
 }
 function renderPane(pane,tab,parentId){
  const viewConversation=tab.id,context=tab.id+':'+(parentId||'main'),messages=tab.messages||[];
  const visible=parentId?[...messages.filter(row=>row.id===parentId),...(tab.replies?.[parentId]||[])]:messages;
  const isPaneCurrent=()=>valid()&&selected===viewConversation&&pane.isConnected&&(!parentId||thread===parentId);
  const d=draft(context);
  pane.dataset.draftKey=context;
  const members=tab.members||[],invitees=friends.filter(friend=>friend.status==='accepted'&&!members.some(member=>member.accountId===friend.accountId&&['active','pending'].includes(member.membership)));
  const groupInfo=!parentId&&tab.type==='group'?'<details class="im-members"><summary>Group members</summary><ul>'+members.map(member=>'<li>'+esc(member.displayName)+(member.membership==='pending'?' · Invited':'')+(tab.creatorId===accountId&&member.accountId!==accountId?'<button type="button" data-remove-member="'+esc(member.accountId)+'">Remove</button>':'')+'</li>').join('')+'</ul>'+(tab.creatorId===accountId&&invitees.length?'<form data-group-invite><label>Invite a friend <select name="accountId">'+invitees.map(friend=>'<option value="'+esc(friend.accountId)+'">'+esc(friend.displayName)+'</option>').join('')+'</select></label><button>Invite</button></form>':'')+'</details>':'';
  const messageHTML=row=>messageMarkup(row,{accountId,members,thread:parentId,
   replyCount:tab.replies?.[row.id]?.length||row.replyCount||0});
  const subtitle=tab.type==='self'?'Only you':tab.type==='group'?members.filter(member=>member.membership==='active').length+' members':
   friends.find(friend=>members.some(member=>member.accountId===friend.accountId))?.presence||'';
  const heading=parentId?'<h2>Thread</h2><button data-back title="Return to conversation">Back to conversation</button>':
   '<button class="im-narrow-inbox" data-back-inbox>‹ Conversations</button><div class="im-who"><h2>'+esc(tab.title||'Conversation')+'</h2>'+
    (subtitle?'<small>'+esc(subtitle)+'</small>':'')+'</div>'+(tab.type==='group'?'<button data-leave>Leave group</button>':'');
  pane.innerHTML='<header class="im-pane-header">'+heading+'<button data-refresh aria-label="Refresh messages" title="Refresh messages">↻</button></header>'+
    (error?'<p class="im-error" role="alert">'+esc(error)+'</p>':'')+
    '<div class="im-history" aria-label="'+(parentId?'Thread replies':'Message history')+'"><div class="im-timeline">'+visible.map(messageHTML).join('')+'</div></div>'+
    composerMarkup({source:d.mode==='source',thread:parentId,canPickSources:!!pickSources});
  pane.querySelector('[data-back-inbox]')?.addEventListener('click',()=>show('master'));
  if(groupInfo)pane.querySelector('.im-pane-header').insertAdjacentHTML('afterend',groupInfo);
  pane.querySelector('[data-group-invite]')?.addEventListener('submit',async event=>{event.preventDefault();if(busy)return;const accountId=new FormData(event.currentTarget).get('accountId');busy=true;try{await membershipAction('conversations.invite',{conversationId:tab.id,accountId});await refresh();}catch(e){error=e.message;draw();}finally{busy=false;}});
  pane.querySelectorAll('[data-remove-member]').forEach(button=>button.onclick=async()=>{if(busy||!confirm('Remove this member from the group?'))return;busy=true;try{await membershipAction('conversations.remove-member',{conversationId:tab.id,accountId:button.dataset.removeMember});await refresh();}catch(e){error=e.message;draw();}finally{busy=false;}});
  function renderDetails(visible){
  for(const row of visible){const target=pane.querySelector('[data-message-body="'+CSS.escape(row.id)+'"]');if(renderMarkdown)renderMarkdown(target,row.body);else if(window.ProteusMarkdown)window.ProteusMarkdown.mount(target,row.body,{allowExternalImages:false});else target.textContent=row.body;}
  for(const row of visible)if(row.gifId){const target=document.createElement('div');target.className='im-gif';pane.querySelector('[data-message-body="'+CSS.escape(row.id)+'"]')?.after(target);void renderMessageGIF(target,row.gifId,giphyKey);}
  const renderInline=async(file,holder)=>{if(file.expired||remainingAttachmentDays(file.expiresAt)===0)return;const isImage=/^image\/(png|jpeg|gif|webp)$/.test(file.mime),isMarkdown=file.mime==='text/markdown',isRich=file.kind==='scratch'&&file.mime==='text/html';if(!isImage&&!isMarkdown&&!isRich)return;try{const blob=await readMessageAttachment(call,tab.id,file);if(!holder.isConnected||!valid()||remainingAttachmentDays(file.expiresAt)===0)return;const previous=holder.querySelector('[data-inline]');if(previous?.dataset.blobUrl)URL.revokeObjectURL(previous.dataset.blobUrl);previous?.remove();const inline=document.createElement('div');inline.dataset.inline='';holder.append(inline);if(isImage){const url=URL.createObjectURL(blob);inlineURLs.push(url);inline.dataset.blobUrl=url;const image=document.createElement('img');image.src=url;image.alt=file.name;inline.append(image);}else{const text=await blob.text();if(!holder.isConnected)return;if(isRich)inline.innerHTML=sanitizeScratchHTML(text);else if(renderMarkdown)renderMarkdown(inline,text);else if(window.ProteusMarkdown)window.ProteusMarkdown.mount(inline,text,{allowExternalImages:false});else inline.textContent=text;}}catch{/* The filename remains visible and can be retried. */}};
  for(const row of visible){const messageBody=pane.querySelector('[data-message-body="'+CSS.escape(row.id)+'"]');for(const file of row.attachments||[]){const holder=document.createElement('div');holder.className='im-sent-file';holder.dataset.attachmentId=file.id;if(file.expiresAt&&Number.isFinite(Date.parse(file.expiresAt)))expiryDeadlines.push(Date.parse(file.expiresAt));const label=document.createElement('span'),button=document.createElement('button');button.type='button';button.textContent=file.name;holder.append(button,label);messageBody.after(holder);const update=()=>{const days=file.expiresAt?remainingAttachmentDays(file.expiresAt):null,expired=file.expired===true||(file.expiresAt&&days===0);label.textContent=expired?'Attachment expired':file.expiresAt?(days+' '+(days===1?'day':'days')+' remaining'):(file.revision>1?'Edited':'');if(file.expiresAt)label.title=new Date(file.expiresAt).toLocaleString();button.disabled=!!expired;if(expired){const inline=holder.querySelector('[data-inline]');if(inline?.dataset.blobUrl)URL.revokeObjectURL(inline.dataset.blobUrl);inline?.remove();}};expiryUpdates.push(update);update();void renderInline(file,holder);button.onclick=async()=>{update();if(button.disabled)return;try{const imageMIME=/^image\/(png|jpeg|gif|webp)$/;
      const gallery=imageMIME.test(file.mime)?row.attachments.filter(item=>imageMIME.test(item.mime)&&!item.expired&&(!item.expiresAt||remainingAttachmentDays(item.expiresAt)>0)):[file];
      await openStoredAttachments(gallery,gallery.findIndex(item=>item.id===file.id),async item=>{
       const blob=await readMessageAttachment(call,tab.id,item);
       return {name:item.name,mediaType:item.mime,bytes:new Uint8Array(await blob.arrayBuffer()),size:blob.size,expiresAt:item.expiresAt};
      });}catch(e){error=e.message;draw();}};}}
  for(const row of visible)for(const file of row.attachments||[])if(file.kind==='scratch'&&file.authorId===accountId){const holder=pane.querySelector('[data-attachment-id="'+CSS.escape(file.id)+'"]'),edit=document.createElement('button');edit.type='button';edit.textContent='Edit';holder?.append(edit);edit.onclick=async()=>{edit.disabled=true;try{const blob=await readMessageAttachment(call,tab.id,file),updated=await editMessageScratch({name:file.name,mime:file.mime,content:await blob.text(),lockedFormat:true});if(!updated)return;const result=await call('attachments.edit',{conversationId:tab.id,id:file.id,name:updated.name,content:updated.content,expectedRevision:file.revision});Object.assign(file,result);holder.querySelector('button').textContent=file.name;holder.querySelector('span').textContent='Edited';void renderInline(file,holder);window.dispatchEvent(new CustomEvent('proteus-im-delivery',{detail:{accountId,conversationId:tab.id,messageId:row.id,parentId:row.parentId}}));}catch(e){error=e.message;const status=document.createElement('p');status.setAttribute('role','alert');status.textContent=e.message;holder?.append(status);}finally{edit.disabled=false;}};}
  }
  renderDetails(visible);queueMicrotask(resume);
  const history=pane.querySelector('.im-history'),timeline=history.querySelector('.im-timeline'),viewThread=parentId;
  const readIDs=new Set(),reading=new Set();let refreshVersion=0,readObserver;
  history.scrollTop=scrollPositions.get(context)??history.scrollHeight;
  const rememberScroll=()=>scrollPositions.set(context,history.scrollTop);
  history.addEventListener('scroll',rememberScroll,{passive:true});
  const canRead=()=>isPaneCurrent()&&history.getClientRects().length&&document.visibilityState!=='hidden'&&document.hasFocus();
  const markRead=async article=>{const messageId=article.dataset.messageId;if(!canRead()||!messageId||readIDs.has(messageId)||reading.has(messageId))return;reading.add(messageId);try{await call('messages.read',{conversationId:viewConversation,messageId,sourceDeviceId:getInstantMessageDeviceId()});readIDs.add(messageId);}catch{}finally{reading.delete(messageId);}};
  if(globalThis.IntersectionObserver){readObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting)void markRead(entry.target);},{root:history,threshold:0.01});}
  const bindRows=()=>{history.querySelectorAll('[data-thread]').forEach(button=>{if(button.dataset.wired)return;button.dataset.wired='true';button.onclick=()=>void openThread(button.dataset.thread);});history.querySelectorAll('[data-message-id]').forEach(article=>readObserver?.observe(article));};
  const focus=()=>{if(!canRead())return;history.querySelectorAll('[data-message-id]').forEach(article=>{readObserver?.unobserve(article);readObserver?.observe(article);});};window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);paneCleanup.push(()=>{if(history.getClientRects().length)rememberScroll();window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);readObserver?.disconnect();});bindRows();
  refreshVisible.push(async()=>{const version=++refreshVersion;try{const result=await readMessageHistory(call,{conversationId:viewConversation,parentId:viewThread},()=>version===refreshVersion&&isPaneCurrent());if(version!==refreshVersion||!isPaneCurrent())return;const before=viewThread?(tab.replies?.[viewThread]||[]):(tab.messages||[]),old=new Map(before.map(row=>[row.id,JSON.stringify(row)])),nearBottom=history.scrollHeight-history.scrollTop-history.clientHeight<48,changed=[];for(const row of result.items||[]){if(old.get(row.id)===JSON.stringify(row))continue;const existing=history.querySelector('[data-message-id="'+CSS.escape(row.id)+'"]'),template=document.createElement('template');template.innerHTML=messageHTML(row);const node=template.content.firstElementChild;if(existing){readObserver?.unobserve(existing);existing.querySelectorAll('[data-inline]').forEach(inline=>{if(inline.dataset.blobUrl)URL.revokeObjectURL(inline.dataset.blobUrl);});existing.replaceWith(node);}else timeline.append(node);changed.push(row);}if(viewThread){tab.replies||={};tab.replies[viewThread]=result.items||[];}else tab.messages=result.items||[];renderDetails(changed);resume();bindRows();if(nearBottom)history.scrollTop=history.scrollHeight;}catch(e){if([403,404,410].includes(e.status)&&isPaneCurrent()){history.replaceChildren();const composer=pane.querySelector('.im-composer');if(composer)composer.hidden=true;const alert=document.createElement('p');alert.setAttribute('role','alert');alert.textContent='This conversation is no longer available.';history.append(alert);}}});
  pane.querySelector('[data-refresh]').onclick=refresh;pane.querySelector('[data-leave]')?.addEventListener('click',async()=>{if(busy||!confirm('Leave this group?'))return;busy=true;try{await membershipAction('conversations.leave',{conversationId:tab.id});tabs.delete(tab.id);show('master');}catch(e){error=e.message;draw();}finally{busy=false;}});pane.querySelector('[data-back]')?.addEventListener('click',()=>{thread=null;draw({focusParent:parentId});});
  const composer=pane.querySelector('.im-composer');
  const report=message=>{error=message;let target=pane.querySelector('[role=alert]');if(!target){target=document.createElement('p');target.setAttribute('role','alert');pane.querySelector('.im-pane-header')?.after(target);}target.textContent=message;};
  const drawDraftFiles=()=>{const strip=composer.querySelector('[data-draft-files]');strip.innerHTML=d.attachments.map(item=>'<span class="im-draft-file"><button type="button" data-preview-file="'+esc(item.id)+'">'+esc(item.name)+'</button>'+(item.kind==='scratch'?'<button type="button" data-edit-draft-scratch="'+esc(item.id)+'">Edit</button>':'')+'<button type="button" data-remove-file="'+esc(item.id)+'" aria-label="Remove '+esc(item.name)+'">×</button></span>').join('');strip.querySelectorAll('[data-remove-file]').forEach(button=>button.onclick=async()=>{if(attempts.has(context)){report('Resolve the unconfirmed send before changing attachments.');return;}const id=button.dataset.removeFile;d.attachments=d.attachments.filter(item=>item.id!==id);try{persist();await removeDraftAttachment(storageKey,id);drawDraftFiles();}catch(e){report(e.message);}});strip.querySelectorAll('[data-preview-file]').forEach(button=>button.onclick=async()=>{const item=d.attachments.find(row=>row.id===button.dataset.previewFile);try{await openStoredAttachments([item],0,async()=>{const blob=await readDraftAttachment(storageKey,item.id);if(!blob)throw Error('The draft file is unavailable. Attach it again.');return {name:item.name,mediaType:item.mime,bytes:new Uint8Array(await blob.arrayBuffer()),size:blob.size};});}catch(e){report(e.message);}});strip.querySelectorAll('[data-edit-draft-scratch]').forEach(button=>button.onclick=async()=>{if(attempts.has(context)){report('Resolve the unconfirmed send before changing attachments.');return;}const item=d.attachments.find(row=>row.id===button.dataset.editDraftScratch);try{const blob=await readDraftAttachment(storageKey,item.id);if(!blob)throw Error('The draft Scratch is unavailable.');const updated=await editMessageScratch({name:item.name,mime:item.mime,content:await blob.text()});if(!updated)return;const file=new File([updated.content],updated.name,{type:updated.mime});if(file.size>192*1024)throw Error('The Scratch exceeds the upload limit.');if(!isPaneCurrent()||!composer.isConnected)throw Error('The draft changed. Reopen this Scratch to edit it.');const previous={...item},replacement=crypto.randomUUID();await saveDraftAttachment(storageKey,replacement,file);Object.assign(item,{id:replacement,name:updated.name,mime:updated.mime,size:file.size});try{persist();}catch(e){Object.assign(item,previous);await removeDraftAttachment(storageKey,replacement);throw e;}await removeDraftAttachment(storageKey,previous.id).catch(()=>{});drawDraftFiles();}catch(e){report(e.message);}});};
  async function stageFiles(files,kind='file',stillCurrent=()=>isPaneCurrent()&&composer.isConnected){if(!storageKey)throw Error('Draft storage is unavailable.');if(attempts.has(context))throw Error('Resolve the unconfirmed send before changing attachments.');if(d.attachments.length+files.length>10)throw Error('Choose at most 10 attachments per message.');const added=[];for(const file of files){if(file.size>192*1024*(kind==='scratch'?1:100))throw Error('The selected file is too large.');const id=crypto.randomUUID(),item={id,name:file.name||'Scratch',mime:file.type||'application/octet-stream',size:file.size,kind};await saveDraftAttachment(storageKey,id,file);if(!stillCurrent()){await removeDraftAttachment(storageKey,id);throw Error('The draft changed. The file was not added.');}d.attachments.push(item);added.push(id);try{persist();}catch(e){d.attachments.pop();await removeDraftAttachment(storageKey,id);throw e;}}drawDraftFiles();return added;}
  composer.addEventListener('focusin',()=>{focusedComposer=context;});
  const screenshotHost=document.createElement('span');screenshotHost.hidden=true;composer.append(screenshotHost);
  const targetComposer=()=>{
   const visible=[...body.querySelectorAll('.im-composer')].filter(node=>node.getClientRects().length);
   return visible.find(node=>node.closest('.im-pane').dataset.draftKey===focusedComposer)||visible[0];
  };
  const unregisterScreenshot=registerScreenshotAttachmentDestination(screenshotHost,{
   key:storageKey+':'+context,ready:()=>isPaneCurrent()&&targetComposer()===composer&&!attempts.has(context),
   stage:async(file,stillCurrent)=>{
    const ids=await stageFiles([file],'file',stillCurrent);
    return async()=>{
     d.attachments=d.attachments.filter(item=>!ids.includes(item.id));persist();
     for(const id of ids)await removeDraftAttachment(storageKey,id);
     if(composer.isConnected)drawDraftFiles();
    };
   }
  });
  paneCleanup.push(unregisterScreenshot);
  composer.querySelector('[data-upload]').onclick=()=>composer.querySelector('[data-upload-input]').click();
  composer.querySelector('[data-upload-input]').onchange=event=>{const files=[...event.target.files];event.target.value='';void stageFiles(files).catch(e=>report(e.message));};
  composer.querySelector('[data-insert-scratch]').onclick=async()=>{try{const scratch=await editMessageScratch();if(scratch)await stageFiles([new File([scratch.content],scratch.name,{type:scratch.mime})],'scratch');}catch(e){report(e.message);}};
  for(const [selector,kind] of [['[data-pick-scratch]','scratch'],['[data-pick-workspace]','workspace']])composer.querySelector(selector).onclick=async()=>{try{const files=await pickSources(kind);if(files.length)await stageFiles(files);}catch(e){report(e.message);}};
  drawDraftFiles();const editor=mountEditor(pane.querySelector('[data-message-input]'),d,()=>{try{persist();}catch{error='Could not save the draft on this device.';}});
  paneCleanup.push(()=>editor.destroy());
  const drawGIF=()=>{const target=composer.querySelector('[data-gif-preview]');target.replaceChildren();if(!d.gifId)return;const content=document.createElement('div'),remove=document.createElement('button');remove.type='button';remove.textContent='Remove GIF';remove.onclick=()=>{if(attempts.has(context)){report('Resolve the unconfirmed send before changing the GIF.');return;}delete d.gifId;persist();drawGIF();};target.append(content,remove);void renderMessageGIF(content,d.gifId,giphyKey);};drawGIF();
  composer.querySelectorAll('[data-emoji]').forEach(button=>button.onclick=()=>{const selection=editor.selection(),emoji=button.dataset.emoji;editor.change(selection.from,selection.to,emoji,selection.from+emoji.length);composer.querySelector('.im-emoji').open=false;});
  composer.querySelector('[data-giphy]').onclick=async()=>{if(attempts.has(context)){report('Resolve the unconfirmed send before changing the GIF.');return;}const gifId=await chooseMessageGIF(giphyKey);if(!gifId)return;if(!isPaneCurrent()||!composer.isConnected){report('The draft changed. Choose the GIF again.');return;}d.gifId=gifId;try{persist();drawGIF();}catch(e){report(e.message);}};
  editor.field.addEventListener('paste',event=>{const files=[...(event.clipboardData?.files||[])];if(!files.length)return;event.preventDefault();void stageFiles(files).catch(e=>report(e.message));});
  pane.querySelector('[data-source]').onclick=event=>{d.mode=d.mode==='source'?'live':'source';editor.setSource(d.mode==='source');event.currentTarget.setAttribute('aria-pressed',String(d.mode==='source'));try{persist();}catch{error='Could not save the draft on this device.';}};
  pane.querySelectorAll('[data-format]').forEach(button=>button.onclick=()=>{const kind=button.dataset.format,selection=editor.selection(),source=editor.value(),a=selection.from,b=selection.to,chosen=source.slice(a,b);if((kind==='inline'||kind==='block')&&editor.prepareCode(kind))return;const markers={bold:'**',italic:'_',underline:'++',strike:'~~',inline:'`'};if(markers[kind]){const mark=markers[kind];if(a>=mark.length&&source.slice(a-mark.length,a)===mark&&source.slice(b,b+mark.length)===mark)editor.change(a-mark.length,b+mark.length,chosen,a-mark.length,a-mark.length+chosen.length);else editor.change(a,b,mark+chosen+mark,a+mark.length,a+mark.length+chosen.length);return;}if(kind==='link'){const label=chosen||'link text',prefix='['+label+'](',insert=prefix+'https://)';editor.change(a,b,insert,a+prefix.length,a+prefix.length+8);return;}if(kind==='block'){const runs=chosen.match(/`+/g)||[],marker='`'.repeat(Math.max(3,...runs.map(value=>value.length+1))),lead=(a&&source[a-1]!=='\n'?'\n':'')+marker+'\n',tail='\n'+marker+(b<source.length&&source[b]!=='\n'?'\n':'');editor.change(a,b,lead+chosen+tail,a+lead.length,a+lead.length+chosen.length);return;}const start=a?source.lastIndexOf('\n',a-1)+1:0,after=source.indexOf('\n',Math.max(a,b-1)),end=after<0?source.length:after,lines=source.slice(start,end).split('\n'),prefix=i=>kind==='ordered'?(i+1)+'. ':({heading:'## ',quote:'> ',bullet:'- '})[kind],value=lines.map((line,i)=>prefix(i)+line).join('\n');editor.change(start,end,value,start+prefix(0).length,start+value.length);});
  const send=async()=>{if(busy||(!d.text.trim()&&!d.attachments.length&&!d.gifId))return;const snapshot=d.text,conversationId=tab.id,staged=[...d.attachments],attachmentIds=staged.map(item=>item.id),gifId=d.gifId||null;let pending=attempts.get(context);if(pending&&(pending.body!==snapshot||JSON.stringify(pending.attachmentIds||[])!==JSON.stringify(attachmentIds)||(pending.gifId||null)!==gifId)){error='The previous send is unconfirmed. Restore its text and attachments to retry.';draw();return;}if(!pending){pending={id:crypto.randomUUID(),body:snapshot,parentId,sourceDeviceId:getInstantMessageDeviceId(),attachmentIds,gifId};attempts.set(context,pending);}try{persist();}catch{error='Could not save the send retry on this device. Free storage and retry.';draw();return;}busy=true;try{for(const item of d.attachments){const blob=await readDraftAttachment(storageKey,item.id);if(!blob)throw Error(item.name+' is unavailable. Attach it again.');await uploadMessageAttachment(call,conversationId,{...item,blob},(loaded,total)=>{if(composer.isConnected)composer.querySelector('[data-upload-status]').textContent='Uploading '+item.name+' · '+(total?Math.round(loaded/total*100):100)+'%';});}await call('messages.send',{conversationId,id:pending.id,body:pending.body,parentId:pending.parentId,sourceDeviceId:pending.sourceDeviceId,attachmentIds:pending.attachmentIds,gifId:pending.gifId});attempts.delete(context);if(d.text===snapshot){d.text='';d.selection={anchor:0,head:0};}d.attachments=[];delete d.gifId;try{persist();}catch(e){attempts.set(context,pending);d.text=snapshot;d.attachments=staged;if(gifId)d.gifId=gifId;throw e;}for(const id of attachmentIds)await removeDraftAttachment(storageKey,id).catch(()=>{});if(selected===conversationId)await refresh();}catch(e){error=e.message;draw();}finally{busy=false;}};
  pane.querySelector('[data-send]').onclick=send;editor.field.addEventListener('keydown',event=>{if(event.key!=='Enter'||event.isComposing||editor.composing())return;event.preventDefault();event.stopPropagation();if(event.shiftKey)editor.newline();else void send();},true);
 }
 async function openThread(parentId){
  const target=selected;
  const tab=tabs.get(target);
  if(!tab)return;
  thread=parentId;
  try{
   const result=await readMessageHistory(call,{conversationId:target,parentId},()=>valid()&&selected===target&&thread===parentId);
   if(!valid()||selected!==target||thread!==parentId)return;
   tab.replies||={};tab.replies[parentId]=result.items||[];
   draw({focusThread:true});
  }catch(e){if(selected===target&&thread===parentId){thread=null;error=e.message;draw({focusParent:parentId});}}
 }
 if(initialConversation)open(initialConversation);else void refresh();
 navigation.render();
 return {bar:navigation.bar,refresh,open,resume,pause,async openDestination(parentId,messageId){
  thread=null;await refresh();if(parentId)await openThread(parentId);
  const pane=body.querySelector(parentId?'.im-thread':'.im-conversation');
  pane?.querySelector('[data-message-body="'+CSS.escape(messageId||parentId||'')+'"]')?.scrollIntoView({block:'center'});
 },destroy(){
  try{persist();}catch{}disposed=true;clearPanes();document.removeEventListener('visibilitychange',visibility);
  window.removeEventListener('proteus-im-delivery',delivery);host.replaceChildren();
 }};

}
