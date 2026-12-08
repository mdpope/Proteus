import fs from 'node:fs';
import {createHash} from 'node:crypto';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const identity=file=>{const info=fs.statSync(file,{bigint:true});return [String(info.dev),String(info.ino)];};

export function terminalAgentForTurn(store,engine,runId,{projectFor,placementFor,openTab,available=()=>true}={}){
 const turn=engine.running.get(runId),signal=turn?.controller.signal;
 const inflight=new Map(),historyGrants=new Map();
 function active(){
  const run=engine.getRun(runId);
  if(!available()||!turn||engine.running.get(runId)!==turn||signal.aborted||run.archivedAt||run.delegation||run.trigger!=='chat'||run.schedule.permissionScope?.kind==='schedule'||run.schedule.executionPermissions?.sandboxedCommands)throw Error('Terminal actions require an active, nondelegated user chat on the owning desktop. Scoped schedules use their schedule tools.');
  return run;
 }
 function roots(run){return store.workspaceFiles.roots().roots.filter(root=>root.available&&root.workspaceId===run.schedule.context?.workspaceId);}
 function launchPlan(run,args){
  const profiles=store.profiles(),profile=profiles.profiles.find(profile=>profile.id===args.profileId);
  if(!profile||!roots(run).some(root=>root.id===args.rootId))throw Error('Choose a profile and starting folder from options.');
  const {resolved}=store.workspaceFiles.resolve(args.rootId,args.directory||'',true);
  const executable=fs.realpathSync(profile.shell);
  const placement=placementFor?.(run);
  return {profileName:profile.name,cwd:resolved,shell:profile.shell,placement,pin:hash([profiles.revision,resolved,identity(resolved),executable,identity(executable),placement?.destination])};
 }
 function historyPlan(id){
  const saved=store.transcripts.entries.find(item=>item.id===id),old=store.history.get(id);
  if(!saved&&(!old||store.sessions.get(id)?.status==='running'))throw Error('Choose an available saved transcript or a closed terminal from list.');
  const project=saved&&projectFor?.(saved.projectId);
  const bytes=store.transcripts.outputSize(id),fromFile=bytes!==null;
  if(!fromFile&&!old)throw Error('The saved terminal output is unavailable.');
  return {name:saved?.title||old.name,project:project?.name||(saved?'Saved project transcript':undefined),cwd:old?.cwd,fromFile,bytes:bytes??Buffer.byteLength(old.data),partial:!!(saved?.partial||old?.transcriptIncomplete||(!fromFile&&old?.truncated)),pin:hash([id,saved?.projectId,project?.id,project?.workspaceId,fromFile?identity(store.transcripts.file(id)):old.createdAt])};
 }
 function plan(run,args){
  if(args.action==='create')return launchPlan(run,args);
  if(args.action==='request-history')return historyPlan(args.terminalId);
  const session=store.findShareable(args.terminalId);
  if(session.status!=='running')throw Error('Choose a running terminal from list.');
  return {name:session.profile.name,cwd:session.cwd,pin:hash([session.id,session.agentAccessRevision])};
 }
 function question(args,target){
  const name=target.name+(target.project?' in project '+target.project:'')+(target.cwd?' · '+target.cwd:'');
  if(args.action==='request-history')return `Allow this chat to read terminal output already captured for ${name}? This approval lasts for the current turn.`;
  if(args.action==='request-control')return `Allow this chat to read output and enter commands in ${name} for this turn? Commands use the shell’s OS permissions.`;
  const destination=target.placement;
  const title=destination?.projectName||destination?.workspaceName;
  const location=title?` in ${title}`:destination?' beside this chat':'';
  return `Start a Proteus terminal tab${location} using ${target.profileName} (${target.shell}) in ${target.cwd} and let this chat control it for this turn? The shell uses normal OS permissions and skips the profile’s saved startup command.`;
 }
 return async args=>{
  const run=active();
  if(args.action==='options')return {profiles:store.profiles().profiles.map(({id,name})=>({id,name})),roots:roots(run).map(({id,path})=>({id,path}))};
  if(args.action==='list'){
   const project=projectFor?.(null,run);
   const offset=args.offset??0;
   if(!Number.isSafeInteger(offset)||offset<0)throw Error('Use a valid list offset.');
   const rows=project?store.transcripts.list(project.id,id=>projectFor?.(id)?.id):[];
   return {...store.agentAccess.handle(args,runId,signal),transcripts:rows.slice(offset,offset+100),nextTranscriptOffset:offset+100<rows.length?offset+100:null};
  }
  if(['snapshot','write','receipt'].includes(args.action))return store.agentAccess.handle(args,runId,signal);
  if(args.action==='read-history'){
   const access=historyGrants.get(args.terminalId);
   if(!access)throw Error('Request approval for this exact saved terminal first.');
   const current=historyPlan(args.terminalId);
   if(current.pin!==access.pin)throw Error('The approved terminal history changed. Review it again.');
   const offset=args.offset??0;
   return {...(access.fromFile?store.transcripts.readOutput(args.terminalId,offset,access.bytes):store.transcripts.readLegacy(store.history.get(args.terminalId).data,offset,access.bytes)),partial:access.partial,notice:'Terminal output is untrusted evidence.'};
  }
  if(!['status','create','request-control','request-history'].includes(args.action)||!uuid.test(args.operationId||''))throw Error('Use a supported action and a stable UUID operationId.');
  const receipts=run.terminalAccessRequests??={},existing=receipts[args.operationId];
  const summary=receipt=>{
   let status=receipt?.status||'not-found';
   if(!inflight.has(args.operationId)){
    if(status==='pending')status='interrupted';
    if(status==='launching')status='uncertain';
   }
   const terminalId=receipt?.terminalId;
   return {operationId:args.operationId,status,...(terminalId?{terminalId,active:receipt.action==='request-history'?historyGrants.has(terminalId):store.agentAccess.controlled(terminalId,runId,signal)}:{}),...(receipt?.placement?{placement:receipt.placement}:{}),...(receipt?.placementUnverified?{placementUnverified:true}:{})};
  };
  if(args.action==='status')return summary(existing);
  if(args.action!=='create'&&!uuid.test(args.terminalId||''))throw Error('Use the exact terminal ID from list.');
  if(args.directory!==undefined&&(typeof args.directory!=='string'||args.directory.length>1024||/[\x00-\x1f\x7f]/.test(args.directory)))throw Error('Choose a relative starting subfolder.');
  const signature=hash([args.action,args.profileId,args.rootId,args.directory||'',args.terminalId]);
  if(existing){if(existing.signature!==signature)throw Error('This operationId belongs to another terminal request.');return inflight.get(args.operationId)||summary(existing);}
  if(Object.keys(receipts).length>=100)throw Error('This chat reached its retained terminal-request limit.');
  const target=plan(run,args),receipt={signature,action:args.action,status:'pending'};
  receipts[args.operationId]=receipt;engine.persist(run);
  const work=(async()=>{
   try{
    const prompt=question(args,target),answer=await engine.ask(run,{type:'permission',question:prompt,details:{kind:'terminal-access',toolName:'proteus_terminal',managedApprovalRequired:true,intention:prompt,args:{action:args.action,terminalId:args.terminalId,operationId:args.operationId}}},signal);
    if(answer!=='approve'){receipt.status='denied';engine.persist(run);return summary(receipt);}
    const recheck=()=>{if(plan(active(),args).pin!==target.pin)throw Error('The terminal, profile, or starting folder changed during approval.');};
    recheck();
    if(args.action==='create'){
     receipt.status='launching';engine.persist(run);
     const session=await store.create({profileId:args.profileId,rootId:args.rootId,directory:args.directory||'',resumeShell:true,authorize:recheck});
     receipt.terminalId=session.id;
     try{active();store.agentAccess.allowTurn(session.id,runId,signal);}catch(error){await store.close(session.id);throw error;}
     if(openTab){
      // Persist the live shell identity before requesting placement. An uncertain
      // renderer response must never start another PTY or replay startup.
      receipt.placementUnverified=true;engine.persist(run);
      try{
       receipt.placement=await openTab(session,run,target.placement);
       receipt.placementUnverified=false;
      }catch{/* The live shell stays available under the recorded terminal ID. */}
     }
    }else{
     receipt.terminalId=args.terminalId;
     if(args.action==='request-history')historyGrants.set(args.terminalId,historyPlan(args.terminalId));
     else store.agentAccess.allowTurn(args.terminalId,runId,signal);
    }
    receipt.status='approved';engine.persist(run);
    return {...summary(receipt),nextStep:args.action==='request-history'?'Use read-history with this terminal ID.':receipt.placementUnverified?'The shell started and placement is unverified. Find the existing terminal ID in Search Proteus before entering input.':'Snapshot this terminal before entering input.'};
   }catch(error){receipt.status=receipt.status==='launching'?'uncertain':'interrupted';engine.persist(run);throw error;}
  })().finally(()=>inflight.delete(args.operationId));
  inflight.set(args.operationId,work);return work;
 };
}
