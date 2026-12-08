import {browserIssueChoices,mountBrowserIssueActions} from '../browser/browser-notifications.js';
import {mountAttentionNotifications,mountAttentionTabs,notificationFilters} from './attention-notifications.js';
import {activityAttentionItem,notificationDeadline} from './notification-delivery.js';
import {notificationButton,notificationClears,notificationPanel} from './notifications-overlay.js';
import {paletteMenuColors} from '../../shared/ui/palette.js';
let ui,selected='chats',panel;
const filters=notificationFilters(),announced=new Map();
let panelButton,overlay,rendererPanel;

export function initAttention(value){
 ui=value;
 window.desktop?.onLiveNotification?.(announceLiveAttention);
 window.desktop?.onNotificationReset?.(()=>ui.toast.clearAttention());
 window.desktop?.onNotificationPanel?.(value=>{
  if(!overlay||overlay.id!==value?.panelId)return;
  if(value.action==='closed'){
   resetOverlay(overlay);
   if(value.restoreFocus)panelButton?.focus({preventScroll:true});
   return;
  }
  void actOnOverlay(value);
 });
 window.addEventListener('storage',event=>{
  if(overlay?.clears.key===event.key){overlay.clears.refresh();updateOverlay();}
 });
}
async function actOnOverlay({action:choice,key,index}){
 const current=overlay;
 if(!current)return;
 if(choice==='history'){closeOverlay(current);ui.openHistory();return;}
 const entry=current.entries.get(key);
 if(!entry)return;
 if(choice==='clear'){current.clears.add(key);updateOverlay();return;}
 const action=entry.actions[index];
 if(choice!=='choose'||!action||current.busy.has(key))return;
 current.busy.add(key);
 if(action.navigates)closeOverlay(current);
 try{
  await action.run();
  if(action.read){current.clears.add(key);if(overlay===current)updateOverlay();}
 }catch(error){if(overlay===current){current.status=error.message;updateOverlay();}else ui.toast(error.message);}
 finally{current.busy.delete(key);}
}
export function installNotificationButton(overviewButton){
 if(!window.desktop?.notificationPanel)return;
 panelButton=notificationButton(overviewButton);
 panelButton.setAttribute('aria-expanded',String(Boolean(overlay)));
 if(overlay?.surface==='renderer')panelButton.setAttribute('aria-controls',rendererPanel.root.id);
 panelButton.onclick=()=>{
  if(overlay){closeOverlay();return;}
  const accountId=ui.state.data.life?.identity?.accountId;
  const current=overlay={
   id:crypto.randomUUID(),outside:new AbortController(),
   clears:notificationClears(localStorage,'proteus.notifications.cleared.'+(accountId||'local')),
   entries:new Map(),busy:new Set(),shared:[],status:'',signature:null
  };
  // The parent can receive input before the child focuses, including forwarded clicks.
  const dismissOutside=event=>{
   const path=event.composedPath();
   if(!path.includes(panelButton)&&!(current.surface==='renderer'&&path.includes(rendererPanel.root)))closeOverlay(current);
  };
  const listenerOptions={capture:true,passive:true,signal:current.outside.signal};
  document.addEventListener('pointerdown',dismissOutside,listenerOptions);
  document.addEventListener('click',dismissOutside,listenerOptions);
  document.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||current.surface==='native')return;
   event.preventDefault();event.stopPropagation();closeOverlay(current,true);
  },{capture:true,signal:current.outside.signal});
  window.addEventListener('blur',()=>{if(current.surface==='renderer')closeOverlay(current);},{signal:current.outside.signal});
  window.addEventListener('resize',()=>{if(current.surface==='renderer')placeRendererPanel();},{signal:current.outside.signal});
  updateOverlay('open');
  if(accountId)void ui.api('/api/app',{collections:['notifications']}).then(value=>{
   if(overlay!==current||value.identity?.accountId!==accountId)return;
   current.shared=(value.notifications||[]).map(item=>({...activityAttentionItem({...item,id:item.eventId||item.id}),shared:true,accountRecordId:item.id,identity:value.identity,hostLabel:item.hostName,read:item.read}));
   updateOverlay();
  }).catch(error=>{
   if(overlay===current){current.status=error.message;updateOverlay();}
  });
 };
}
function resetOverlay(current){
 if(!current||overlay!==current)return false;
 overlay=null;
 current.outside.abort();
 if(current.surface==='renderer'&&rendererPanel.root.matches(':popover-open'))rendererPanel.root.hidePopover();
 panelButton?.setAttribute('aria-expanded','false');
 panelButton?.removeAttribute('aria-controls');
 return true;
}
function closeOverlay(current=overlay,restoreFocus=false){
 if(!resetOverlay(current))return;
 if(restoreFocus)panelButton?.focus({preventScroll:true});
 void window.desktop.notificationPanel({action:'close',panelId:current.id}).catch(error=>ui.toast(error.message));
}
function notificationTop(){return panelButton.closest('nav').getBoundingClientRect().bottom;}
function placeRendererPanel(){rendererPanel.root.style.setProperty('--notification-panel-top',Math.min(Math.max(notificationTop(),32),160)+6+'px');}
function notificationPalette(){
 const {background,text,muted,border,hover,accent}=paletteMenuColors();
 return {menu:background,menuText:text,menuMuted:muted,menuBorder:border,menuHover:hover,menuAccent:accent};
}
function openRendererPanel(current){
 if(!rendererPanel){
  rendererPanel=notificationPanel(document,{
   close:focus=>closeOverlay(overlay,focus),
   choose:(key,index)=>actOnOverlay({action:'choose',key,index}),
   clear:key=>actOnOverlay({action:'clear',key}),
   history:()=>actOnOverlay({action:'history'})
  });
  rendererPanel.root.id='app-notifications-panel';
  rendererPanel.root.dataset.presentation='renderer';
  rendererPanel.root.setAttribute('popover','manual');
  document.body.append(rendererPanel.root);
 }
 panelButton.setAttribute('aria-controls',rendererPanel.root.id);
 placeRendererPanel();
 rendererPanel.draw(current.rows,current.status);
 rendererPanel.root.showPopover();
 rendererPanel.focus();
}
function sendNativeUpdate(current){
 return window.desktop.notificationPanel({action:'update',panelId:current.id,rows:current.rows,status:current.status,palette:current.palette});
}
function updateOverlay(action='update'){
 const current=overlay;
 if(!current)return;
 const entries=new Map();
 for(const item of [...(ui.state.data?.attention||[]),...overlay.shared]){
  const key=item.id;
  if(overlay.clears.has(key)||item.read||item.readAt||item.resolvedAt||entries.has(key))continue;
  entries.set(key,item);
 }
 const chosen=[...entries.values()].sort((a,b)=>String(b.at||'').localeCompare(String(a.at||''))).slice(0,60);
 overlay.entries=new Map(chosen.map(item=>[item.id,{item,actions:notificationActions(item)}]));
 const rows=[...overlay.entries.values()].map(({item,actions})=>({
  key:item.id,title:item.title,body:item.body,
  detail:[item.hostLabel,item.at&&ui.time(item.at)].filter(Boolean).join(' · '),
  actions:actions.map(action=>action.label)
 }));
 const status=current.status,palette=notificationPalette();
 const signature=JSON.stringify([rows,status,palette]);
 if(signature===current.signature)return;
 current.signature=signature;
 current.rows=rows;
 current.palette=palette;
 if(current.surface==='renderer'){rendererPanel.draw(rows,status);return;}
 const report=error=>{if(overlay===current)ui.toast(error.message);};
 if(current.surface==='native'){void sendNativeUpdate(current).catch(report);return;}
 if(action!=='open')return;
 panelButton?.setAttribute('aria-expanded','true');
 void window.desktop.notificationPanel({action,panelId:current.id,rows,status,palette,top:notificationTop()}).then(({surface})=>{
  if(overlay!==current)return;
  current.surface=surface;
  if(surface==='renderer')openRendererPanel(current);
  else if(current.signature!==signature)return sendNativeUpdate(current);
 }).catch(error=>{if(overlay===current){closeOverlay(current);ui.toast(error.message);}});
}

export function attentionItems(){return [...ui.chats().map(chat=>({id:'chat:'+chat.hostId+':'+(chat.chatId||chat.id),kind:'chat',title:chat.title,at:chat.updatedAt,chat})),...(ui.state.data?.attention||[])].sort((a,b)=>Date.parse(b.at||0)-Date.parse(a.at||0));}
async function act(item,action){
 if(item.kind==='notification'){
  if(action==='open'&&item.destination?.kind==='instant-message'&&item.destination.accountId!==ui.state.data.life?.identity?.accountId)throw Error('Sign in to the Life account that received this message.');
  if(item.shared)await ui.api('/api/app',{path:'/notifications/'+item.accountRecordId,method:'PATCH',body:{read:true},identity:item.identity});
  else await ui.api('/api/notifications',{action:'read',id:item.notificationId});
  if(!item.shared)await ui.refresh(true);
  if(action==='open'){
   if(item.destination?.kind==='chat'&&item.destination.accountId!==ui.state.data.life?.identity?.accountId)throw Error('Sign in to the Life account that received this notification.');
   if(item.destination?.kind==='instant-message')window.dispatchEvent(new CustomEvent('proteus-im-open',{detail:item.destination}));
   else if(item.destination&&item.destination.kind!=='chat')await ui.openLifeDestination(item.destination);
   else {
    const chatId=item.destination?.chatId||item.chatId,hostId=item.destination?.hostId||item.hostId;
    if(chatId)await ui.openChat({local:!hostId||hostId===ui.state.data.hostId,hostId,id:chatId,chatId,title:item.title});
   }
  }
 }else if(item.kind==='site-notification'){
  if(action==='open'){
   const rows=await window.desktop.browser({action:'list'});
   const tab=rows.find(tab=>tab.id===item.tabId)||await window.desktop.browser({action:'create',url:item.origin,profileId:item.profileId});
   ui.openBrowser(tab);
  }
  await window.desktop.browser({action:'notification-read',notificationId:item.id,activate:action==='open'});
  await ui.refresh(true);
 }else if(item.kind==='site-permission'){
  await window.desktop.browser({action:'notification-review',requestId:item.id,permission:action});await ui.refresh(true);
 }else if(item.kind==='document'){
  await ui.api('/api/remote',{action:'document-review',requestId:item.requestId,approved:action==='approve'});await ui.refresh(true);
 }else ui.connections(item.section||'connections');
}
function normalChoices(item){
 if(item.kind==='site-notification')return [['open','Open site'],['read','Mark read']];
 if(item.kind==='notification'){
  const open=item.destination?'Open '+item.destination.kind:item.chatId?'Open chat':null;
  return [...(open?[['open',open]]:[]),['read','Mark read']];
 }
 if(item.kind==='site-permission')return [['allow','Allow'],['block','Block']];
 if(item.kind==='document')return [['approve','Approve'],['deny','Deny']];
 return [['open','Open connections']];
}
function notificationActions(item){
 const browser=item.browserIssue?browserIssueChoices(item).map(([intent,label])=>({
  label,navigates:true,run:()=>window.desktop.browserNotification({action:'act',id:item.notificationId,intent})
 })):item.notificationType==='website.notification'&&item.shared&&item.hostId?[{
  label:'Open website',navigates:true,
  run:()=>window.desktop.peers({action:'request',hostId:item.hostId,method:'notifications.open',args:{id:item.notificationId}})
 }]:[];
 return [...browser,...normalChoices(item).map(([key,label])=>({label,navigates:key==='open',read:key==='read',run:()=>act(item,key)}))];
}
export function announceAttention(){
 ui.toast.reconcileAttention?.(new Set((ui.state.data?.attention||[]).map(item=>item.id)));
 updateOverlay();
}
// Snapshots are history. Only the owning service delivers live events.
export function announceLiveAttention(item){
 if(document.hidden||item.browserIssue&&item.browserIssue.kind!=='site-notification')return;
 const now=Date.now(),expiresAt=notificationDeadline(item,now);
 if(expiresAt<=now)return;
 for(const [id,deadline] of announced)if(deadline<=now)announced.delete(id);
 if(announced.has(item.id))return;
 announced.set(item.id,expiresAt);
 const choices=notificationActions(item);
 const actions=item.kind==='notification'&&!item.browserIssue?choices.slice(0,1):choices;
 ui.toast({attentionId:item.id,expiresAt,message:item.title,actions});
}
export function openAttentionItem(id){const item=attentionItems().find(item=>item.id===id);if(item?.kind==='chat')return ui.openChat(item.chat);selected='notifications';ui.openPage();requestAnimationFrame(()=>panel?.reveal(id));}
export function renderAttention(){
 const main=document.querySelector('#main'),items=ui.state.data.attention||[];
 const focused=document.activeElement?.matches?.('[data-attention-search]');
 main.innerHTML='<div class="attention-content" style="display:contents"></div>';const content=main.firstChild;
 if(selected==='chats'){panel=null;ui.renderChats(content);}
 else panel=mountAttentionNotifications(content,{items,filters,focused,renderActions:renderNotificationActions,time:ui.time});
 const clear=document.createElement('button');clear.type='button';clear.textContent='Clear all';clear.id='attention-clear-all';clear.onclick=async()=>{
  clear.disabled=true;let operation;
  try{operation=JSON.parse(localStorage.getItem('proteus.attention-clear.pending')||'null');if(!operation){operation={operationId:crypto.randomUUID(),issuedAt:new Date().toISOString()};localStorage.setItem('proteus.attention-clear.pending',JSON.stringify(operation));}
   const result=await ui.api('/api/attention/clear',operation);localStorage.removeItem('proteus.attention-clear.pending');
   document.dispatchEvent(new Event('proteus-clear-attention'));await ui.refresh(true);await ui.loadChats?.();renderAttention();
   ui.toast(`Cleared ${result.cleared} attention items.${result.failures.length?' '+result.failures.length+' computer(s) could not be cleared.':''}`);
  }catch(error){ui.toast(error.message);}finally{clear.disabled=false;}
 };
 mountAttentionTabs(main,{selected,count:items.length,actions:[clear],change:value=>{selected=value;renderAttention();}});
}
function renderNotificationActions(card,item){
 if(item.path){const details=document.createElement('details'),summary=document.createElement('summary'),file=document.createElement('div');summary.textContent='Details';file.className='filepath';file.textContent=item.path;details.append(summary,file);card.append(details);}
 if(item.browserIssue)mountBrowserIssueActions(card,item);
 const buttons=document.createElement('div');buttons.className='actions';
 for(const [key,label] of normalChoices(item)){
  const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=async()=>{button.disabled=true;try{await act(item,key);}catch(error){ui.toast(error.message);}finally{button.disabled=false;}};buttons.append(button);
 }
 card.append(buttons);
}
