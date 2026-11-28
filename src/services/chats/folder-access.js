import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {attachmentMetadata} from './attachment-input.js';
const requests=new WeakMap();
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

// The current owner and requesting chat are captured by the tool, never supplied
// by the model. Approval always needs a human; generic saved tool rules cannot
// expand folder authority. Existing provider sandboxes refresh on the next turn.
// Queue only after the current turn settles: never kill a provider while it may
// be completing a write, and never replay its previous prompt or tool calls.
export function settleFolderAccessContinuation(engine,run,turnAttachments=[]){
 const receipts=Object.entries(run.folderAccessRequests||{}).filter(([,receipt])=>receipt.continuation?.state==='pending');
 if(!receipts.length)return;
 const profile=engine.describePermissions(run);
 const eligible=receipts.filter(([,receipt])=>receipt.granted&&profile.chatFolders.some(folder=>folder.path===receipt.folder&&(folder.access==='read-write'||folder.access===receipt.access)));
 const state=run.status!=='completed'||engine.stopping||run.archivedAt?'cancelled':!eligible.length?'revoked':run.queuedMessages?.length?'covered-by-queued-input':'queued';
 const messageId='folder-access-'+receipts[0][0];
 for(const [,receipt] of receipts)receipt.continuation={state,at:engine.now(),...(state==='queued'?{messageId}:{})};
 if(!['queued','covered-by-queued-input'].includes(state))return;
 const attachmentContext=turnAttachments.length?{chatId:run.id,providerId:run.schedule.provider,files:attachmentMetadata(turnAttachments)}:null;
 if(state==='covered-by-queued-input'&&attachmentContext&&!run.queuedMessages[0].attachmentDispatch){
  run.queuedMessages[0].folderAttachmentContext=attachmentContext;
 }
 if(state!=='queued')return;
 const prompt='Folder access approved by the user is now active for this provider turn. Continue the existing authorized task from the last checkpoint. Preserve completed work and reconcile uncertain effects before retrying; do not repeat completed actions. No new task or broader permission is granted.';
 run.queuedMessages??=[];
 run.queuedMessages.push({id:messageId,prompt,at:engine.now(),inputOrigin:'folder-access-continuation',...(attachmentContext?{folderAttachmentContext:attachmentContext}:{})});
 engine.event(run,'user',prompt,{inputOrigin:'folder-access-continuation',delivery:{id:messageId,state:'queued'}});
}
export function folderAccessTools(engine,runId){
 if(!engine||!runId)return [];
 const turn=engine.running.get(runId);
 return [{name:'proteus_folder_access',defer:'never',description:'Request exact folder access on the owning computer, with explicit human approval. Scope chat (default) grants only the requesting chat and continues it on the next provider turn. Scope workspace adds the folder to the chat’s captured execution workspace for chats using that configuration until removed. The manual path is Configuration → Working folders → Add folder, which defaults to Read & write. Agent requests state read or read-write explicitly. Grants do not select sources, grant shell or network permissions, or widen a running sandbox. Use a stable UUID operationId and status to reconcile without another prompt. Available to active nondelegated user chats.',parameters:{type:'object',properties:{action:{type:'string',enum:['request','status']},scope:{type:'string',enum:['chat','workspace']},operationId:{type:'string'},folder:{type:'string'},access:{type:'string',enum:['read','read-write']},reason:{type:'string',maxLength:1000}},required:['action','operationId'],additionalProperties:false},handler:async args=>{
  if(!turn||engine.running.get(runId)!==turn||turn.controller.signal.aborted)throw Error('This folder tool no longer belongs to an active turn.');
  return JSON.stringify(await requestFolderAccess(engine,runId,args,turn));
 }}];
}
export async function requestFolderAccess(engine,runId,args,turn=engine.running.get(runId)){
 if(!args||Object.keys(args).some(key=>!['action','operationId','scope','folder','access','reason'].includes(key)))throw Error('Choose only the folder-access request fields.');
 if(!uuid.test(args.operationId||'')||!['request','status'].includes(args.action))throw Error('Use request or status with a stable UUID operationId.');
 const scope=args.scope??'chat';
 if(!['chat','workspace'].includes(scope))throw Error('Choose chat or workspace scope.');
 const run=engine.getRun(runId);
 if(!turn||engine.running.get(runId)!==turn||turn.controller.signal.aborted||run.delegation||run.trigger!=='chat')throw Error('Folder access requires the requesting active, nondelegated user chat.');
 const receipts=run.folderAccessRequests||{},existing=receipts[args.operationId];
 let pending=requests.get(engine);if(!pending){pending=new Map();requests.set(engine,pending);}const key=runId+':'+args.operationId;
 const receiptKey=createHash('sha256').update(key).digest('hex');
 const receiptView=()=>{
  if(!existing)return {operationId:args.operationId,status:'not-found',granted:false};
  const committed=existing.scope==='workspace'&&engine.workspaceContext?.folderGrantReceipt(receiptKey);
  if(committed&&committed.signature===existing.signature)return {...existing,...committed,operationId:args.operationId,status:'granted',granted:true,activation:'next-workspace-chat'};
  return {...existing,operationId:args.operationId,...(existing.status==='pending'&&!pending.has(key)?{status:'interrupted',granted:false}:{})};
 };
 if(args.action==='status')return receiptView();
 if(typeof args.folder!=='string'||!path.isAbsolute(args.folder)||/[\x00-\x1f\x7f]/.test(args.folder)||!['read','read-write'].includes(args.access)||typeof args.reason!=='string'||!args.reason.trim()||args.reason.length>1000||/[\x00-\x1f\x7f]/.test(args.reason))throw Error('Choose an existing absolute folder, read or read-write access, and a short reason.');
 const folder=fs.realpathSync(args.folder),stat=fs.statSync(folder);if(!stat.isDirectory())throw Error('Choose an existing folder on this computer.');
 const workspaceId=run.schedule.context?.workspaceId;
 if(scope==='workspace'&&(!workspaceId||!engine.workspaceContext))throw Error('This chat has no captured execution workspace for a lasting folder grant.');
 const identity=stat.dev+':'+stat.ino;
 const signature=createHash('sha256').update(JSON.stringify([args.folder,folder,identity,args.access,args.reason,...(scope==='workspace'?[scope,workspaceId]:[])])).digest('hex');
 if(existing){if(existing.signature!==signature)throw Error('This operationId already belongs to a different folder request.');if(pending.has(key))return pending.get(key);return receiptView();}
 if(Object.keys(receipts).length>=100)throw Error('This chat has reached its retained folder-request limit. Review existing requests before adding more.');
 const context=engine.describePermissions(run),chatRevision=run.chatPermissionRevision||null;
 const workspaceConfig=scope==='workspace'?engine.workspaceContext.config():null;
 const workspace=workspaceConfig?engine.workspaceContext.scope(workspaceId,workspaceConfig):null;
 const receipt={signature,status:'pending',folder,access:args.access,granted:false,requestedAt:engine.now(),...(workspace?{scope,workspaceId,workspaceName:workspace.name,expectedRevision:workspaceConfig.revision}:{})};run.folderAccessRequests={...receipts,[args.operationId]:receipt};engine.persist(run);
 const work=(async()=>{
  const accessLabel=args.access==='read'?'read-only':'read and write';
  const question=workspace?`Add ${accessLabel} access to ${folder} in workspace “${workspace.name}” on ${os.hostname()}? ${args.reason} This folder will stay in Working folders for chats using this workspace configuration until removed.`:`Add ${accessLabel} access to ${folder} for this chat? ${args.reason} This does not change workspace defaults or grant command/network permission. Proteus will automatically continue this chat after the current turn finishes so the provider can apply the grant.`;
  let answer;try{answer=await engine.ask(run,{type:'permission',question,details:{kind:'folder-access',toolName:'proteus_folder_access',resolvedPath:folder,managedApprovalRequired:true,intention:question,args:{action:'request',folder,access:args.access,operationId:args.operationId,...(workspace?{scope,workspaceId,workspaceName:workspace.name}:{})}}},turn.controller.signal);}catch(error){receipt.status='interrupted';engine.persist(run);throw error;}
  if(answer!=='approve'){receipt.status='denied';engine.persist(run);return {operationId:args.operationId,...receipt};}
  try{
   const current=fs.realpathSync(args.folder),after=fs.statSync(current);
   if(engine.running.get(runId)!==turn||turn.controller.signal.aborted||run.archivedAt||current!==folder||!after.isDirectory()||after.dev+':'+after.ino!==identity)throw Error('The requesting turn or folder changed during approval. No folder grant was saved.');
   if(workspace){
    if(run.schedule.context?.workspaceId!==workspaceId)throw Error('The execution workspace changed during approval. No folder grant was saved.');
    const grantedAt=engine.now();
    engine.workspaceContext.grantWorkingFolder({workspaceId,folder,access:args.access,expectedRevision:workspaceConfig.revision,receiptKey,signature,grantedAt});
    Object.assign(receipt,engine.workspaceContext.folderGrantReceipt(receiptKey),{status:'granted',granted:true,activation:'next-workspace-chat'});
    engine.persist(run);engine.workspaceFolderAccessChanged?.();
    return {operationId:args.operationId,...receipt};
   }
  }catch(error){if(!receipt.granted){receipt.status='stale';engine.persist(run);}throw error;}
  engine.setChatFolder(runId,folder,args.access,false,context.id,chatRevision,true,()=>{receipt.status='granted';receipt.granted=true;receipt.grantedAt=engine.now();receipt.activation='next-provider-turn';receipt.continuation={state:'pending'};receipt.nextStep='Finish this turn after saving a checkpoint. Proteus will continue automatically with the approved folder active; no manual user message is needed.';});
  return {operationId:args.operationId,...receipt};
 })();pending.set(key,work);try{return await work;}finally{pending.delete(key);}
}
