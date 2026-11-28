const isLowSurrogate=value=>value>=0xdc00&&value<=0xdfff;

export class TerminalOutputBuffer {
 constructor(maxBytes){this.maxBytes=maxBytes;this.bytes=0;this.end=0;this.chunks=[];}
 append(data){
  if(!data)return;
  const bytes=Buffer.byteLength(data);
  const last=this.chunks.at(-1);
  if(last&&last.bytes+bytes<=8192){last.data+=data;last.bytes+=bytes;}
  else this.chunks.push({data,bytes,start:this.end});
  this.bytes+=bytes;this.end+=data.length;
  while(this.bytes>this.maxBytes){
   const first=this.chunks[0],excess=this.bytes-this.maxBytes;
   if(this.chunks.length>1){
    this.chunks.shift();this.bytes-=first.bytes;
   }else{
    const buffer=Buffer.from(first.data);
    let start=excess;
    while((buffer[start]&0xc0)===0x80)start++;
    const data=buffer.toString('utf8',start);
    this.chunks[0]={data,bytes:buffer.length-start,start:first.start+first.data.length-data.length};
    this.bytes-=start;
   }
  }
 }
 get start(){return this.chunks[0]?.start??this.end;}
 get data(){return this.chunks.map(chunk=>chunk.data).join('');}
 frame(cursor,maxUnits){
  const reset=!Number.isSafeInteger(cursor)||cursor<this.start||cursor>this.end;
  let from=reset?Math.max(this.start,this.end-maxUnits):cursor;
  let to=Math.min(this.end,from+maxUnits);
  if(isLowSurrogate(this.unitAt(from)))from++;
  if(isLowSurrogate(this.unitAt(to)))to--;
  const data=this.chunks.filter(row=>row.start+row.data.length>from&&row.start<to)
   .map(row=>row.data.slice(Math.max(0,from-row.start),to-row.start)).join('');
  return {data,cursor:to,reset,more:to<this.end,gap:reset&&Number.isSafeInteger(cursor)};
 }
 unitAt(index){
  const row=this.chunks.find(row=>index>=row.start&&index<row.start+row.data.length);
  return row?.data.charCodeAt(index-row.start);
 }
}
