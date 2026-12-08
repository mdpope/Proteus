import {ownerScopedCommandRequest} from './scoped-command-request.js';
import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {atomicJSON,readJSON} from '../../shared/files.js';
import {commandIdentity,qualifyScopedCommandRuntime,runScopedCommand} from './host-scoped-executor.js';
import {effectiveScheduleAccess,scheduleAccessBinding} from './access-overlay.js';
import {dataArgumentEntrypoint,isDataArgumentEntrypoint,matchesCommandEntrypoint} from './argv-variation.js';
import {temporaryRepairFolders} from './repair-folders.js';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const inflight=new Map();
export function commandGrantDiagnostics(grants,identity,entrypoint){
 const rows=(grants||[]).filter(grant=>!grant.revokedAt&&(grant.commandScope||isDataArgumentEntrypoint(grant.commandEntrypoint))).map(grant=>{
  const saved=grant.commandScope||grant.commandEntrypoint,scopeChanged=saved.scopeHash!==identity.scopeHash,sourceChanged=saved.sourceHash!==identity.sourceHash;
  const changes=[];if(sourceChanged&&saved.inputs){const previous=new Map(saved.inputs.map(row=>[row.path,row.sha256])),current=new Map(identity.inputs.map(row=>[row.path,row.sha256]));for(const file of new Set([...previous.keys(),...current.keys()]))if(previous.get(file)!==current.get(file))changes.push({path:file,change:!previous.has(file)?'added':!current.has(file)?'removed':'changed'});}
  return {grantId:grant.id,scopeChanged,sourceChanged,inputContractChanged:identity.input==='json-stdin',...(isDataArgumentEntrypoint(saved)?{argumentContractChanged:!isDataArgumentEntrypoint(entrypoint)||saved.argumentHash!==entrypoint.argumentHash}:{}),sourceDetailsAvailable:!!saved.inputs,changedSources:changes.slice(0,100),truncated:changes.length>100};
 });
 return rows.sort((a,b)=>Number(a.scopeChanged)-Number(b.scopeChanged)).slice(0,10);
}
// This opt-in contract covers only the system cat binary reading regular data
// files. General interpreters and scripts retain the full-tree identity check.
export function declarativeEntrypoint(identity,argv,policy,withInput,inputs=[]){
 if(withInput||inputs.length||process.platform==='win32'||argv.length<2)return null;
 let cat;try{cat=fs.realpathSync('/bin/cat');}catch{return null;}if(identity.executable!==cat)return null;
 const files=argv.slice(1);if(files[0]==='--')files.shift();if(!files.length||files.some(value=>!value||value.startsWith('-')))return null;
 try{for(const file of files){const resolved=fs.realpathSync(path.resolve(identity.cwd,file));if(!fs.statSync(resolved).isFile()||!policy.executionPermissions.folders.some(folder=>{const rel=path.relative(folder.path,resolved);return rel===''||rel!=='..'&&!rel.startsWith('..'+path.sep)&&!path.isAbsolute(rel);}))return null;}}catch{return null;}
 return {version:1,contract:'cat-files-v1',scopeHash:identity.scopeHash,executable:identity.executable,executableSha256:identity.executableSha256};
}
export function scopedCommandTools(engine,run,signal){
 if(!run.schedule.executionPermissions?.sandboxedCommands)return [];
 return [{name:'proteus_exec',defer:'never',description:'Execute argv through the host-owned filesystem/network/process sandbox. Use for ALL commands in this scoped schedule. Native provider shell execution is unavailable. Working directory is fixed; credentials and provider environment are excluded. Supply stable operationId; repeat it only to inspect the same uncertain invocation. Explicit Allow for this schedule saves this command identity for future providers/runs. Declare additional source inputs for identity checks. Optional variableArgs declares typed date, identifier or existing data-file argument positions for the owner to review as a separate recurring command approval. Optional inputJson passes a bounded JSON object to stdin and requires separate exact consent. Use it only with a command designed to receive structured data. No shell expansion occurs.',parameters:{type:'object',properties:{operationId:{type:'string'},argv:{type:'array',minItems:1,maxItems:128,items:{type:'string'}},inputs:{type:'array',maxItems:128,items:{type:'string'}},variableArgs:{type:'array',minItems:1,maxItems:16,items:{type:'object',properties:{index:{type:'integer',minimum:1,maximum:127},type:{type:'string',enum:['date','identifier','data-file']}},required:['index','type'],additionalProperties:false}},inputJson:{type:'string',maxLength:16384},timeoutMs:{type:'integer',minimum:100,maximum:60000}},required:['operationId','argv'],additionalProperties:false},handler:async args=>{
  if(signal.aborted||engine.running.get(run.id)?.controller.signal!==signal)throw Error('Scoped command capability is no longer active.');
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(args.operationId||''))throw Error('Use a stable UUID operationId.');
  if(Object.keys(args).some(key=>!['operationId','argv','inputs','variableArgs','timeoutMs','inputJson'].includes(key)))throw Error('Unknown scoped command parameter.');
  const withInput=Object.hasOwn(args,'inputJson');
  const inputJson=args.inputJson;
  if(withInput){
   if(typeof inputJson!=='string'||Buffer.byteLength(inputJson)>16384)throw Error('JSON input is limited to 16 KiB.');
   let input;try{input=JSON.parse(inputJson);}catch{throw Error('Enter valid JSON input.');}
   if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Command input must be a JSON object.');
  }
  const key=run.id+':'+args.operationId,signature=hash(args),file=path.join(engine.home,'scoped-executions',hash(key)+'.json'),prior=readJSON(file,null);
  if(prior){if(prior.signature!==signature)throw Error('operationId belongs to different command arguments.');if(prior.state==='completed')return JSON.stringify({...prior.result,replayed:true});throw Error('Previous command outcome is uncertain. Inspect the retained receipt and workflow artifacts before another invocation.');}
  if(inflight.has(key)){const current=inflight.get(key);if(current.signature!==signature)throw Error('operationId is already in use.');return current.promise;}
  const promise=(async()=>{
   await qualifyScopedCommandRuntime();
   const live=()=>{
    if(signal.aborted||engine.running.get(run.id)?.controller.signal!==signal)throw Error('This command belongs to an active turn.');
    const current=engine.schedules.get(run.schedule.permissionScope?.id||run.schedule.id),prepared=engine.prepareSchedule?engine.prepareSchedule(current):current;
    if(scheduleAccessBinding(prepared)!==scheduleAccessBinding(run.schedule))throw Error('Schedule resources changed. Start a new run with the reviewed resources.');
    // Execution starts from the captured permissions; only explicitly approved
    // owner overlay additions may extend them during this supervised run.
    const base={...run.schedule,executionPermissions:run.schedule.scheduleAccessBasePermissions||run.schedule.executionPermissions,accessOverlay:undefined};
    // Revalidate pinned folder identities on every launch, including after an
    // approval wait. A path replaced since consent must not inherit that grant.
    const policy={...base,accessOverlay:current.accessOverlay};
    policy.executionPermissions=effectiveScheduleAccess(policy);
    const extra=temporaryRepairFolders(engine.running.get(run.id));
    if(extra.length){
     const upgraded=new Set(extra.filter(folder=>folder.access==='read-write').map(folder=>folder.path));
     policy.executionPermissions={...policy.executionPermissions,folders:[...policy.executionPermissions.folders.filter(folder=>!upgraded.has(folder.path)),...extra.filter(folder=>folder.access==='read-write'||!upgraded.has(folder.path))]};
    }
    return {current,policy,temporaryFolders:extra};
   };
   const entrypointFor=(identity,state)=>{
    const declared=dataArgumentEntrypoint(identity,args.argv,state.policy,withInput,args.variableArgs);
    if(declared)return declared;
    let previous=null;
    if(!withInput)for(const grant of state.current.accessOverlay?.grants||[]){
     const saved=grant.commandEntrypoint;
     if(grant.revokedAt||!isDataArgumentEntrypoint(saved)||saved.executable!==identity.executable||saved.cwd!==identity.cwd)continue;
     try{
      const candidate=dataArgumentEntrypoint(identity,args.argv,state.policy,false,saved.variableArgs);
      if(matchesCommandEntrypoint(saved,candidate))return candidate;
      if(candidate.argumentHash===saved.argumentHash)previous??=candidate;
     }catch{}
    }
    return previous||declarativeEntrypoint(identity,args.argv,state.policy,withInput,args.inputs||[]);
   };
   const initial=live(),identity=commandIdentity(initial.policy,args.argv,args.inputs||[],withInput),entrypoint=entrypointFor(identity,initial);
   const matches=(grant,candidate=entrypoint)=>grant.command?.digest===identity.digest||
    !withInput&&grant.commandScope?.scopeHash===identity.scopeHash&&grant.commandScope?.sourceHash===identity.sourceHash||
    matchesCommandEntrypoint(grant.commandEntrypoint,candidate);
   const granted=(state,candidate)=>state.current.accessOverlay?.grants.find(grant=>!grant.revokedAt&&matches(grant,candidate));
   const reused=granted(initial);
   let once=false;
   if(!reused){
    const grantDiagnostics=commandGrantDiagnostics(initial.current.accessOverlay?.grants,identity,entrypoint);
    const answer=await engine.ask(run,{type:'permission',question:'Allow this scoped command? '+args.argv.map(value=>JSON.stringify(value)).join(' ').slice(0,4000)+(withInput?' · accepts changing JSON input on stdin':'')+' (fixed working directory; network and credential services denied)\nSandbox folders: '+initial.policy.executionPermissions.folders.map(folder=>folder.access+' '+folder.path).join('; ').slice(0,6000)+(isDataArgumentEntrypoint(entrypoint)?'\nRequested variable arguments: '+entrypoint.variableArgs.map(row=>row.index+' ('+row.type+')').join(', '):'')+(grantDiagnostics.length?'\nSaved variation comparison: '+grantDiagnostics.map(row=>[row.scopeChanged?'sandbox changed':'sandbox matches',row.sourceChanged?'source changed':'source matches',...(row.inputContractChanged?['JSON input requires separate consent']:[]),...(row.argumentContractChanged?['fixed arguments or data positions changed']:[]),...row.changedSources.map(source=>source.change+' '+source.path),...(!row.sourceDetailsAvailable&&row.sourceChanged?['older grant has fingerprints only']:[])].join(', ')).join('; ').slice(0,6000):''),details:ownerScopedCommandRequest({kind:'scoped-command',toolName:'proteus_exec',commandIdentity:identity,...(entrypoint?{commandEntrypoint:entrypoint}:{}),grantDiagnostics,intention:withInput?'Approve this exact command with changing JSON input inside the schedule sandbox.':'Approve this exact command, executable and source-input identity inside the schedule sandbox.'})},signal);
    if(!['approve','approve-auto','approve-schedule'].includes(answer))throw Error('Scoped command denied.');once=answer!=='approve-schedule';
   }
   const before=live(),currentIdentity=commandIdentity(before.policy,args.argv,args.inputs||[],withInput);
   if(currentIdentity.digest!==identity.digest)throw Error('Command or source identity changed during approval. Review again.');
   const currentEntrypoint=entrypointFor(currentIdentity,before);
   const authorized=granted(before,currentEntrypoint);
   if(!once&&!authorized)throw Error('Schedule command grant was revoked before launch.');
   if(reused&&authorized){
    const reason=isDataArgumentEntrypoint(authorized.commandEntrypoint)?'saved command data argument positions':authorized.commandEntrypoint?'saved command entry point':authorized.commandScope?'saved sandbox command variations':'saved exact command';
    engine.recordAutomaticPermission(run,{kind:'scoped-command',toolName:'proteus_exec'},
     {reason,source:'schedule',scheduleGrantId:authorized.id});
   }
   fs.mkdirSync(path.dirname(file),{recursive:true});atomicJSON(file,{version:1,signature,state:'running',startedAt:new Date().toISOString(),commandDigest:identity.digest});
   try{
    const revocation=new AbortController(),required=before.current.accessOverlay?.grants.filter(grant=>!grant.revokedAt&&(grant.folder||!once&&matches(grant,currentEntrypoint)))||[];
    const check=()=>{try{
     const now=engine.schedules.get(before.current.id);
     if(required.some(grant=>!now.accessOverlay?.grants.some(current=>current.id===grant.id&&!current.revokedAt&&hash(current)===hash(grant))))revocation.abort();
     if(before.temporaryFolders.length){
      const current=temporaryRepairFolders(engine.running.get(run.id));
      if(before.temporaryFolders.some(folder=>!current.some(grant=>grant.path===folder.path&&grant.access===folder.access)))revocation.abort();
     }
    }catch{revocation.abort();}};
    engine.scopedCommandChecks??=new Set();engine.scopedCommandChecks.add(check);const timer=setInterval(check,500);
    let result;try{result=await runScopedCommand(before.policy,args.argv,{signal:AbortSignal.any([signal,revocation.signal]),timeoutMs:args.timeoutMs,inputJson});}finally{clearInterval(timer);engine.scopedCommandChecks.delete(check);}
    if(revocation.signal.aborted)result.revoked=true;
    atomicJSON(file,{version:1,signature,state:'completed',finishedAt:new Date().toISOString(),result});return JSON.stringify(result);
   }catch(error){atomicJSON(file,{version:1,signature,state:'uncertain',finishedAt:new Date().toISOString()});throw error;}
  })().finally(()=>inflight.delete(key));
  inflight.set(key,{signature,promise});return promise;
 }}];
}
