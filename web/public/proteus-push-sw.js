// Push remains payload-free. Read bounded notifications through the current signed-in account.
let delivery=Promise.resolve();
self.addEventListener('push',event=>{delivery=delivery.then(async()=>{
 const response=await fetch('/life/api/notifications',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
 if(!response.ok)return;
 const value=await response.json(),account=value.accountId,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 if(!/^[a-f0-9]{64}$/.test(account||''))return;
 const receipts=await caches.open('proteus-notification-receipts-v1');
 for(const n of (value.notifications||[]).slice(0,20)){
  const at=Date.parse(n.occurredAt||n.createdAt),id=n.eventId||n.id;
  const explicitExpiry=Date.parse(n.expiresAt),deadline=Math.min(at+300000,Number.isFinite(explicitExpiry)?explicitExpiry:Infinity);
  if(n.read||n.readAt||n.resolvedAt||n.silent||!uuid.test(id||'')||!Number.isFinite(at)||deadline<=Date.now()||at>Date.now()+60000)continue;
  const isIm=n.type==='im.message';const key=new Request(self.location.origin+(isIm?'/__proteus-im-notice/':'/__proteus-notice/')+account+'/'+id);
  let url='/engine-room?tab=notifications';const d=n.destination;
  if(d?.accountId===account&&d.kind==='im-group-invitation'&&uuid.test(d.conversationId||'')&&uuid.test(d.inviteId||''))url='/remote?'+new URLSearchParams({view:'instant-messages',account,groupInvite:d.conversationId,inviteId:d.inviteId});
  else if(d?.accountId===account&&d.kind==='im-invitation'&&/^[1-9][0-9]*$/.test(d.friendshipId||''))url='/remote?'+new URLSearchParams({view:'instant-messages',account,invite:d.friendshipId});
  else if(d?.accountId===account&&d.kind==='instant-message'&&uuid.test(d.conversationId||'')&&uuid.test(d.messageId||'')&&(d.parentId==null||uuid.test(d.parentId))){const params={view:'instant-messages',account,conversation:d.conversationId,message:d.messageId};if(d.parentId)params.parent=d.parentId;url='/remote?'+new URLSearchParams(params);}
  else if(d?.accountId===account&&d.kind==='reminder'&&uuid.test(d.reminderId||''))url='/life/reminders?'+new URLSearchParams({id:d.reminderId});
  else if(d?.accountId===account&&d.kind==='document'&&uuid.test(d.documentId||'')&&uuid.test(d.hostId||''))url='/life/result?'+new URLSearchParams({account,host:d.hostId,document:d.documentId});
  else if(d?.accountId===account&&d.kind==='chat'&&uuid.test(d.chatId||'')&&uuid.test(d.hostId||''))url='/remote?'+new URLSearchParams({view:'chats',host:d.hostId,chat:d.chatId});
  else if(!d&&uuid.test(n.hostId||'')&&uuid.test(n.chatId||''))url='/remote?'+new URLSearchParams({view:'chats',host:n.hostId,chat:n.chatId});
  // An uncertain notification send is never repeated under a new identity.
  const show=async()=>{if(await receipts.match(key))return;await receipts.put(key,new Response('seen'));if(deadline<=Date.now())return;await self.registration.showNotification(String(n.title||'Proteus').slice(0,160),{body:String(n.body||'Open Proteus to review.').slice(0,500),tag:id,data:{url}});};
  if(isIm&&self.navigator?.locks?.request)await self.navigator.locks.request('proteus.im.notice:'+account+':'+id,show);else await show();
 }
 const keys=await receipts.keys();for(const key of keys.slice(0,Math.max(0,keys.length-2000)))await receipts.delete(key);
}).catch(()=>{});event.waitUntil(delivery);});
self.addEventListener('notificationclick',event=>{event.notification.close();const url=event.notification.data?.url;event.waitUntil(clients.openWindow(typeof url==='string'&&/^\/(?:life\/(?:reminders|result)\?|remote\?|engine-room\?)/.test(url)?url:'/engine-room?tab=notifications'));});
