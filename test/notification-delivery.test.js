import test from 'node:test';
import assert from 'node:assert/strict';
import {initAttention,announceAttention,announceLiveAttention} from '../public/features/chats/attention.js';
import {notificationDeadline} from '../public/features/chats/notification-delivery.js';
import {notificationClears} from '../public/features/chats/notifications-overlay.js';
import {createToast} from '../public/shared/ui/toast.js';

test('startup, reconnect and large history refreshes reconcile without announcing, while a live alert announces once',t=>{
 t.mock.method(Date,'now',()=>2000000000000);
 globalThis.window={addEventListener(){}};
 globalThis.document={hidden:false};
 t.after(()=>{delete globalThis.window;delete globalThis.document;});
 const calls=[],history=new Map(),state={data:{attention:[]}};
 const toast=entry=>calls.push(entry);
 toast.reconcileAttention=ids=>history.set('visible',ids);
 initAttention({state,toast});
 announceAttention();
 state.data.attention=Array.from({length:1010},(_,id)=>({
  id:'notification:'+id,kind:'notification',title:'Unread history',at:new Date(Date.now()-86400000).toISOString()
 }));
 const old=state.data.attention[0];
 for(let n=0;n<3;n++)announceAttention();
 announceLiveAttention(old);
 assert.equal(history.get('visible').size,1010);
 assert.equal(calls.length,0);
 const fresh={...old,id:'notification:fresh',at:new Date(Date.now()).toISOString()};
 announceLiveAttention(fresh);
 announceLiveAttention(fresh);
 assert.equal(calls.length,1);
 assert.equal(calls[0].expiresAt,Date.now()+300000);
});

test('the earliest deadline wins and a read or resolved record stays ineligible',()=>{
 const now=2000000000000;
 const item={occurredAt:now-1000,createdAt:now,expiresAt:now+600};
 assert.equal(notificationDeadline(item,now),item.expiresAt);
 assert.equal(notificationDeadline({...item,expiresAt:now+600000},now),item.occurredAt+300000);
 assert.equal(notificationDeadline({...item,readAt:new Date(now).toISOString()},now),0);
 assert.equal(notificationDeadline({...item,resolvedAt:new Date(now).toISOString()},now),0);
 assert.equal(notificationDeadline({...item,occurredAt:now+61000},now),0);
});

test('queued banners that expire or become read are skipped on presentation',async t=>{
 let now=2000000000000;
 t.mock.method(Date,'now',()=>now);
 const delivered=[];
 globalThis.document={addEventListener(){}};
 globalThis.window={desktop:{notice:async value=>{if(!value.action)delivered.push(value.attentionId);}}};
 t.after(()=>{delete globalThis.window;delete globalThis.document;});
 const toast=createToast({classList:{add(){}},setAttribute(){},style:{},matches(){return false;},addEventListener(){}});
 try{
  toast({attentionId:'first',message:'First',expiresAt:now+300000});
  toast({attentionId:'expired',message:'Soon expires',expiresAt:now+100});
  toast({attentionId:'read',message:'Read before display',expiresAt:now+300000});
  now+=101;
  toast.reconcileAttention(new Set(['first','expired']));
  toast.dismiss();
  await Promise.resolve();
  assert.deepEqual(delivered,['first']);
 }finally{toast.dismiss();}
});

test('clearing one stable notification key survives refresh without changing the other rows',()=>{
 const map=new Map(),storage={getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)};
 notificationClears(storage,'account-A').add('host-1:notification-1');
 const reopened=notificationClears(storage,'account-A');
 assert.ok(reopened.has('host-1:notification-1'));
 assert.ok(!reopened.has('host-2:notification-1'));
 assert.ok(!notificationClears(storage,'account-B').has('host-1:notification-1'));
});
