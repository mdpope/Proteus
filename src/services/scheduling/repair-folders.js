import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {addScheduleAccess,scheduleAccessBinding} from './access-overlay.js';
import {revision} from './schedules.js';

const identity=folder=>{
 const stat=fs.statSync(folder,{bigint:true});
 if(!stat.isDirectory()||fs.realpathSync(folder)!==folder)throw Error('The approved folder moved or is unavailable.');
 return `${stat.dev}:${stat.ino}`;
};
const within=(target,root)=>target===root||target.startsWith(root.endsWith(path.sep)?root:root+path.sep);

export function temporaryRepairFolders(turn){
 return (turn?.repairFolders||[]).map(grant=>{
  if(identity(grant.path)!==grant.identity)throw Error('The temporary folder was replaced. Request access again.');
  return {path:grant.path,access:grant.access};
 });
}

export async function requestScheduleRepairFolder(engine,run,turn,args){
 if(!['scheduled','manual'].includes(run.trigger)||!run.schedule.executionPermissions?.sandboxedCommands)throw Error('Schedule folder requests need a host-scoped command sandbox.');
 const {operationId,action,access,reason}=args,scope=args.scope??'turn';
 if(!['turn','schedule'].includes(scope))throw Error('Choose turn for a temporary repair or schedule for routine access.');
 const previous=run.folderAccessRequests?.[operationId];
 const view=()=>{
  if(!previous)return {operationId,status:'not-found',granted:false};
  if(previous.status==='pending'&&!turn.repairFolderRequests?.has(operationId))return {...previous,operationId,status:'interrupted',granted:false};
  if(previous.scope==='turn'&&previous.granted&&!turn.repairFolders?.some(grant=>grant.operationId===operationId))return {...previous,operationId,status:'expired',granted:false};
  return {...previous,operationId};
 };
 if(action==='status')return view();
 if(typeof args.folder!=='string'||!path.isAbsolute(args.folder)||/[\x00-\x1f\x7f]/.test(args.folder)||!['read','read-write'].includes(access)||typeof reason!=='string'||!reason.trim()||reason.length>1000||/[\x00-\x1f\x7f]/.test(reason))throw Error('Provide one existing absolute folder, access level and reason.');
 const folder=fs.realpathSync(args.folder),owner=fs.realpathSync(engine.home),user=fs.realpathSync(os.homedir());
 if(within(owner,folder)||within(folder,owner)||within(user,folder)||folder.split(path.sep).some(part=>['.git','.ssh','.agents','.aws','.codex'].includes(part.toLowerCase())))throw Error('Choose a specific workflow folder outside protected configuration and owner storage.');
 const pin=identity(folder);
 if(previous){
  if(previous.folder!==folder||previous.access!==access||previous.scope!==scope||previous.identity!==pin)throw Error('This operation ID already belongs to another folder request.');
  return view();
 }
 run.folderAccessRequests??={};
 if(Object.keys(run.folderAccessRequests).length>=100)throw Error('This run has reached its folder request limit.');
 const scheduleId=run.schedule.permissionScope?.id||run.schedule.id;
 const current=()=>engine.schedules.get(scheduleId);
 const binding=scheduleAccessBinding(engine.prepareSchedule(current()));
 const receipt={status:'pending',scope,scheduleId,folder,access,identity:pin,granted:false,requestedAt:engine.now()};
 turn.repairFolderRequests??=new Set();turn.repairFolderRequests.add(operationId);
 run.folderAccessRequests[operationId]=receipt;engine.persist(run);
 try{
  const question=`Allow ${access==='read'?'read-only':'read and write'} access to ${folder} for ${scope==='turn'?'this turn of':'future runs of'} “${run.schedule.name}” on ${os.hostname()}? ${reason} Commands still require their own approval.`;
  const answer=await engine.ask(run,{type:'permission',question,details:{kind:'folder-access',toolName:'proteus_folder_access',managedApprovalRequired:true,resolvedPath:folder,intention:question,args:{action,scope,scheduleId,folder,access,operationId}}},turn.controller.signal);
  if(answer!=='approve'){receipt.status='denied';return {...receipt,operationId};}
  const saved=current();
  if(engine.running.get(run.id)!==turn||turn.controller.signal.aborted||run.archivedAt||scheduleAccessBinding(engine.prepareSchedule(saved))!==binding||fs.realpathSync(args.folder)!==folder||identity(folder)!==pin)throw Error('The schedule, turn or folder changed during approval. Request access again.');
  if(scope==='turn'){
   turn.repairFolders??=[];
   turn.repairFolders.push({operationId,path:folder,access,identity:pin});
  }else{
   const updated=addScheduleAccess(saved,{folder:{path:folder,access}},{managedBindings:run.schedule.managedConnectionBindings});
   engine.schedules.saveAccessOverlay(scheduleId,updated.accessOverlay,revision(saved));
   receipt.scheduleGrantId=updated.accessOverlay.grants.find(grant=>!grant.revokedAt&&grant.folder?.path===folder&&grant.folder.access===access).id;
  }
  Object.assign(receipt,{status:'granted',granted:true,grantedAt:engine.now(),activation:'scoped-command',nextStep:'Use proteus_exec for the approved folder. A new command may require separate approval.'});
  return {...receipt,operationId};
 }catch(error){receipt.status=turn.controller.signal.aborted?'interrupted':'stale';throw error;}
 finally{turn.repairFolderRequests.delete(operationId);engine.persist(run);}
}
