import {startInstantMessageDelivery} from './delivery.js';

// The renderer chooses no endpoint and never receives a Life relay ticket.
class OwnerSocket{
 constructor(){
  this.id=crypto.randomUUID();this.closed=false;
  this.unsubscribe=window.desktop.onInstantMessageRelay(value=>{if(value.channelId!==this.id||this.closed)return;if(value.closed){this.finish();return;}this.onmessage?.({data:JSON.stringify(value.event)});});
  void window.desktop.instantMessageRelay({action:'start',channelId:this.id}).then(()=>{if(this.closed){void window.desktop.instantMessageRelay({action:'stop',channelId:this.id});return;}this.onopen?.();}).catch(()=>this.finish());
 }
 send(){} // Authentication is performed solely by the owner.
 finish(){if(this.closed)return;this.closed=true;this.unsubscribe();this.onclose?.();}
 close(){if(this.closed)return;this.finish();void window.desktop.instantMessageRelay({action:'stop',channelId:this.id}).catch(()=>{});}
}
export function startDesktopInstantMessageDelivery({accountId,request,isCurrent=()=>true}={}){
 const unsubscribe=window.desktop.onInstantMessageOpen(detail=>{
  if(isCurrent()&&detail?.accountId===accountId)window.dispatchEvent(new CustomEvent('proteus-im-open',{detail}));
 });
 try{
  const ownerRequest=(command,input)=>command==='relay.ticket'?Promise.resolve({url:'wss://owner.invalid/im/socket',ticket:'owner-managed'}):request(command,input);
  const delivery=startInstantMessageDelivery({accountId,request:ownerRequest,isCurrent,WebSocketClass:OwnerSocket,onAlert:detail=>{void window.desktop.instantMessageNotification(detail).then(result=>{if(result?.shown&&result.sound&&isCurrent())void import('./chime.js').then(module=>module.playInstantMessageChime());}).catch(()=>{});}});
  return {...delivery,stop(){unsubscribe();delivery.stop();}};
 }catch(error){unsubscribe();throw error;}
}
