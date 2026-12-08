const {WebSocket}=require('ws');
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
function createInstantMessageRelay({identity,ticket,send,Socket=WebSocket}){
 const sessions=new Map();
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 async function start(windowId,channelId){
  if(!uuid.test(channelId)||sessions.has(channelId))throw Error('Choose an unused messaging channel.');
  const bound=identity();if(!bound)throw Error('Connect Life before opening messaging delivery.');
  const captured=structuredClone(bound),session={windowId,channelId,captured,socket:null,closed:false};sessions.set(channelId,session);
  try{
   const result=await ticket(captured);if(session.closed||!same(identity(),captured))throw Error('The Life account changed.');
   const url=new URL(result?.url);if(url.protocol!=='wss:'||url.pathname!=='/im/socket'||url.username||url.password||url.search||url.hash||typeof result.ticket!=='string'||!result.ticket||result.ticket.length>4096)throw Error('Invalid Life messaging relay.');
   const socket=session.socket=new Socket(url.href,{maxPayload:8192,handshakeTimeout:15000});
   socket.on('open',()=>{if(!session.closed&&same(identity(),captured))socket.send(JSON.stringify({type:'authenticate',ticket:result.ticket}));else socket.close();});
   socket.on('message',raw=>{if(session.closed||!same(identity(),captured)){socket.close();return;}let event;try{event=JSON.parse(String(raw));}catch{return;}if(!['ready','im.message','im.updated','im.read'].includes(event?.type))return;const allowed=['type','cursor','conversationId','messageId','parentId','senderId','sourceDeviceId'];if(Object.keys(event).some(key=>!allowed.includes(key)))return;send(windowId,{channelId,event});});
   socket.on('error',()=>socket.close());socket.on('close',()=>{if(sessions.get(channelId)===session)sessions.delete(channelId);if(!session.closed)send(windowId,{channelId,closed:true});});
   return {channelId};
  }catch(error){sessions.delete(channelId);throw error;}
 }
 function stop(windowId,channelId){const row=sessions.get(channelId);if(!row)return {closed:true};if(row.windowId!==windowId)throw Error('This messaging channel belongs to another window.');row.closed=true;sessions.delete(channelId);row.socket?.close();return {closed:true};}
 function closeWindow(windowId){for(const row of sessions.values())if(row.windowId===windowId)stop(windowId,row.channelId);}
 function close(){for(const row of sessions.values()){row.closed=true;row.socket?.close();}sessions.clear();}
 return {start,stop,closeWindow,close};
}
module.exports={createInstantMessageRelay};
