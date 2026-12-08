import test from 'node:test';
import assert from 'node:assert/strict';
import {createInstantMessageDelivery,getInstantMessageDeviceId,startInstantMessageDelivery} from '../public/features/instant-messages/delivery.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
class Socket{
 static instances=[];
 constructor(url){this.url=url;this.sent=[];Socket.instances.push(this);}
 send(value){this.sent.push(JSON.parse(value));}
 close(){this.onclose?.();}
 message(value){this.onmessage?.({data:JSON.stringify(value)});}
}
const event=(cursor,messageId,extra={})=>({cursor:String(cursor),conversationId:'conversation',messageId,parentId:null,...extra});
test('delivery silently catches up, authenticates without URL credentials, and deduplicates fresh events and self echoes',async()=>{
 Socket.instances=[];const notices=[],updates=[],events=[event(1,'old')],timers=new Map();let nextTimer=0;
 const request=async(command,input)=>command==='relay.ticket'?{url:'wss://relay.example/im/socket',ticket:'secret'}:{items:events.filter(row=>Number(row.cursor)>Number(input.after))};
 const delivery=createInstantMessageDelivery({accountId:'account',deviceId:'device',request,WebSocketClass:Socket,onEvent:x=>updates.push(x),onAlert:x=>notices.push(x),setTimer:fn=>{const id=++nextTimer;timers.set(id,fn);return id;},clearTimer:id=>timers.delete(id)});
 await tick();const socket=Socket.instances[0];socket.onopen();assert.deepEqual(socket.sent,[{type:'authenticate',ticket:'secret'}]);assert.doesNotMatch(socket.url,/secret/);
 socket.message({type:'ready'});await tick();assert.deepEqual(updates.map(x=>x.messageId),['old']);assert.equal(notices.length,0);
 events.push(event(2,'new'),event(3,'mine',{senderId:'account',sourceDeviceId:'device'}),event(4,'other-device',{senderId:'account',sourceDeviceId:'other'}));
 socket.message({type:'im.message',...events[1]});socket.message({type:'im.message',...events[1]});socket.message({type:'im.message',...events[2]});socket.message({type:'im.message',...events[3]});await tick();
 assert.deepEqual(notices.map(x=>x.messageId),['new','other-device']);assert.deepEqual(updates.map(x=>x.messageId),['old','new','mine','other-device']);
 events.push({...event(5,'new'),type:'im.updated'},{...event(6,'new'),type:'im.read'});socket.message(events[4]);socket.message(events[5]);await tick();assert.deepEqual(updates.map(x=>x.messageId),['old','new','mine','other-device','new','new']);assert.equal(notices.length,2);
 socket.close();assert.equal(timers.size,1);const retry=timers.values().next().value;timers.clear();retry();await tick();Socket.instances[1].onopen();Socket.instances[1].message({type:'ready'});await tick();assert.equal(notices.length,2);delivery.stop();
});
test('invalid or insecure tickets never open a socket and device identity persists',async()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 assert.equal(getInstantMessageDeviceId(storage),getInstantMessageDeviceId(storage));Socket.instances=[];let retry;
 const delivery=createInstantMessageDelivery({accountId:'account',deviceId:'device',request:async()=>({url:'ws://relay.test/im/socket?ticket=bad',ticket:'secret'}),WebSocketClass:Socket,setTimer:fn=>(retry=fn,1),clearTimer:()=>{}});
 await tick();assert.equal(Socket.instances.length,0);assert.equal(typeof retry,'function');delivery.stop();
});
test('out-of-order socket nudges drain the ordered Life feed without losing either alert',async()=>{
 Socket.instances=[];const events=[],alerts=[],updates=[];
 const request=async(command,input)=>command==='relay.ticket'?{url:'wss://relay.example/im/socket',ticket:'t'}:{items:events.filter(row=>Number(row.cursor)>Number(input.after))};
 const delivery=createInstantMessageDelivery({accountId:'a',deviceId:'d',request,WebSocketClass:Socket,onEvent:x=>updates.push(x.messageId),onAlert:x=>alerts.push(x.messageId)});
 await tick();const socket=Socket.instances[0];socket.onopen();socket.message({type:'ready'});await tick();
 events.push(event(1,'first'),event(2,'second'));socket.message({type:'im.message',...events[1]});socket.message({type:'im.message',...events[0]});await tick();
 assert.deepEqual(updates,['first','second']);assert.deepEqual(alerts,['second','first']);assert.equal(delivery.getCursor(),'2');delivery.stop();
});
test('delivery lease holds one connection and stops without reconnect on teardown',async()=>{
 Socket.instances=[];const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},requests=[];
 const locks={request:async(name,_options,callback)=>{requests.push(name);return callback();}};
 const previous=globalThis.WebSocket;globalThis.WebSocket=Socket;
 try{
  const delivery=startInstantMessageDelivery({accountId:'account',storage,locks,target:new EventTarget(),request:async command=>command==='relay.ticket'?{url:'wss://relay.example/im/socket',ticket:'ticket'}:command==='settings.read'?{enabled:true,available:true}:{items:[]}});
  await tick();assert.deepEqual(requests,['proteus.im.delivery:account']);assert.equal(Socket.instances.length,1);delivery.stop();await delivery.task;assert.equal(Socket.instances.length,1);
 }finally{globalThis.WebSocket=previous;}
});
test('account-scoped delivery broadcasts invalidations without starting a second connection',async()=>{
 Socket.instances=[];const channels=[],values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 class Channel{constructor(name){this.name=name;channels.push(this);}postMessage(data){for(const c of channels)if(c!==this&&c.name===this.name)c.onmessage?.({data});}close(){channels.splice(channels.indexOf(this),1);}}
 const locks={request:async(_name,options,callback)=>{if(channels.length>1)return new Promise(resolve=>options.signal.addEventListener('abort',resolve,{once:true}));return callback();}},events=[],one=new EventTarget(),two=new EventTarget();two.addEventListener('proteus-im-delivery',event=>events.push(event.detail));
 const prev=globalThis.WebSocket;globalThis.WebSocket=Socket;
 const request=async(command,input)=>command==='settings.read'?{enabled:true,available:true}:command==='relay.ticket'?{url:'wss://relay.example/im/socket',ticket:'t'}:{items:input?.after==='0'?[event(1,'message')]:[]};
 try{const a=startInstantMessageDelivery({accountId:'account',request,storage,locks,target:one,Broadcast:Channel});const b=startInstantMessageDelivery({accountId:'account',request,storage,locks,target:two,Broadcast:Channel});await tick();assert.equal(Socket.instances.length,1);Socket.instances[0].onopen();Socket.instances[0].message({type:'ready'});await tick();assert.equal(events[0].messageId,'message');a.stop();b.stop();await Promise.all([a.task,b.task]);}finally{globalThis.WebSocket=prev;}
});
