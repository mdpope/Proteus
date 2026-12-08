// The owner supplies these roots. Coordinators never supply deletion paths or a
// privileged shell. The same plan/apply boundary supports a one-time old-client
// bootstrap from the reviewed source CLI.
const fs=require('node:fs'),path=require('node:path');
const {atomic,digest,fileDigest,tree,inspectPackage,recoveryPolicy,readJob,excluded}=require('./update-package.cjs');
const {inventoryStorage,retireStaging}=require('./update-storage.cjs');
const updateRetirement=require('./update-retirement.cjs');

function directory(file){
 const resolved=path.resolve(file),info=fs.lstatSync(resolved);
 if(!info.isDirectory()||info.isSymbolicLink()||fs.realpathSync(resolved)!==resolved)throw Error('Maintenance requires canonical ordinary directories.');
 return resolved;
}
function ordinaryPath(file){
 let current=path.resolve(file);
 for(;;){if(fs.existsSync(current)&&fs.lstatSync(current).isSymbolicLink())throw Error('Maintenance paths must not traverse symbolic links.');const parent=path.dirname(current);if(parent===current)break;current=parent;}
 return path.resolve(file);
}
function json(file){
 ordinaryPath(file);const info=fs.lstatSync(file);
 if(!info.isFile()||info.size>1024*1024)throw Error('Maintenance metadata must be a bounded ordinary file.');
 return JSON.parse(fs.readFileSync(file,'utf8'));
}
function binding(root,{home,installation,browserHome,platform=process.platform}){
 home=directory(home);installation=directory(installation);if(browserHome)browserHome=directory(browserHome);
 const expected=path.join(path.dirname(home),'Proteus Updates',digest(home+'\0'+installation).slice(0,24));
 if(path.resolve(root)!==expected)throw Error('Maintenance is bound to this installation and data home.');
 ordinaryPath(root);return {home,installation,browserHome,platform,updates:root};
}
function verifyGeneration(row,owner,{inspect=inspectPackage}={}){
 const base=directory(row.directory),receiptFile=path.join(base,'recovery.json');
 if([owner.home,owner.browserHome,owner.installation].filter(Boolean).some(live=>base===live||base.startsWith(live+path.sep)||live.startsWith(base+path.sep)))throw Error('Recovery generation overlaps live application data.');
 if(owner.updates&&base.startsWith(owner.updates+path.sep)&&!base.startsWith(path.join(owner.updates,'recoveries')+path.sep))throw Error('Recovery generation overlaps updater state.');
 if(row.receiptFile&&row.receiptFile!==receiptFile)throw Error('Recovery receipt escaped its generation.');
 const receipt=json(receiptFile),receiptHash=fileDigest(receiptFile);
 if(row.receiptHash&&row.receiptHash!==receiptHash)throw Error('A retained recovery receipt changed.');
 if(receipt.schemaVersion!==1||receipt.verified!==true||receipt.previous?.bundle!==owner.installation||!['Proteus','Proteus.app'].includes(receipt.app)||!Array.isArray(receipt.roots)||!receipt.roots.length)throw Error('Recovery receipt does not bind this installation and its data.');
 const expected=[...new Set([owner.home,owner.browserHome].filter(Boolean))].filter(root=>![owner.home,owner.browserHome].some(parent=>parent&&parent!==root&&root.startsWith(parent+path.sep)));
 if(JSON.stringify(receipt.roots.map(row=>row.root).sort())!==JSON.stringify(expected.sort()))throw Error('Recovery receipt does not cover the current data and browser homes.');
 const app=directory(path.join(base,receipt.app)),actual=inspect(app,{platform:owner.platform});
 if(actual.hash!==receipt.previous.hash||receipt.previous.installationHash&&actual.installationHash!==receipt.previous.installationHash||actual.sourceFingerprint!==receipt.previous.sourceFingerprint||JSON.stringify(actual.signing)!==JSON.stringify(receipt.previous.signing)||receipt.previous.installer&&actual.installer?.sha256!==receipt.previous.installer.sha256)throw Error('Recovery application differs from its receipt.');
 if(receipt.roots.some(snapshot=>!/^[a-f0-9]{64}$/.test(snapshot.hash||'')))throw Error('Recovery data differs from its receipt.');
 const {verifiedArchive,verifyData}=require('./recovery-archive.cjs'),compressedData=verifiedArchive(base,receiptHash);
 if(!compressedData)verifyData(base,receipt);
 if(!Number.isFinite(Date.parse(row.at||receipt.at)))throw Error('Recovery receipt has no valid capture date.');
 return {...row,directory:base,receiptFile,receiptHash,at:row.at||receipt.at,verified:true,applicationHash:actual.hash,...(compressedData?{compressedData}:{})};
}
function maintenanceRetirements(root,owner,issues){
 const base=ordinaryPath(path.join(root,'maintenance')),result=[];
 if(!fs.existsSync(base))return result;
 const entries=fs.readdirSync(directory(base));if(entries.length>1000)throw Error('Maintenance history exceeds 1,000 operations.');
 for(const name of entries){
  const operation=path.join(base,name),intentFile=path.join(operation,'recovery-retirement-intent.json');
  try{
   directory(operation);if(!fs.existsSync(intentFile))continue;
   const intent=json(intentFile),intentHash=fileDigest(intentFile),inventory=intent.inventory;
   if(!/^[a-f0-9]{64}$/.test(name)||intent.schemaVersion!==1||intent.planDigest!==name||intent.policyBefore?.home!==owner.home||intent.policyBefore?.installation!==owner.installation||inventory?.home!==owner.home||inventory?.installation!==owner.installation||!Array.isArray(inventory.generations)||!Array.isArray(intent.retiredReceipts)||!intent.retiredReceipts.length||intent.retiredReceipts.length>100)throw Error('Maintenance retirement intent does not bind this installation.');
   const targets=intent.retiredReceipts.map(archived=>{
    const row=inventory.generations.find(row=>row.id===archived.id&&row.directory===archived.directory);
    if(!row||row.receiptHash!==archived.receiptHash||typeof archived.raw!=='string'||digest(archived.raw)!==row.receiptHash||JSON.stringify(JSON.parse(archived.raw))!==JSON.stringify(archived.receipt))throw Error('Archived recovery receipt differs from its retirement intent.');
    return {id:row.id,directory:row.directory};
   });
   if(new Set(targets.map(row=>row.id)).size!==targets.length)throw Error('Retirement intent has duplicate generation identities.');
   const receiptFile=path.join(operation,'recovery-retirement.json'),complete=fs.existsSync(receiptFile);
   let receiptHash=null;
   if(complete){
    const receipt=json(receiptFile),expected=targets.map(row=>row.id).sort();
    if(receipt.schemaVersion!==1||receipt.planDigest!==name||receipt.intentHash!==intentHash||JSON.stringify(receipt.retired?.slice().sort())!==JSON.stringify(expected)||JSON.stringify(receipt.retained?.slice().sort())!==JSON.stringify(inventory.generations.filter(row=>!expected.includes(row.id)).map(row=>row.id).sort()))throw Error('Maintenance retirement completion differs from its intent.');
    receiptHash=fileDigest(receiptFile);
   }else issues.push({kind:'interrupted-retirement',planDigest:name,intentFile,error:'A prior recovery retirement needs receipt-based reconciliation before further maintenance.'});
   result.push({planDigest:name,intentFile,intentHash,receiptHash,complete,targets});
  }catch(error){issues.push({kind:'maintenance-history',directory:operation,error:error.message});}
 }
 return result;
}
function maintenancePlan(root,options={},dependencies={}){
 const owner=binding(root,options),policyFile=ordinaryPath(path.join(root,'recovery-policy.json')),policyHash=fs.existsSync(policyFile)?fileDigest(policyFile):null;
 const issues=[],missing=[],verified=[],discovered=[],jobs=[],obsolete=[],pendingUpdateRetirements=[];
 let policy;
 try{policy=recoveryPolicy(policyFile,owner);}catch(error){issues.push({kind:'policy',error:error.message});}
 const retirements=maintenanceRetirements(root,owner,issues),retiredBy=new Map(retirements.flatMap(operation=>operation.targets.map(row=>[row.directory,operation])));
 const jobsRoot=path.join(root,'jobs');
 if(fs.existsSync(jobsRoot))for(const name of fs.readdirSync(directory(jobsRoot))){
  try{
   const file=ordinaryPath(path.join(jobsRoot,name,'job.json')),job=readJob(file);
   if(job.home!==owner.home||job.installation!==owner.installation||!updateRetirement.pending(job))continue;
   if(job.phase!=='complete')throw Error('Finish the owning update before continuing recovery cleanup.');
   const review=updateRetirement.inspectRetirement(job,dependencies);
   const targets=review.targets.map(row=>({id:row.id,directory:row.directory,exists:row.exists,remaining:row.remaining,partial:row.remaining<row.originalFiles}));
   pendingUpdateRetirements.push({jobId:job.id,jobRevision:job.revision,intentHash:review.intentHash,targets,progress:updateRetirement.status(job)});
   for(const row of targets)retiredBy.set(row.directory,{complete:false});
  }catch(error){issues.push({kind:'update-retirement',id:name,error:error.message});}
 }
 if(pendingUpdateRetirements.length>1)issues.push({kind:'update-retirement',error:'More than one update has incomplete recovery cleanup. Preserve their records for inspection.'});
 // Only previously inventoried roots and this installation's managed root are
 // scanned. External legacy roots enter through the explicit bootstrap CLI.
 if(!Array.isArray(policy?.audit?.recoveryRoots||[])||!Array.isArray(options.recoveryRoots||[]))throw Error('Recovery roots must be a list.');
 const roots=[...new Set([path.join(root,'recoveries'),...(policy?.generations||[]).map(row=>path.dirname(row.directory)),...(policy?.audit?.recoveryRoots||[]),...(options.recoveryRoots||[])])].map(ordinaryPath);
 if(roots.length>32)throw Error('Maintenance supports at most 32 recorded recovery roots.');
 for(const scan of roots)if([owner.home,owner.browserHome,owner.installation,root].filter(Boolean).some(protectedRoot=>scan===protectedRoot||protectedRoot.startsWith(scan+path.sep)||scan.startsWith(protectedRoot+path.sep)&&scan!==path.join(root,'recoveries')))throw Error('A recovery scan overlaps live application data or maintenance state.');
 const known=new Map((policy?.generations||[]).map(row=>[row.directory,row]));
 for(const row of known.values()){
  try{
   const retirement=retiredBy.get(row.directory);
   if(retirement){if(retirement.complete)issues.push({kind:'retirement-policy',directory:row.directory,error:'A completed retirement is still listed in the recovery policy; preserve it for reconciliation.'});continue;}
   ordinaryPath(row.directory);
   if(!fs.existsSync(row.directory)){missing.push({...row,available:false});continue;}
   verified.push(verifyGeneration(row,owner,dependencies));
  }catch(error){issues.push({kind:'recovery',directory:row.directory,error:error.message});}
 }
 if(fs.existsSync(jobsRoot))for(const name of fs.readdirSync(directory(jobsRoot))){
  try{
   const file=path.join(jobsRoot,name,'job.json');ordinaryPath(file);const job=readJob(file);
   if(job.home!==owner.home||job.installation!==owner.installation)throw Error('Update journal belongs to another installation.');
   const resolution=job.phase==='attention'?require('./attention-reconciliation.cjs').readAttentionResolution(job,owner):null;
   if(resolution?.kind==='superseded-failed-update'&&resolution.obsoleteRecovery){
    const row=resolution.obsoleteRecovery;ordinaryPath(row.directory);
    if(row.directory!==path.join(root,'recoveries',job.id))throw Error('The obsolete recovery escaped its owning attempt.');
    const intentFile=path.join(path.dirname(file),'obsolete-recovery-retirement.json');
    if(fs.existsSync(row.directory)){
     directory(row.directory);
     if(tree(row.directory).hash!==row.hash)throw Error('The obsolete recovery changed after reconciliation.');
     obsolete.push({...row,id:job.id,jobHash:fileDigest(file),resolutionHash:resolution.receiptHash});
    }else if(!fs.existsSync(intentFile)||json(intentFile).resolutionHash!==resolution.receiptHash)throw Error('The obsolete recovery disappeared without a retirement receipt.');
   }
   jobs.push({...job,attentionResolutionHash:resolution?.receiptHash||null});
   if(!['complete','cancelled'].includes(job.phase)&&!resolution)issues.push({kind:'active-update',id:job.id,phase:job.phase,error:'Finish or reconcile the current update before maintenance.'});
  }catch(error){issues.push({kind:'journal',id:name,error:error.message});}
 }
 for(const scan of roots){
  if(!fs.existsSync(scan))continue;
  const entries=fs.readdirSync(directory(scan),{withFileTypes:true});if(entries.length>1000)throw Error('Recovery scan exceeds 1,000 entries.');
  for(const entry of entries){
   const location=path.join(scan,entry.name);if(known.has(location)||retiredBy.has(location)||obsolete.some(row=>row.directory===location))continue;
   try{
    if(!entry.isDirectory()||entry.isSymbolicLink())throw Error('Unrecognized recovery entry was preserved.');
    const job=jobs.find(job=>job.recovery===location);
    if(!job||job.phase!=='complete'||job.failedBeforeReplacement)throw Error('Unregistered recovery has no completed owning update journal.');
    const row=verifyGeneration({id:job.id,directory:location,eligible:true},owner,dependencies);
    verified.push(row);discovered.push(row.id);
   }catch(error){issues.push({kind:'unregistered-recovery',directory:location,error:error.message});}
  }
 }
 if(missing.length&&!verified.length)issues.push({kind:'missing-recovery',error:'No complete recovery generation survives. Preserve the inventory and establish recovery protection before reconciliation.'});
 let storage;
 try{storage=inventoryStorage(root,owner);}catch(error){issues.push({kind:'storage',error:error.message});}
 // Preserve the newest two complete generations. Unresolved generations never
 // become eligible merely because maintenance found their files.
 const ordered=verified.slice().sort((a,b)=>b.at.localeCompare(a.at)),retire=ordered.slice(2).filter(row=>row.eligible===true).map(row=>row.id);
 if(obsolete.length&&verified.length<2)issues.push({kind:'obsolete-recovery',error:'Two verified recovery generations must survive obsolete-attempt cleanup.'});
 const state={owner,policyHash,roots,missing,verified,discovered,retire,obsolete,retirements,pendingUpdateRetirements,issues,jobs:jobs.map(job=>({id:job.id,revision:job.revision,phase:job.phase,...(job.phase==='attention'?{attentionResolution:job.attentionResolutionHash}:{})})),staging:storage?.jobs||[]};
 const planDigest=digest(JSON.stringify(state));
 return {schemaVersion:1,...state,planDigest,paths:{installation:owner.installation,home:owner.home,browserHome:owner.browserHome||null,updates:root,recoveries:path.join(root,'recoveries')},storage,canApply:!!policy&&!issues.length};
}
function applyMaintenance(root,options={},dependencies={}){
 if(!/^[a-f0-9]{64}$/.test(options.planDigest||''))throw Error('Inspect maintenance and supply its current plan digest.');
 const plan=maintenancePlan(root,options,dependencies);
 if(plan.planDigest!==options.planDigest)throw Error('Maintenance state changed. Inspect a fresh plan before applying it.');
 if(!plan.canApply)throw Error('Maintenance needs inspection: '+plan.issues.map(row=>row.error).join('; '));
 if(plan.pendingUpdateRetirements.length){
  const review=plan.pendingUpdateRetirements[0];
  const job=readJob(path.join(root,'jobs',review.jobId,'job.json'));
  const result=updateRetirement.resume(job,dependencies);
  return {schemaVersion:1,planDigest:plan.planDigest,resumedUpdateRetirement:review.jobId,retired:review.targets.filter(row=>!result.generations.some(entry=>entry.id===row.id)).map(row=>row.id),pendingRetirement:updateRetirement.status(job),retained:result.generations.map(row=>row.id)};
 }
 const policyFile=path.join(root,'recovery-policy.json'),policy=recoveryPolicy(policyFile,plan.owner);
 const operation=path.join(root,'maintenance',plan.planDigest),receiptFile=path.join(operation,'receipt.json');ordinaryPath(operation);
 // No arbitrary restore and no deletion of live data. Keep the complete former
 // inventory, including lost receipt hashes, as compact immutable evidence.
 const before=fs.statfsSync(root),available=info=>Number(info.bavail)*Number(info.bsize);
 if(!fs.existsSync(path.join(operation,'policy-before.json')))atomic(path.join(operation,'policy-before.json'),policy);
 const clean=row=>Object.fromEntries(Object.entries(row).filter(([key])=>key!=='applicationHash'));
 const missing=plan.missing.map(row=>({...row,verified:false,eligible:false,reason:'directory absent during verified maintenance',observedAt:new Date().toISOString()}));
 const next={...policy,auditedAt:new Date().toISOString(),audit:{...policy.audit,kind:'owner-maintenance',recoveryRoots:plan.roots},generations:plan.verified.map(clean),unavailableGenerations:[...(policy.unavailableGenerations||[]),...missing]};
 const inUse=dependencies.inUse||(plan.owner.platform==='win32'?require('./windows-installation.cjs').inUse:location=>require('node:child_process').execFileSync('/bin/ps',['-ax','-o','command='],{encoding:'utf8'}).split('\n').some(command=>command.includes(location+path.sep)));
 const intentFile=path.join(operation,'recovery-retirement-intent.json'),retirementFile=path.join(operation,'recovery-retirement.json');
 if(plan.retire.length){
  const retiredReceipts=plan.retire.map(id=>{
   const row=plan.verified.find(item=>item.id===id);verifyGeneration(row,plan.owner,dependencies);
   if(inUse(row.directory))throw Error('A recovery application may be in use; its files were preserved.');
   const raw=fs.readFileSync(row.receiptFile,'utf8');if(digest(raw)!==row.receiptHash)throw Error('A recovery receipt changed before retirement intent.');
   return {id:row.id,directory:row.directory,receiptHash:row.receiptHash,receipt:JSON.parse(raw),raw};
  });
  if(retiredReceipts.some(row=>typeof row.id!=='string'||!row.id)||new Set(retiredReceipts.map(row=>row.id)).size!==retiredReceipts.length)throw Error('Recovery retirement requires distinct generation identities.');
  const intent={schemaVersion:1,planDigest:plan.planDigest,at:new Date().toISOString(),policyBefore:policy,inventory:next,retiredReceipts,survivors:plan.verified.filter(row=>!plan.retire.includes(row.id)).map(row=>({id:row.id,receiptHash:row.receiptHash}))};
  if(Buffer.byteLength(JSON.stringify(intent,null,2)+'\n')>1024*1024)throw Error('Maintenance retirement intent exceeds its supported size; no recovery was removed.');
  if(fs.existsSync(intentFile)||fs.existsSync(retirementFile))throw Error('A prior recovery retirement needs receipt-based reconciliation before retry.');
  // Archive every complete receipt and the precise deletion intent before the
  // policy or a generation changes. Reads recognize unresolved intents instead
  // of relabelling our interrupted deletion as pre-existing absent history.
  atomic(intentFile,intent);
 }
 atomic(policyFile,next);
 const retired=[];
 for(const id of plan.retire){
  const row=plan.verified.find(item=>item.id===id);verifyGeneration(row,plan.owner,dependencies);
  if(inUse(row.directory))throw Error('A recovery application may be in use; its files were preserved.');
  fs.rmSync(row.directory,{recursive:true});next.generations=next.generations.filter(item=>item.directory!==row.directory);atomic(policyFile,next);retired.push(id);
 }
 if(plan.retire.length)atomic(retirementFile,{schemaVersion:1,planDigest:plan.planDigest,intentHash:fileDigest(intentFile),at:new Date().toISOString(),retired,retained:next.generations.map(row=>row.id),freeSpaceChange:available(fs.statfsSync(root))-available(before)});
 const obsolete=[];
 for(const row of plan.obsolete){
  const jobFile=path.join(root,'jobs',row.id,'job.json'),resolutionFile=path.join(path.dirname(jobFile),'attention-resolution.json');
  ordinaryPath(row.directory);directory(row.directory);
  if(fileDigest(jobFile)!==row.jobHash||fileDigest(resolutionFile)!==row.resolutionHash||tree(row.directory).hash!==row.hash||inUse(row.directory))throw Error('The obsolete recovery changed or is in use; its files were preserved.');
  const sourceReceipt=path.join(row.directory,'recovery.json');
  const archived=fs.existsSync(sourceReceipt)?json(sourceReceipt):null;
  // The journal, failure/preservation records and full tree digest remain even
  // if the process exits after deletion and before the aggregate receipt.
  atomic(path.join(path.dirname(jobFile),'obsolete-recovery-retirement.json'),{schemaVersion:1,at:new Date().toISOString(),...row,recoveryReceipt:archived});
  fs.rmSync(row.directory,{recursive:true});obsolete.push(row.id);
 }
 const staging=[];
 for(const row of plan.staging.filter(row=>row.eligible))staging.push(retireStaging(path.join(root,'jobs',row.id,'job.json')));
 const receipt={schemaVersion:1,planDigest:plan.planDigest,at:new Date().toISOString(),registered:plan.discovered,unavailable:plan.missing.map(row=>row.id),retired,obsolete,staging,retained:next.generations.map(row=>row.id),freeSpaceChange:available(fs.statfsSync(root))-available(before)};
 atomic(receiptFile,receipt);return {...receipt,receiptFile};
}
// A reviewed local cleanup can retire old failed copies after a rollback,
// without declaring those updates successful or changing their journals.
function abandonedRecoveryPlan(root,options,dependencies={}){
 const owner=binding(root,options),ids=options.abandonedRecoveries;
 const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
 if(!Array.isArray(ids)||!ids.length||ids.length>10||new Set(ids).size!==ids.length||ids.some(id=>!uuid.test(id)))throw Error('Choose up to ten exact historical recovery job IDs.');
 const pointer=ordinaryPath(path.join(root,'current.json')),reference=json(pointer);
 const read=id=>{const file=ordinaryPath(path.join(root,'jobs',id,'job.json'));const job=readJob(file);if(job.id!==id||job.home!==owner.home||job.installation!==owner.installation)throw Error('The job belongs to another owner.');return job;};
 const currentID=path.basename(path.dirname(reference.file||''));
 if(!uuid.test(currentID)||reference.file!==path.join(root,'jobs',currentID,'job.json'))throw Error('The current update pointer is unavailable.');
 const current=read(currentID),observation=dependencies.revalidatedOwner;
 const alive=dependencies.alive||(pid=>{if(!Number.isSafeInteger(pid)||pid<1)return false;try{process.kill(pid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}});
 const inUse=dependencies.inUse||(directory=>require('node:child_process').execFileSync('/bin/ps',['-ax','-o','command='],{encoding:'utf8'}).split('\n').some(command=>command.includes(directory+path.sep)));
 const requireInactive=job=>{if(fs.existsSync(ordinaryPath(job.file+'.helper-lock'))||alive(job.helperPid))throw Error('An update helper or its lock is unresolved.');};
 if(owner.platform!=='darwin'&&!dependencies.inspect)throw Error('Explicit abandoned rollback cleanup is currently supported on Mac.');
 if(current.phase!=='attention'||current.outcome!=='rollback'||!Number.isFinite(Date.parse(current.createdAt))||!Number.isFinite(Date.parse(current.ordinaryWorkResumedAt))||!observation||observation.jobId!==current.id||observation.jobRevision!==current.revision)throw Error('Review from the idle live owner after ordinary work has resumed on the rollback build.');
 requireInactive(current);
 const installed=(dependencies.inspect||inspectPackage)(owner.installation,{platform:owner.platform}),identity=observation.identity;
 const lock=ordinaryPath(path.join(owner.home,'runner.lock'));
 if(fs.statSync(lock).size>128||Number(fs.readFileSync(lock,'utf8'))!==identity?.pid||json(path.join(owner.home,'connection.json')).pid!==identity?.pid||!alive(identity?.pid)||typeof identity?.sessionId!=='string')throw Error('The revalidated Proteus owner changed.');
 if(identity.packaged!==true||identity.home!==owner.home||identity.installation!==owner.installation||identity.sourceFingerprint!==installed.sourceFingerprint||identity.buildRevision!==installed.buildRevision||installed.hash!==current.previous.hash||JSON.stringify(installed.signing)!==JSON.stringify(current.previous.signing))throw Error('The current installed package does not match the verified rollback build.');
 const policyFile=ordinaryPath(path.join(root,'recovery-policy.json')),policy=recoveryPolicy(policyFile,owner);
 if(policy.generations.length!==2)throw Error('Two registered recovery generations must verify before cleanup.');
 const registered=policy.generations.map(row=>verifyGeneration(row,owner,dependencies));
 const currentRecovery=path.join(root,'recoveries',current.id);
 if(current.recovery!==currentRecovery||registered.some(row=>row.directory===currentRecovery))throw Error('The current rollback recovery must remain separately verifiable.');
 const protectedRecovery=verifyGeneration({id:current.id,directory:currentRecovery},owner,dependencies);
 if(protectedRecovery.applicationHash!==installed.hash)throw Error('The retained current recovery app differs from the running rollback.');
 const retainedDates=registered.map(row=>Date.parse(row.at));
 const targets=ids.slice().sort().map(id=>{
  const job=read(id),location=ordinaryPath(path.join(root,'recoveries',id));
  const stamp=Date.parse(job.createdAt);
  const rolledBack=['complete','attention'].includes(job.phase)&&job.outcome==='rollback'&&stamp<Math.max(...retainedDates);
  const failedBeforeRollback=job.phase==='attention'&&job.outcome==='updated'&&!job.health&&job.error==='Timed out: failed candidate stopped before rollback'&&stamp<Math.min(...retainedDates);
  if(id===current.id||registered.some(row=>row.directory===location)||!(rolledBack||failedBeforeRollback)||!Number.isFinite(stamp)||stamp>=Date.parse(current.createdAt)||![job.recovery,job.incompleteRecovery].includes(location))throw Error('The selected recovery is not an older unregistered rollback.');
  requireInactive(job);
  if(inUse(location))throw Error('The selected recovery may be in use.');
  const sourceReceipt=path.join(location,'recovery.json');
  const recoveryReceipt=fs.existsSync(ordinaryPath(sourceReceipt))?json(sourceReceipt):null;
  return {id,directory:directory(location),jobHash:fileDigest(job.file),recoveryReceipt,...tree(location)};
 });
 const retained=[...registered,protectedRecovery].map(row=>({id:row.id,directory:row.directory,receiptHash:row.receiptHash}));
 const state={kind:'abandoned-recovery-retirement',owner,pointerHash:fileDigest(pointer),policyHash:fileDigest(policyFile),currentJobHash:fileDigest(current.file),currentID,observation,retained,targets};
 return {schemaVersion:1,...state,planDigest:digest(JSON.stringify(state))};
}

function retireAbandonedRecoveries(root,options,dependencies={}){
 const owner=binding(root,options);
 if(!/^[a-f0-9]{64}$/.test(options.planDigest||''))throw Error('Inspect the abandoned recovery plan and supply its digest.');
 const operation=ordinaryPath(path.join(root,'maintenance',options.planDigest));
 const receiptFile=ordinaryPath(path.join(operation,'abandoned-recovery-retirement.json'));
 const intentFile=ordinaryPath(path.join(operation,'abandoned-recovery-intent.json'));
 if(fs.existsSync(receiptFile)){
  const receipt=json(receiptFile),intent=json(intentFile);
  if(receipt.planDigest!==options.planDigest||receipt.intentHash!==fileDigest(intentFile)||intent.owner.home!==owner.home||intent.owner.installation!==owner.installation||JSON.stringify(receipt.retired)!==JSON.stringify(options.abandonedRecoveries.slice().sort()))throw Error('Retirement receipt differs from the reviewed operation.');
  return receipt;
 }
 if(fs.existsSync(intentFile))throw Error('An earlier retirement was interrupted. Inspect its intent and remaining files before another cleanup.');
 const plan=abandonedRecoveryPlan(root,options,dependencies);
 if(plan.planDigest!==options.planDigest)throw Error('The selected recoveries or their protections changed. Inspect a fresh plan.');
 fs.mkdirSync(operation,{recursive:true,mode:0o700});
 const fd=fs.openSync(intentFile,'wx',0o600);
 try{fs.writeFileSync(fd,JSON.stringify(plan,null,2)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const available=()=>{const info=fs.statfsSync(root);return Number(info.bavail)*Number(info.bsize);},before=available(),retired=[];
 for(const target of plan.targets){
  if(fileDigest(path.join(root,'current.json'))!==plan.pointerHash||fileDigest(path.join(root,'recovery-policy.json'))!==plan.policyHash||fileDigest(path.join(root,'jobs',plan.currentID,'job.json'))!==plan.currentJobHash||fileDigest(path.join(root,'jobs',target.id,'job.json'))!==target.jobHash||tree(directory(target.directory)).hash!==target.hash)throw Error('Update state changed after retirement review. Preserve the intent and remaining files.');
  const retiredPath=path.join(operation,target.id);
  fs.renameSync(target.directory,retiredPath);
  fs.rmSync(retiredPath,{recursive:true});retired.push(target.id);
 }
 const receipt={schemaVersion:1,planDigest:plan.planDigest,intentHash:fileDigest(intentFile),retired,retained:plan.retained,freeSpaceChange:available()-before,at:new Date().toISOString()};
 atomic(receiptFile,receipt);
 return receipt;
}

module.exports={maintenancePlan,applyMaintenance,verifyGeneration,abandonedRecoveryPlan,retireAbandonedRecoveries};
