const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const {atomic}=require('./update-package.cjs'),{readPolicy,prepareBuildEnvironment,repository}=require('./windows-builder.cjs');
const {ensurePrivateHome}=require('../../src/shared/private-paths.cjs');
const file=process.argv[2];let job;
(async()=>{try{
 if(process.platform!=='win32'||!path.isAbsolute(file||''))throw Error('Windows builder requires its bound journal.');
 job=JSON.parse(fs.readFileSync(file,'utf8'));const directory=path.join(job.root,'builds',job.operationId);
 if(file!==path.join(directory,'job.json'))throw Error('Invalid build journal path.');
 job={...job,phase:'running',pid:process.pid};atomic(file,job);
 const policy=readPolicy(job.root),source=path.join(directory,'source'),output=path.join(directory,'artifacts'),env={...prepareBuildEnvironment(policy,directory),GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never'};
 const run=(executable,args,{step,...options}={})=>{
  if(step){job={...job,step};atomic(file,job);}
  const result=spawnSync(executable,args,{env,encoding:'utf8',windowsHide:true,shell:false,maxBuffer:16*1024*1024,...options});
  if(result.error||result.status!==0){
   if(!step)throw Error('The scoped Git operation failed. Check the repository connection or select a verified source ticket.');
   const code=result.error?.code??result.signal??result.status;
   job={...job,failure:{step,code}};
   const diagnostic=path.join(directory,'diagnostics',step+'.log');
   try{
    ensurePrivateHome(path.dirname(diagnostic));
    const tail=output=>String(output??'').slice(-64*1024);
    fs.writeFileSync(diagnostic,`stdout\n${tail(result.stdout)}\nstderr\n${tail(result.stderr)}`,{flag:'wx',mode:0o600});
    job.failure.diagnostic=diagnostic;
   }catch(error){job.failure.diagnosticError=error.code??'unavailable';}
   throw Error(`Windows build step ${step} failed (${code??'unknown exit'}). Inspect the private build diagnostics.`);
  }
  return result.stdout.trim();
 };
 if(job.transferId){
  const {receivedSource,transferRoot}=await import('../../src/services/updates/release-transfer.js');
  const {activateSource}=await import('../../src/services/updates/source-checkout.js');
  const incoming=await receivedSource(transferRoot(policy.home),{...job,peer:job.hostId});
  job.sourceVerification=await activateSource({...incoming,destination:source,git:policy.git,env});
 }else{
  if(policy.relayOnly||run(policy.git,['-C',policy.source,'remote','get-url','origin'])!==repository)throw Error('The configured source repository route changed.');
  const found=spawnSync(policy.git,['-C',policy.source,'cat-file','-e',job.sourceCommit+'^{commit}'],{env,windowsHide:true,stdio:'ignore'});
  if(found.status!==0)run(policy.git,['-C',policy.source,'fetch','--no-tags','origin',job.sourceCommit],{timeout:120000});
  run(policy.git,['clone','--no-hardlinks','--no-checkout',policy.source,source]);run(policy.git,['-C',source,'checkout','--detach',job.sourceCommit]);
  if(run(policy.git,['-C',source,'rev-parse','HEAD'])!==job.sourceCommit)throw Error('The builder could not verify the selected commit.');
  job.sourceVerification={sourceVerified:true,sourceCommit:job.sourceCommit};
 }
 atomic(file,job);
 if(JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8')).version!==job.version)throw Error('Requested version differs from the exact source commit.');
 run(policy.node,[policy.npmCli,'ci','--prefix',source],{step:'npm-ci'});
 const result=run(policy.node,[path.join(source,'scripts','windows-distribution.mjs'),'--source-commit',job.sourceCommit,'--output',output,'--channel',job.channel,'--build-if-missing','--npm-cli',policy.npmCli,'--dependencies-ready'],{step:'windows-distribution'});
 const receipt=JSON.parse(result);atomic(file,{...job,phase:'complete',completedAt:new Date().toISOString(),result:receipt,published:receipt.resolution==='published',installed:false});
}catch(error){if(job)atomic(file,{...job,phase:'attention',error:error.message});console.error(error.message);process.exitCode=1;}})();
