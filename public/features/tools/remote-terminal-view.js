const POLL_MS=250, INPUT_LIMIT=16*1024;

export function remoteTerminalView({request,shown,update,failed}){
 let cursor, pollTimer, inputTimer, input='', reading=false, writing=false, stopped=false;
 const read=async()=>{
  if(stopped||reading||!shown())return;
  reading=true;
  try{
   const result=await request('read',{cursor});
   if(stopped)return;
   cursor=result.cursor;
   update(result);
   if(result.session.status==='running')pollTimer=setTimeout(read,result.more?0:POLL_MS);
  }catch(error){if(!stopped){stop();failed(error);}}
  finally{reading=false;}
 };
 async function send(){
  if(stopped||writing||!input)return;
  if(!shown()){input='';return;}
  writing=true;
  let length=Math.min(INPUT_LIMIT,input.length);
  if(/^[\uDC00-\uDFFF]$/.test(input[length]||''))length--;
  const data=input.slice(0,length);input=input.slice(length);
  try{await request('input',{data});}
  catch(error){if(!stopped){stop();failed(Error('Terminal input was interrupted. Check the shell before entering it again. '+error.message));}}
  finally{writing=false;if(!stopped&&input)inputTimer=setTimeout(send,15);}
 }
 function stop(){stopped=true;clearTimeout(pollTimer);clearTimeout(inputTimer);input='';}
 return {
  start(initialCursor){cursor=initialCursor;void read();},
  resume(){clearTimeout(pollTimer);void read();},
  type(data){
   if(stopped)return;
   if(input.length+data.length>4*INPUT_LIMIT){stop();failed(Error('Too much terminal input is waiting. Reconnect and check the shell before entering more.'));return;}
   input+=data;
   clearTimeout(inputTimer);inputTimer=setTimeout(send,15);
  },
  stop,
 };
}
