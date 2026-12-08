import {startInstantMessageDelivery} from '../../../public/features/instant-messages/delivery.js';

// The page never requests notification permission itself. Existing browser/OS
// permission and Focus settings decide whether this fresh alert is presented.
export function startWebInstantMessageDelivery({accountId,request,isCurrent=()=>true}={}) {
 return startInstantMessageDelivery({accountId,request,isCurrent,onAlert:detail=>{void (async()=>{
  if(!isCurrent()||!globalThis.Notification||Notification.permission!=='granted')return;
  if(!navigator.locks||!globalThis.caches)return;
  await navigator.locks.request('proteus.im.notice:'+accountId+':'+detail.messageId,async()=>{
  if(!isCurrent())return;
  const receipts=await caches.open('proteus-notification-receipts-v1'),key=new Request(location.origin+'/__proteus-im-notice/'+encodeURIComponent(accountId)+'/'+encodeURIComponent(detail.messageId));
  if(await receipts.match(key))return;await receipts.put(key,new Response('seen'));if(!isCurrent())return;
  const foreground=document.visibilityState==='visible';
  const notification=new Notification('Instant Messages',{body:'New message',tag:'proteus-im:'+detail.messageId,silent:foreground});
  if(foreground)void import('../../../public/features/instant-messages/chime.js').then(module=>module.playInstantMessageChime()).catch(()=>{});
  notification.onclick=()=>{
   notification.close();window.focus();
   if(document.querySelector('#instant-messages'))window.dispatchEvent(new CustomEvent('proteus-im-open',{detail}));
   else {const url=new URL('/instant-messages',location.origin);url.searchParams.set('account',accountId);url.searchParams.set('conversation',detail.conversationId);url.searchParams.set('message',detail.messageId);if(detail.parentId)url.searchParams.set('parent',detail.parentId);location.assign(url.href);}
  };
  });
 })().catch(()=>{});
 }});
}
