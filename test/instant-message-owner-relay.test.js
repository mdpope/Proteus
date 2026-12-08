import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
const {createInstantMessageRelay}=createRequire(import.meta.url)('../desktop/features/notifications/instant-message-relay.cjs');
class Socket extends EventEmitter{static instances=[];constructor(url,options){super();this.url=url;this.options=options;this.sent=[];Socket.instances.push(this);}send(value){this.sent.push(JSON.parse(value));}close(){this.emit('close');}}
test('owner authenticates Life ticket and sends only opaque relay events to the original window',async()=>{
 Socket.instances=[];const identity={accountId:'account',sessionId:'one'},sent=[],id=randomUUID(),service=createInstantMessageRelay({identity:()=>identity,ticket:async()=>({url:'wss://relay.example/im/socket',ticket:'private-ticket'}),send:(...value)=>sent.push(value),Socket});
 assert.deepEqual(await service.start('window-a',id),{channelId:id});const socket=Socket.instances[0];socket.emit('open');assert.deepEqual(socket.sent,[{type:'authenticate',ticket:'private-ticket'}]);
 socket.emit('message',Buffer.from(JSON.stringify({type:'ready'})));socket.emit('message',Buffer.from(JSON.stringify({type:'im.message',cursor:'1',conversationId:randomUUID(),messageId:randomUUID(),parentId:null,body:'must-not-cross'})));
 assert.deepEqual(sent,[['window-a',{channelId:id,event:{type:'ready'}}]]);assert.doesNotMatch(JSON.stringify(sent),/private-ticket/);
 assert.throws(()=>service.stop('window-b',id),/another window/);identity.sessionId='two';socket.emit('message',Buffer.from('{"type":"ready"}'));assert.equal(sent.at(-1)[1].closed,true);service.close();
});
test('owner refuses caller endpoints, unsafe ticket URLs and account changes while authorizing',async()=>{
 let account={accountId:'one'},release;const pending=new Promise(resolve=>release=resolve),id=randomUUID();
 const service=createInstantMessageRelay({identity:()=>({...account}),ticket:()=>pending,send:()=>{},Socket});const start=service.start('window',id);account={accountId:'two'};release({url:'wss://relay.example/im/socket',ticket:'ticket'});await assert.rejects(start,/account changed/);
 for(const url of ['ws://localhost/im/socket','wss://relay.example/other','wss://relay.example/im/socket?token=x']){const bad=createInstantMessageRelay({identity:()=>account,ticket:async()=>({url,ticket:'secret'}),send:()=>{},Socket});await assert.rejects(bad.start('window',randomUUID()),/Invalid Life messaging relay/);}
});
