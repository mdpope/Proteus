import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {ActivityStore} from '../src/services/telemetry/activity.js';
const {createInstantMessageNotifier}=createRequire(import.meta.url)('../desktop/features/notifications/instant-messages.cjs');
test('desktop notifications verify current account, authorized fresh message and deduplicate',async()=>{
 const now=Date.now(),account={accountId:'account',workspaceId:'workspace',sessionId:'one'},detail={accountId:'account',conversationId:randomUUID(),messageId:randomUUID(),parentId:null},shown=[],opened=[];
 class Notification{static isSupported(){return true;}constructor(options){this.options=options;shown.push(this);}on(_name,callback){this.click=callback;}show(){this.visible=true;}}
 const notify=createInstantMessageNotifier({identity:()=>account,preferences:()=>({systemEnabled:true}),read:async()=>({items:[{id:detail.messageId,createdAt:new Date(now).toISOString()}]}),Notification,open:item=>opened.push(item),now:()=>now});
 assert.deepEqual(await notify(detail),{shown:true,sound:true});assert.deepEqual(await notify(detail),{shown:false,duplicate:true});assert.equal(shown.length,1);shown[0].click();assert.deepEqual(opened,[detail]);
 account.sessionId='two';shown[0].click();assert.equal(opened.length,1);
 await assert.rejects(notify({...detail,accountId:'other'}),/account changed/);
});
test('desktop notifications refuse old messages, missing permission and account changes in flight',async()=>{
 const now=Date.now(),detail={accountId:'account',conversationId:randomUUID(),messageId:randomUUID()},account={accountId:'account',sessionId:'one'};let read=async()=>({items:[{id:detail.messageId,createdAt:new Date(now-121000).toISOString()}]});
 class Notification{static isSupported(){return true;}constructor(){assert.fail('No notification should be shown.');}}
 const notify=createInstantMessageNotifier({identity:()=>({...account}),preferences:()=>({systemEnabled:true}),read:(...args)=>read(...args),Notification,open:()=>{},now:()=>now});
 assert.equal((await notify(detail)).stale,true);
 read=async()=>{account.sessionId='two';return {items:[{id:detail.messageId,createdAt:new Date(now).toISOString()}]};};await assert.rejects(notify(detail),/account changed/);
});
test('verified message history is deduplicated, account-bound and respects sound and banner preferences',async t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-im-notice-')),store=new ActivityStore(home,{identity:()=>({accountId:'account'})});
 t.after(async()=>{await store.close();fs.rmSync(home,{recursive:true,force:true});});
 store.preferences({'instant-message':false,'instant-message-sound':false});
 const detail={accountId:'account',conversationId:randomUUID(),messageId:randomUUID(),parentId:null},first=store.instantMessage(detail);
 assert.equal(first.silent,true);assert.equal(first.destination.messageId,detail.messageId);assert.equal(store.instantMessage(detail).id,first.id);assert.equal(store.notifications().items.length,1);assert.equal(store.data.outbox.length,0);
 assert.throws(()=>store.instantMessage({...detail,accountId:'other'}),/account changed/);
});
