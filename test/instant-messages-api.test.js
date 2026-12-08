import test from 'node:test';
import assert from 'node:assert/strict';
import {LifeAPI} from '../src/services/life/life-api.js';
import {readMessageHistory} from '../public/features/instant-messages/history.js';

const accountId='a'.repeat(64),origin='https://life.example.test';
const credential={origin,clientId:'public',accessToken:'access',refreshToken:'refresh',expiresAt:Date.now()+3600000,accountId,workspaceId:'1'};
const vault={exists:()=>true,load:()=>credential,save(){},clear(){}};
const conversationId='12345678-1234-4234-8234-123456789abc',messageId='abcdefab-1234-4234-8234-123456789abc';
test('Instant Messages proxy binds account and permits only scoped operations',async()=>{
 const calls=[],api=new LifeAPI({vault,fetch:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify({items:[]}),{headers:{'Content-Type':'application/json'}});}});api.load();const identity=api.identity();
 await assert.rejects(api.instantMessages('messages.list',{conversationId:'../settings'},identity),/valid conversation/);
 await assert.rejects(api.instantMessages('arbitrary',{},identity),/Unknown/);
 await assert.rejects(api.instantMessages('settings.read',{}, {...identity,accountId:'other'}),/earlier/);
 assert.equal(calls.length,0);
 await api.instantMessages('settings.update',{enabled:true},identity);
 assert.equal(calls[0].url,origin+'/api/v1/app/im/settings');assert.equal(calls[0].options.method,'PUT');assert.deepEqual(JSON.parse(calls[0].options.body),{enabled:true});
 await api.instantMessages('messages.send',{conversationId,id:messageId,body:'hello',parentId:messageId},identity);
 assert.equal(calls[1].url,origin+'/api/v1/app/im/conversations/'+conversationId+'/messages');assert.deepEqual(JSON.parse(calls[1].options.body),{id:messageId,body:'hello',parentId:messageId});
 await api.instantMessages('messages.list',{conversationId,parentId:messageId},identity);
 assert.equal(calls[2].url,origin+'/api/v1/app/im/conversations/'+conversationId+'/messages?parentId='+messageId);
 await api.instantMessages('friends.accept',{id:'12'},identity);assert.equal(calls[3].url,origin+'/api/v1/app/im/friends/12/accept');
 await assert.rejects(api.instantMessages('friends.accept',{id:'../12'},identity),/valid invitation/);
});

test('history follows the authorized cursor into message 501 and retains the thread scope',async()=>{
 const calls=[],api=new LifeAPI({vault,fetch:async url=>{
  const href=new URL(url);calls.push(href);
  const items=href.searchParams.has('after')?[{id:'message-501',cursor:'501'}]:
   Array.from({length:500},(_value,index)=>({id:'message-'+(index+1),cursor:String(index+1)}));
  return new Response(JSON.stringify({items}),{headers:{'Content-Type':'application/json'}});
 }});api.load();const identity=api.identity();
 const result=await readMessageHistory((command,input)=>api.instantMessages(command,input,identity),{conversationId,parentId:messageId});
 assert.equal(result.items.length,501);
 assert.equal(result.items.at(-1).id,'message-501');
 assert.deepEqual(calls.map(url=>[url.searchParams.get('parentId'),url.searchParams.get('after')]),[[messageId,null],[messageId,'500']]);
});
