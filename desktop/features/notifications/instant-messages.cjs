const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
function createInstantMessageNotifier({identity,read,preferences,Notification,open,record=()=>{},now=Date.now}){
 const seen=new Set(),pending=new Set();
 return async detail=>{
  if(!detail||typeof detail.accountId!=='string'||!uuid.test(detail.conversationId)||!uuid.test(detail.messageId)||(detail.parentId&&!uuid.test(detail.parentId)))throw Error('Choose an exact message destination.');
  const actual=identity();if(!actual||actual.accountId!==detail.accountId)throw Error('The Life account changed.');const current=structuredClone(actual);
  const key=detail.accountId+':'+detail.messageId;if(seen.has(key)||pending.has(key))return {shown:false,duplicate:true};
  pending.add(key);
  try{
   const result=await read(detail,current);
   if(JSON.stringify(identity())!==JSON.stringify(current))throw Error('The Life account changed.');
   const message=result?.items?.find(item=>item.id===detail.messageId),raw=message?.createdAt||'',timestamp=Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?$/.test(raw)?raw.replace(' ','T')+'Z':raw);
   if(!message||!Number.isFinite(timestamp)||timestamp>now()+30000||now()-timestamp>120000)return {shown:false,stale:true};
   seen.add(key);if(seen.size>2048)seen.delete(seen.values().next().value);
   record(detail);
   const prefs=preferences();if(!prefs.systemEnabled||prefs['instant-message']===false||!Notification.isSupported())return {shown:false};
   const notice=new Notification({title:'Instant Messages',body:'New message',silent:true});
   notice.on('click',()=>{if(JSON.stringify(identity())===JSON.stringify(current))open(detail);});notice.show();
   return {shown:true,sound:prefs['instant-message-sound']!==false};
  }finally{pending.delete(key);}
 };
}
module.exports={createInstantMessageNotifier};
