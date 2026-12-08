// Life owns the message history; the relay carries only opaque invalidations.
const deviceKey='proteus.push.device';
export function getInstantMessageDeviceId(storage=globalThis.localStorage){
 let id=storage.getItem(deviceKey);
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id||'')){id=crypto.randomUUID();storage.setItem(deviceKey,id);}
 return id;
}
const validEvent=row=>row&&/^[0-9]+$/.test(String(row.cursor))&&typeof row.conversationId==='string'&&typeof row.messageId==='string'&&(!row.parentId||typeof row.parentId==='string');
export function createInstantMessageDelivery({accountId,deviceId,request,WebSocketClass=globalThis.WebSocket,onEvent=()=>{},onAlert=()=>{},setTimer=setTimeout,clearTimer=clearTimeout}={}){
 if(!accountId||!deviceId||!request)throw Error('Messaging delivery needs a captured account and device.');
 let closed=false,socket=null,timer=null,cursor='0',generation=0,delay=1000,sequence=Promise.resolve();const seen=new Set(),alerted=new Set();
 const remember=id=>{if(seen.has(id))return false;seen.add(id);if(seen.size>2048)seen.delete(seen.values().next().value);return true;};
 const advance=row=>{if(BigInt(String(row.cursor))>BigInt(cursor))cursor=String(row.cursor);};
 const deliver=row=>{
  if(!validEvent(row))return;advance(row);if(!remember(row.type==='im.updated'||row.type==='im.read'?row.type+':'+row.cursor:row.messageId))return;
  const detail={accountId,conversationId:row.conversationId,messageId:row.messageId,parentId:row.parentId||null};
  onEvent(detail);
 };
 async function catchup(){
  for(let page=0;page<1000&&!closed;page++){
   const result=await request('events.list',{after:cursor});if(closed)return;
   if(!Array.isArray(result?.items)||result.items.some(row=>!validEvent(row)))throw Error('Invalid messaging event page.');
   const prior=cursor;for(const row of result.items)deliver(row);
   if(result.items.length<100)return;
   if(prior===cursor)throw Error('Messaging event cursor did not advance.');
  }
  if(!closed)throw Error('Messaging catch-up exceeded its page limit.');
 }
 function retry(){if(closed||timer)return;const wait=delay;delay=Math.min(delay*2,60000);timer=setTimer(()=>{timer=null;void connect();},wait);}
 async function connect(){
  const epoch=++generation;let client;
  try{
   const ticket=await request('relay.ticket',{});if(closed||epoch!==generation)return;
   const url=new URL(ticket?.url);if(url.protocol!=='wss:'||url.username||url.password||url.search||url.hash||!ticket.ticket)throw Error('Invalid messaging relay ticket.');
   client=new WebSocketClass(url.href);socket=client;let ready=false,baseline='0';const handshake=setTimer(()=>client.close(),15000);
   client.onopen=()=>{if(!closed&&epoch===generation)client.send(JSON.stringify({type:'authenticate',ticket:ticket.ticket}));};
   client.onmessage=event=>{
    if(closed||epoch!==generation)return;let value;try{value=JSON.parse(event.data);}catch{return;}
    if(value?.type==='ready'&&!ready){clearTimer(handshake);ready=true;sequence=sequence.then(async()=>{await catchup();if(closed||epoch!==generation)return;baseline=cursor;delay=1000;}).catch(()=>client.close());return;}
    if(!['im.message','im.updated','im.read'].includes(value?.type)||!validEvent(value))return;
    if(!ready)return;
    sequence=sequence.then(async()=>{
     await catchup();if(closed||epoch!==generation)return;
     // Socket frames are nudges, not ordered checkpoints. Life's paged feed is
     // the sole cursor authority; concurrent sends may arrive out of order.
     if(value.type!=='im.message'||BigInt(String(value.cursor))<=BigInt(baseline)||alerted.has(value.messageId)||value.senderId===accountId&&(!value.sourceDeviceId||value.sourceDeviceId===deviceId))return;
     alerted.add(value.messageId);if(alerted.size>2048)alerted.delete(alerted.values().next().value);
     onAlert({accountId,conversationId:value.conversationId,messageId:value.messageId,parentId:value.parentId||null});
    }).catch(()=>client.close());
   };
   client.onerror=()=>client.close();client.onclose=()=>{clearTimer(handshake);if(socket===client)socket=null;if(epoch===generation)retry();};
  }catch{if(client)client.close();else retry();}
 }
 void connect();
 return {stop(){closed=true;generation++;if(timer)clearTimer(timer);timer=null;socket?.close();socket=null;},getCursor(){return cursor;}};
}

// One active connection per account and browser profile. Waiting windows acquire
// the lease when its owner closes, and reconcile missed events without alerts.
export function startInstantMessageDelivery({accountId,request,onAlert=()=>{},isCurrent=()=>true,locks=globalThis.navigator?.locks,storage=globalThis.localStorage,target=globalThis.window,Broadcast=globalThis.BroadcastChannel,WebSocketClass=globalThis.WebSocket}={}){
 if(!locks?.request)throw Error('This browser cannot coordinate Instant Messages delivery across windows.');
 const controller=new AbortController(),deviceId=getInstantMessageDeviceId(storage),channel=Broadcast?new Broadcast('proteus.im.delivery:'+accountId):null;let delivery,release,hasStopped=false;
 const viewId=crypto.randomUUID(),visibility=new Map(),doc=target.document;let lastInput=Date.now();
 const reportVisibility=()=>{const row={kind:'presence',viewId,visible:doc?.visibilityState!=='hidden'&&Date.now()-lastInput<300000,at:Date.now()};visibility.set(viewId,row);channel?.postMessage(row);};
 const interaction=()=>{lastInput=Date.now();reportVisibility();};
 const dispatch=detail=>{if(isCurrent()&&detail?.accountId===accountId&&validEvent({...detail,cursor:'0'}))target.dispatchEvent(new CustomEvent('proteus-im-delivery',{detail}));};
 if(channel)channel.onmessage=event=>{const row=event.data;if(row?.kind==='event')dispatch(row.detail);else if(row?.kind==='presence'&&typeof row.viewId==='string'&&typeof row.visible==='boolean'&&Number.isFinite(row.at))visibility.set(row.viewId,row);else if(row?.kind==='disabled'){target.dispatchEvent(new CustomEvent('proteus-im-disabled',{detail:{accountId}}));stop();}};
 reportVisibility();doc?.addEventListener('visibilitychange',reportVisibility);for(const name of ['pointerdown','keydown','wheel','touchstart'])doc?.addEventListener(name,interaction,{passive:true});const visibilityTimer=setInterval(reportVisibility,30000);
 const stopped=new Promise(resolve=>{release=resolve;});
 const task=locks.request('proteus.im.delivery:'+accountId,{signal:controller.signal},async()=>{
  if(controller.signal.aborted||!isCurrent())return;
  delivery=createInstantMessageDelivery({accountId,deviceId,request,WebSocketClass,
   onEvent:detail=>{if(isCurrent()){dispatch(detail);channel?.postMessage({kind:'event',detail});}},
   onAlert:detail=>{if(isCurrent())onAlert(detail);}});
  let heartbeating=false,heartbeatTask=Promise.resolve();
  const heartbeat=()=>{if(heartbeating||hasStopped)return;heartbeating=true;heartbeatTask=(async()=>{const settings=await request('settings.read',{});if(hasStopped)return;if(!settings?.enabled||!settings?.available){channel?.postMessage({kind:'disabled'});target.dispatchEvent(new CustomEvent('proteus-im-disabled',{detail:{accountId}}));stop();return;}const now=Date.now();for(const [id,row] of visibility)if(now-row.at>90000)visibility.delete(id);await request('presence.update',{deviceId,active:[...visibility.values()].some(row=>row.visible)});})().catch(()=>{}).finally(()=>{heartbeating=false;});};
  heartbeat();const heartbeatTimer=setInterval(heartbeat,40000);
  await stopped;clearInterval(heartbeatTimer);delivery.stop();delivery=null;
  let timeout;try{await Promise.race([heartbeatTask,new Promise(resolve=>{timeout=setTimeout(resolve,2000);})]);}finally{clearTimeout(timeout);}
  try{await Promise.race([request('presence.update',{deviceId,active:false}).catch(()=>{}),new Promise(resolve=>{timeout=setTimeout(resolve,2000);})]);}finally{clearTimeout(timeout);}
 }).catch(error=>{if(!controller.signal.aborted)throw error;});
 task.catch(()=>{});
 function stop(){if(hasStopped)return;hasStopped=true;controller.abort();delivery?.stop();clearInterval(visibilityTimer);doc?.removeEventListener('visibilitychange',reportVisibility);for(const name of ['pointerdown','keydown','wheel','touchstart'])doc?.removeEventListener(name,interaction);channel?.postMessage({kind:'presence',viewId,visible:false,at:Date.now()});channel?.close();release();}
 return {deviceId,task,stop};
}
