import path from 'node:path';
import fs from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {isDataArgumentEntrypoint,validDataArgumentEntrypoint,validSourcePins} from './argv-variation.js';
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])):value;
const digest=value=>createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
function folderIdentity(folder){
 const info=fs.statSync(folder,{bigint:true});
 if(!info.isDirectory()||fs.realpathSync(folder)!==folder)throw Error('Schedule folder identity changed. Review access.');
 return String(info.dev)+':'+String(info.ino);
}
// Provider/model are implementation choices. Resource and connection selection
// are authority: changing them invalidates the overlay until explicitly reviewed.
export function scheduleAccessBinding(schedule){
 return digest({...Object.fromEntries(['id','workspace','contextSelection','workspaceSources','mcpServers','managedConnections','managedConnectionWorkspaceId'].map(key=>[key,schedule[key]??null])),source:schedule.source?{system:schedule.source.system,manifest:schedule.source.manifest}:null});
}
export function validateAccessOverlay(overlay){
 if(overlay&&Object.keys(overlay).some(key=>!['version','binding','grants','managedBindings'].includes(key)))throw Error('Invalid schedule overlay fields.');
 if(!overlay||overlay.version!==1||!/^[a-f0-9]{64}$/.test(overlay.binding||'')||!Array.isArray(overlay.grants)||overlay.grants.length>256)throw Error('Invalid schedule access overlay.');
 if(overlay.managedBindings!==undefined&&(!Array.isArray(overlay.managedBindings)||overlay.managedBindings.length>100||overlay.managedBindings.some(binding=>Object.keys(binding).length!==5||['connectionId','name','ownerId','workspaceId','configurationRevision'].some(key=>typeof binding[key]!=='string'||!binding[key]||binding[key].length>256))))throw Error('Invalid managed connection consent pins.');
 for(const grant of overlay.grants){
  if(Object.keys(grant).some(key=>!['id','approvedAt','revokedAt','folder','folderPin','rule','command','commandScope','commandEntrypoint'].includes(key)))throw Error('Schedule grants cannot contain request payloads.');
  if(grant.folderPin!==undefined&&(!grant.folder||typeof grant.folderPin!=='string'||!/^\d+:\d+$/.test(grant.folderPin)))throw Error('Invalid schedule folder identity.');
  if(typeof grant.id!=='string'||typeof grant.approvedAt!=='string'||!Number.isFinite(Date.parse(grant.approvedAt))||grant.revokedAt!==undefined&&!Number.isFinite(Date.parse(grant.revokedAt)))throw Error('Invalid schedule access consent.');
  if(grant.commandEntrypoint){
   const entry=grant.commandEntrypoint;
   const legacy=Object.keys(entry).length===5&&entry.version===1&&entry.contract==='cat-files-v1'&&path.isAbsolute(entry.executable||'')&&['scopeHash','executableSha256'].every(key=>/^[a-f0-9]{64}$/.test(entry[key]||''));
   if(grant.command||grant.commandScope||grant.folder||grant.rule||(!legacy&&!validDataArgumentEntrypoint(entry)))throw Error('Invalid declarative command consent.');
  } else if(grant.commandScope){
   const scope=grant.commandScope;
   if(grant.command||grant.folder||grant.rule||Object.keys(scope).some(key=>!['scopeHash','sourceHash','inputs'].includes(key))||!['scopeHash','sourceHash'].every(key=>/^[a-f0-9]{64}$/.test(scope[key]||''))||scope.inputs!==undefined&&!validSourcePins(scope.inputs,scope.sourceHash))throw Error('Invalid scoped workflow command consent.');
  } else if(grant.command){
   const command=grant.command;
   if(grant.folder||grant.rule||command.version!==1||Object.keys(command).some(key=>!['version','cwd','commandHash','executable','executableSha256','inputs','digest','scopeHash','sourceHash','input'].includes(key))||command.input!==undefined&&command.input!=='json-stdin'||!path.isAbsolute(command.cwd||'')||!path.isAbsolute(command.executable||'')||!['commandHash','executableSha256','digest','scopeHash','sourceHash'].every(key=>/^[a-f0-9]{64}$/.test(command[key]||''))||!Array.isArray(command.inputs)||command.inputs.length>10000||command.inputs.some(input=>Object.keys(input).some(key=>!['path','sha256'].includes(key))||!path.isAbsolute(input.path||'')||!/^[a-f0-9]{64}$/.test(input.sha256||'')))throw Error('Invalid scoped command identity.');
  } else if(grant.folder){if(!path.isAbsolute(grant.folder.path||'')||path.parse(grant.folder.path).root===grant.folder.path||!['read','read-write'].includes(grant.folder.access)||grant.rule)throw Error('Choose a narrow schedule folder.');}
  else {const rule=grant.rule;
   if(rule&&Object.entries(rule).some(([key,value])=>!['kind','server','tool','action','origin'].includes(key)||typeof value!=='string'||value.length>512||/[\x00-\x1f]/.test(value)))throw Error('Schedule rules cannot contain request payloads.');
   if(!rule||!['url','mcp','custom-tool'].includes(rule.kind)||JSON.stringify(rule).includes('*')||rule.kind==='url'&&(!/^https?:\/\//.test(rule.origin||'')||new URL(rule.origin).origin!==rule.origin)||['mcp','custom-tool'].includes(rule.kind)&&(!rule.tool||['proteus_folder_access','proteus_chats','proteus_schedules'].includes(rule.tool))||rule.kind==='mcp'&&!rule.server)throw Error('This operation needs a separately verified schedule grant. Shell access requires the verified host command identity path; raw shell rules are not captured here.');
  }
 }
}
export function addScheduleAccess(schedule,grant,{clock=()=>new Date(),managedBindings}={}){
 if(schedule.managedConnections?.length&&!managedBindings)throw Error('Capture the current managed connection bindings before saving schedule consent.');
 if(grant.folder){
  const folder=fs.realpathSync(grant.folder.path);
  grant={folder:{...grant.folder,path:folder},folderPin:folderIdentity(folder)};
 }
 const binding=scheduleAccessBinding(schedule),old=schedule.accessOverlay;
 if(old&&old.grants.some(grant=>!grant.revokedAt)&&old.binding!==binding)throw Error('Schedule resources changed. Review or revoke the previous access overlay before adding grants.');
 const overlay=old?structuredClone(old):{version:1,binding,grants:[],...(managedBindings?{managedBindings:structuredClone(managedBindings)}:{})};
 if(old&&!old.grants.some(grant=>!grant.revokedAt)){overlay.binding=binding;if(managedBindings)overlay.managedBindings=structuredClone(managedBindings);else delete overlay.managedBindings;}
 if(old&&managedBindings)assertScheduleManagedAccess(schedule,managedBindings);
 if(!overlay.grants.some(row=>!row.revokedAt&&digest({folder:row.folder,folderPin:row.folderPin,rule:row.rule,command:row.command,commandScope:row.commandScope,commandEntrypoint:row.commandEntrypoint})===digest(grant)))overlay.grants.push({...grant,id:randomUUID(),approvedAt:clock().toISOString()});
 validateAccessOverlay(overlay);return {...schedule,accessOverlay:overlay};
}
export function effectiveScheduleAccess(schedule){
 const overlay=schedule.accessOverlay;if(!overlay)return schedule.executionPermissions;
 validateAccessOverlay(overlay);
 const grants=overlay.grants.filter(grant=>!grant.revokedAt);
 if(!grants.length)return schedule.executionPermissions;
 if(schedule.managedConnections?.length&&!overlay.managedBindings)throw Error('Saved schedule access is missing managed connection identity pins. Review access.');
 if(overlay.binding!==scheduleAccessBinding(schedule))throw Error('Schedule resources changed. Review or revoke its saved access overlay before running.');
 for(const grant of grants)if(grant.folder){
  const identity=folderIdentity(grant.folder.path);
  if(grant.folderPin&&identity!==grant.folderPin)throw Error('Schedule folder identity changed. Review access.');
 }
 const explicit=schedule.executionPermissions||{};
 if(!grants.length)return schedule.executionPermissions;
 return {...explicit,folders:[...(explicit.folders||[]),...grants.flatMap(grant=>grant.folder?[grant.folder]:[])],rules:[...(explicit.rules||[]),...grants.flatMap(grant=>grant.rule?[grant.rule]:[])]};
}
export function revokeScheduleAccess(schedule,id,{clock=()=>new Date()}={}){
 const overlay=structuredClone(schedule.accessOverlay);validateAccessOverlay(overlay);
 const grant=overlay.grants.find(row=>row.id===id);if(!grant)throw Error('Schedule access grant not found.');
 grant.revokedAt??=clock().toISOString();return {...schedule,accessOverlay:overlay};
}

export function assertScheduleManagedAccess(schedule,bindings){
 const overlay=schedule.accessOverlay;if(!overlay?.grants.some(grant=>!grant.revokedAt))return;
 if(digest(overlay.managedBindings||[])!==digest(bindings))throw Error('Managed connection identity or configuration changed. Review schedule access before connecting.');
}

export function reviewFutureScheduleAccess(schedule,{revision,sourcePins=[],mcpNames=[],managed=[]}={}){
 const overlay=schedule.accessOverlay,resourceChanged=!!overlay&&overlay.binding!==scheduleAccessBinding(schedule);
 const priorConnections=overlay?.managedBindings||[];
 const connections=managed.map(({name,binding})=>({name,state:!binding?'unavailable':priorConnections.some(prior=>digest(prior)===digest(binding))?'eligible':'fresh-consent'}));
 for(const prior of priorConnections)if(!connections.some(row=>row.name===prior.name))connections.push({name:prior.name,state:'unavailable'});
 const changedConnections=connections.some(row=>row.state!=='eligible');
 const rows=(overlay?.grants||[]).filter(grant=>!grant.revokedAt).map(grant=>{
  let kind,label,folderPin,changedSources,state=resourceChanged||changedConnections?'fresh-consent':'eligible';
  if(grant.folder){
   kind='folder';label=`${grant.folder.access} · ${grant.folder.path}`;
   try{folderPin=folderIdentity(grant.folder.path);if(grant.folderPin&&folderPin!==grant.folderPin)state='fresh-consent';}
   catch{state='unavailable';}
  }else if(grant.command||grant.commandScope||grant.commandEntrypoint){
   kind='command';
   const entry=grant.commandEntrypoint;
   const pinned=grant.command|| (isDataArgumentEntrypoint(entry)?entry:null);
   label=grant.command?'Exact command · '+grant.command.executable:pinned?'Reviewed data arguments · '+pinned.executable:entry?'Read files with the approved cat executable':'Command variations in the approved sandbox';
   if(!schedule.executionPermissions?.sandboxedCommands)state='unavailable';
   else if(pinned){
    const inputs=[{path:pinned.executable,sha256:pinned.executableSha256},...pinned.inputs];
    try{
     if(inputs.some(input=>!fs.statSync(input.path).isFile()))state='unavailable';
     else if(inputs.reduce((sum,input)=>sum+fs.statSync(input.path).size,0)>288*1024*1024)state='fresh-consent';
     else {
      changedSources=inputs.filter(input=>fs.realpathSync(input.path)!==input.path||createHash('sha256').update(fs.readFileSync(input.path)).digest('hex')!==input.sha256).map(input=>input.path);
      if(changedSources.length)state='fresh-consent';
      else if(entry&&state==='eligible')state='awaiting-comparison';
     }
    }catch{state='unavailable';}
   }else if(grant.commandEntrypoint){
    try{const entry=grant.commandEntrypoint,stat=fs.statSync(entry.executable);if(!stat.isFile()||stat.size>256*1024*1024||fs.realpathSync(entry.executable)!==entry.executable||createHash('sha256').update(fs.readFileSync(entry.executable)).digest('hex')!==entry.executableSha256)state='fresh-consent';else if(state==='eligible')state='awaiting-comparison';}catch{state='unavailable';}
   }else if(state==='eligible'){
    state='awaiting-comparison';
    if(grant.commandScope.inputs){
     changedSources=[];let bytes=0;for(const input of grant.commandScope.inputs)try{const stat=fs.statSync(input.path);bytes+=stat.size;if(!stat.isFile()||bytes>32*1024*1024||fs.realpathSync(input.path)!==input.path||createHash('sha256').update(fs.readFileSync(input.path)).digest('hex')!==input.sha256)changedSources.push(input.path);}catch{changedSources.push(input.path);}
     if(changedSources.length)state='fresh-consent';
    }
   }
  }else{
   kind=grant.rule.kind;label=[grant.rule.server,grant.rule.tool||grant.rule.origin,grant.rule.action].filter(Boolean).join(' · ');
   if(kind==='mcp'&&!mcpNames.includes(grant.rule.server))state='unavailable';
  }
  return {id:grant.id,kind,label,state,...(folderPin?{folderPin}:{}),...(changedSources?.length?{changedSources}: {})};
 });
 const configured=schedule.executionPermissions||{};
 const data={revision,resourceChanged,rows,connections,configured:{mode:configured.mode||'Inherited',folders:configured.folders?.length||0,rules:configured.rules?.length||0}};
 return {...data,digest:digest({data,sourcePins,managed,mcpNames})};
}

export function applyFutureScheduleAccess(schedule,review,{action,reviewDigest,keep=[]}={}){
 if(review.digest!==reviewDigest)throw Error('The schedule or its resources changed. Open a fresh review.');
 if(!['keep','reset'].includes(action)||!Array.isArray(keep)||new Set(keep).size!==keep.length)throw Error('Choose the saved permissions to keep or reset.');
 if(action==='keep'&&keep.some(id=>!review.rows.some(row=>row.id===id&&['eligible','awaiting-comparison'].includes(row.state))))throw Error('Changed grants need fresh consent through the schedule’s normal approval workflow.');
 if(action==='reset'||!keep.length){const next={...schedule};delete next.accessOverlay;return next;}
 const overlay={...schedule.accessOverlay,grants:schedule.accessOverlay.grants.filter(grant=>grant.revokedAt||keep.includes(grant.id)).map(grant=>{
  if(!grant.folder||grant.revokedAt)return grant;
  return {...grant,folderPin:review.rows.find(row=>row.id===grant.id).folderPin};
 })};
 return {...schedule,accessOverlay:overlay};
}
