const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function remoteDesktopTools(context,runId) {
 if(!context)return [];
 const {engine,identity,settings,placeViewer}=context;
 return [{
  name:'proteus_remote_desktop',defer:'auto',
  description:'List computers shared with the current Life account. Open an exact listed computer in a private viewer tab beside the initiating chat. The computer’s existing attended or managed sharing policy applies. Keep the same operation ID after an uncertain result. The tool does not share the viewer with the agent.',
  parameters:{type:'object',properties:{
   action:{type:'string',enum:['list','open','status']},deviceId:{type:'string'},operationId:{type:'string'}
  },required:['action'],additionalProperties:false},
  handler:async ({action,deviceId,operationId})=>{
   const run=engine.getRun(runId),turn=engine.running.get(runId);
   const active=()=>turn&&engine.running.get(runId)===turn&&!turn.controller.signal.aborted&&!run.archivedAt&&!run.delegation&&run.trigger==='chat';
   if(!active())throw Error('Open Remote Desktop from an active user chat.');
   const account=identity();
   if(!account)throw Error('Sign in to Life on the owning desktop.');
   const broker=await settings();
   if(action==='list')return JSON.stringify(await broker.handle({action:'viewable',identity:account}));
   if(!uuid.test(operationId||''))throw Error('Use a stable session operation ID.');
   const receipts=run.remoteDesktopRequests??={},old=receipts[operationId];
   const visible=record=>({operationId,...(record||{status:'not-found'}),...(record?.status==='connecting'?{status:'uncertain'}:{})});
   if(action==='status')return JSON.stringify(visible(old));
   if(action!=='open'||!uuid.test(deviceId||''))throw Error('Choose the exact device ID from the authorized Remote Desktop list.');
   if(old){
    if(old.deviceId!==deviceId)throw Error('This operation ID belongs to another computer.');
    return JSON.stringify(visible(old));
   }
   const {devices}=await broker.handle({action:'viewable',identity:account});
   const device=devices.find(row=>row.id===deviceId);
   if(!device||!active())throw Error('The selected computer is no longer shared with this Life account.');
   if(receipts[operationId])return JSON.stringify(visible(receipts[operationId]));
   if(Object.keys(receipts).length>=100)throw Error('This chat reached its retained Remote Desktop request limit.');
   const receipt={deviceId,name:device.name,status:'connecting'};
   receipts[operationId]=receipt;
   engine.persist(run);
   let session;
   const disconnect=async()=>{if(session)await broker.handle({action:'disconnect',identity:account,sessionId:session.id});};
   try{
    session=await broker.handle({action:'connect',identity:account,deviceId,client:'Proteus chat'});
    if(!active())throw Error('The chat turn ended before Remote Desktop could open.');
    const placement=await placeViewer(run,device,session.url,disconnect);
    Object.assign(receipt,placement,{status:session.attended?'awaiting-owner':'opened',expiresAt:session.expiresAt});
   }catch{
    receipt.status='uncertain';
    if(session)try{await disconnect();receipt.status='closed-after-error';}catch{/* Inspect the remote session before trying again. */}
   }
   engine.persist(run);
   return JSON.stringify(visible(receipt));
  }
 }];
}
