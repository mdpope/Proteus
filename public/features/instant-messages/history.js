const pageSize=500;

export async function readMessageHistory(request,{conversationId,parentId},current=()=>true){
  const items=[];
  let after='0';
  while(current()){
    const page=await request('messages.list',{conversationId,...(parentId?{parentId}:{}),...(after!=='0'?{after}:{})});
    if(!current())return {items:[]};
    const rows=page.items||[];
    items.push(...rows);
    if(rows.length<pageSize)return {items};
    const next=rows.at(-1)?.cursor;
    if(!/^\d{1,19}$/.test(next||'')||BigInt(next)<=BigInt(after))throw Error('Message history returned an invalid cursor.');
    after=next;
  }
  return {items:[]};
}
