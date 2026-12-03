import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {ActivityStore} from '../src/services/telemetry/activity.js';
import {notificationDeadline} from '../public/features/chats/notification-delivery.js';
import {portableWebsiteNotification} from '../src/services/telemetry/website-notification.js';
import {BrowserPermissions} from '../desktop/browser/browser-permissions.cjs';
const detail={origin:'https://messages.example.test',windowId:'owner-window',tabId:'native-view',logicalTabId:'logical-tab',profileId:'profile',siteNotificationId:'site-event',title:'Messages · Actual website title',body:'Actual website message',hostId:'10000000-0000-4000-8000-000000000001',hostName:'Synthetic Mac'};
function fixture(t,options){const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-site-notice-')),store=new ActivityStore(home,options);t.after(async()=>{await store.close();fs.rmSync(home,{recursive:true,force:true});});return store;}
const settled=async store=>{for(let i=0;i<200&&store.flushing;i++)await new Promise(resolve=>setTimeout(resolve,5));assert.equal(store.flushing,false);};
test('real website events use the common history and preserve text, source, sound intent and exact event deduplication',t=>{
 const store=fixture(t),heard=[];store.on('notification',item=>heard.push(item));const first=store.websiteNotification({...detail,silent:true});
 assert.equal(first.type,'website.notification');assert.equal(first.title,detail.title);assert.equal(first.body,detail.body);assert.equal(first.sound,false);assert.equal(first.silent,false);assert.equal(first.browserIssue.tabId,'native-view');assert.equal(store.websiteNotification({...detail,silent:true}).id,first.id);assert.equal(heard.length,1);
 const second=store.websiteNotification({...detail,siteNotificationId:'second-event',silent:false});assert.equal(second.sound,true);assert.equal(store.notifications().items.length,2);assert.equal(store.data.outbox.length,0,'forwarding is explicit');
 const portable=portableWebsiteNotification(first);assert.equal(portable.origin,detail.origin);assert.equal(portable.sound,false);assert.equal(portable.hostId,detail.hostId);assert.doesNotMatch(JSON.stringify(portable),/owner-window|native-view|logical-tab|profile|site-event/);
 store.read(first.id);assert.ok(portableWebsiteNotification(store.notifications().items.find(item=>item.id===first.id)).readAt);
});
test('website forwarding waits for server support without dropping events or blocking other notifications',async t=>{
 const published=[],identity={accountId:'account',workspaceId:'workspace',origin:'https://example.test'},store=fixture(t,{identity:()=>identity,publish:async item=>{if(item.type==='website.notification')throw Object.assign(Error('Older server'),{status:422});published.push(item);}});
 store.preferences({forwardWebsiteNotifications:true});const item=store.websiteNotification(detail);await settled(store);assert.equal(store.data.outbox.length,1);assert.equal(store.data.outbox[0].item.id,item.id);assert.equal(store.data.outbox[0].item.browserIssue,undefined);
 store.add('review.required',{chatId:'synthetic',requestId:'question',requestKind:'question',preview:'Actual question'});await settled(store);assert.equal(published.length,1);assert.equal(published[0].type,'review.required');assert.equal(store.data.outbox.length,1);
 store.publish=async value=>published.push(value);await store.flush();assert.equal(store.data.outbox.length,0);assert.equal(published.at(-1).id,item.id);
});
test('stale website alerts expire from forwarding instead of producing an old reconnect backlog',async t=>{
 let now=new Date(),attempts=0;const store=fixture(t,{clock:()=>now,identity:()=>({accountId:'account',workspaceId:'workspace',origin:'https://example.test'}),publish:async()=>{attempts++;throw Object.assign(Error('Server rollout pending'),{status:422});}});
 store.preferences({forwardWebsiteNotifications:true});store.websiteNotification(detail);await settled(store);assert.equal(attempts,1);assert.equal(store.data.outbox.length,1);now=new Date(now.getTime()+5*60000+1);await store.flush();assert.equal(attempts,1);assert.equal(store.data.outbox.length,0);assert.equal(store.notifications().items.length,1,'history remains after the live forwarding window expires');
});
test('a website timestamp survives storage and forwarding without turning delayed history into a fresh alert',async t=>{
 const now=new Date(),occurredAt=new Date(now.getTime()-86400000).toISOString(),expiresAt=new Date(now.getTime()-500).toISOString(),published=[];
 const store=fixture(t,{clock:()=>now,identity:()=>({accountId:'account',workspaceId:'workspace',origin:'https://example.test'}),publish:async value=>published.push(value)});
 store.preferences({forwardWebsiteNotifications:true});
 const item=store.websiteNotification({...detail,occurredAt,expiresAt});
 await settled(store);
 assert.equal(item.createdAt,now.toISOString());
 assert.equal(item.occurredAt,occurredAt);
 assert.equal(item.expiresAt,expiresAt);
 assert.ok(notificationDeadline(item,now.getTime())<now.getTime());
 assert.equal(published[0].occurredAt,occurredAt);
 assert.equal(published[0].expiresAt,expiresAt);
 assert.equal(published[0].silent,true);
 assert.equal(published[0].browserIssue,undefined);
 assert.equal(store.notifications().items[0].readAt,undefined);
});
test('matching site alerts forward once and activate the most recently used reporting tab',async t=>{
 const published=[],store=fixture(t,{identity:()=>({accountId:'account',workspaceId:'workspace',origin:'https://example.test'}),publish:async value=>published.push(value)});
 store.preferences({forwardWebsiteNotifications:true});
 const tabs=new Map(),clicks=[];
 const sendToTab=(id,profileId=detail.profileId,origin=detail.origin)=>{
  const frame={},sender={getURL:()=>origin,mainFrame:frame,isDestroyed:()=>false,send:(channel,event)=>clicks.push({id,channel,event})};
  tabs.set(id,{id,profileId,windowId:id+'-window',view:{webContents:sender}});
  return value=>permissions.receive({sender,senderFrame:frame},value);
 };
 const notices=[],permissions=new BrowserPermissions({tabs,profileAvailable:()=>true,
  profile:()=>({settings:{notifications:[detail.origin,'https://other.example.test'].map(origin=>({origin,permission:'allow'}))}}),
  options:{onSiteNotification:item=>store.websiteNotification({...detail,siteNotificationId:item.id,profileId:item.profileId,origin:item.origin,tabId:item.tabId,title:item.title,body:item.body})},
  actions:{send:value=>notices.push(value)},changed:()=>{}});
 const first=sendToTab('first'),second=sendToTab('second');
 const alert={title:'Progress reminder',body:'Update your items.',tag:'reminder-1'};
 first({...alert,id:'page-a'});
 for(let i=0;i<5;i++)second({...alert,id:'page-b-'+i});
 sendToTab('unrelated');tabs.get('unrelated').lastTouchedAt=100;
 await settled(store);
 assert.equal(notices.length,1);
 assert.equal(published.length,1);
 assert.equal(store.notifications().items[0].browserIssue.tabId,'first');
 assert.doesNotMatch(JSON.stringify(published),/page-b-0|second-window/);
 const id=permissions.alerts[0].id;
 tabs.get('first').lastTouchedAt=1;tabs.get('second').lastTouchedAt=2;
 assert.equal(permissions.read(id,true).target.tabId,'second');
 assert.deepEqual(clicks.at(-1),{id:'second',channel:'proteus:site-notification-event',event:{id:'page-b-0',kind:'click'}});
 tabs.get('first').lastTouchedAt=3;
 assert.equal(permissions.read(id,true).target.tabId,'first');
 tabs.get('second').lastTouchedAt=4;
 const secondView=tabs.get('second').view,priorClicks=clicks.length;
 Object.assign(tabs.get('second'),{view:null,snapshot:{url:detail.origin}});
 assert.equal(permissions.read(id,true).target.tabId,'second');
 assert.equal(clicks.length,priorClicks);
 tabs.get('second').view=secondView;
 second({close:'page-b-0'});
 assert.equal(permissions.read(id,true).target.tabId,'second');
 assert.equal(clicks.length,priorClicks);
 secondView.webContents.getURL=()=> 'https://other.example.test';
 assert.equal(permissions.read(id,true).target.tabId,'first');
 secondView.webContents.getURL=()=>detail.origin;

 first({...alert,id:'page-a',renotify:true});
 second({...alert,id:'new-body',body:'A different message.'});
 second({...alert,id:'new-tag',tag:'reminder-2'});
 sendToTab('other-profile','alternate')({...alert,id:'same-profile-message'});
 sendToTab('other-origin',detail.profileId,'https://other.example.test')({...alert,id:'same-origin-message'});
 first({...alert,id:'intentional-renotify',renotify:true});
 assert.equal(notices.length,6);
 for(const item of permissions.alerts)item.at=new Date(Date.now()-31_000).toISOString();
 second({...alert,id:'later'});
 await settled(store);
 assert.equal(notices.length,7);
 assert.equal(published.length,7);
});
