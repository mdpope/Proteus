const fs=require('node:fs'),path=require('node:path');
const {c:pack,x:unpack}=require('tar');
const {atomicRename}=require('../../src/shared/atomic-rename.cjs');
const {atomic,fileDigest,tree,excluded,spaceBudget,recoveryPolicy}=require('./update-package.cjs');

const archiveName='recovery-data.tar.gz';
const markerName='recovery-data.json';
const sourceName=index=>'data-'+index;
const dataOptions=snapshot=>({exclude:excluded,recoveryCaches:snapshot.recoveryCachePolicy===1,
 cachePrefix:snapshot.cachePrefix||'',runtimePrefix:snapshot.runtimePrefix??null});
const available=directory=>{const info=fs.statfsSync(directory);return Number(info.bavail)*Number(info.bsize);};

function ordinary(file,kind){
 const stat=fs.lstatSync(file);
 if(stat.isSymbolicLink()||!(kind==='directory'?stat.isDirectory():stat.isFile()))throw Error('Invalid recovery '+kind+'.');
 return stat;
}
function verifyData(directory,receipt){
 for(const [index,snapshot] of receipt.roots.entries()){
  const folder=path.join(directory,sourceName(index));ordinary(folder,'directory');
  if(tree(folder,dataOptions(snapshot)).hash!==snapshot.hash)throw Error('Recovery data differs from its receipt.');
 }
}
function verifiedArchive(directory,receiptHash){
 const marker=path.join(directory,markerName);
 if(!fs.existsSync(marker))return null;
 if(ordinary(marker,'file').size>16384)throw Error('Invalid compressed recovery receipt.');
 const report=JSON.parse(fs.readFileSync(marker,'utf8')),archive=path.join(directory,archiveName);
 if(report.schemaVersion!==1||report.recoveryReceiptHash!==receiptHash||!Number.isFinite(Date.parse(report.verifiedAt))||
    ordinary(archive,'file').size!==report.bytes||fileDigest(archive)!==report.sha256)throw Error('Compressed recovery differs from its verification receipt.');
 return report;
}
async function restoreArchive(archive,destination,receipt){
 const roots=new Set(receipt.roots.map((_,index)=>sourceName(index)));
 await unpack({file:archive,cwd:destination,preservePaths:false,preserveOwner:false,strict:true,umask:0,
  filter:name=>roots.has(name.split('/')[0])
 });
 verifyData(destination,receipt);
}
async function extractVerifiedRecovery(row,destination,owner,dependencies){
 const {verifyGeneration}=require('./update-maintenance.cjs');
 const verified=verifyGeneration(row,owner,dependencies),source=verified.directory;
 if(!verified.compressedData)throw Error('Choose a verified compressed recovery.');
 if(!path.isAbsolute(destination)||fs.existsSync(destination)||[source,owner.home,owner.installation,owner.browserHome].filter(Boolean)
   .some(root=>destination===root||destination.startsWith(root+path.sep)||root.startsWith(destination+path.sep)))throw Error('Choose a new private directory outside the installation and recovery.');
 const receipt=JSON.parse(fs.readFileSync(verified.receiptFile,'utf8'));
 spaceBudget([{directory:path.dirname(destination),bytes:receipt.roots.reduce((sum,entry)=>sum+entry.bytes,0)}]);
 fs.mkdirSync(destination,{mode:0o700});
 try{
  await restoreArchive(path.join(source,archiveName),destination,receipt);
  return {directory:destination,verified:true,recoveryReceiptHash:verified.receiptHash,roots:receipt.roots.length};
 }catch(error){fs.rmSync(destination,{recursive:true,force:true});throw error;}
}
async function compressPreviousRecovery(job,{inspect}={}){
 if(job.phase!=='complete'||job.outcome!=='updated'||!job.health?.verified||!job.recovery)throw Error('Verify the new installation and recovery first.');
 const policy=recoveryPolicy(job.recoveryPolicy,job),rows=policy.generations.slice().sort((a,b)=>a.at.localeCompare(b.at));
 if(rows.length!==2||rows.at(-1).directory!==job.recovery||rows.some(row=>row.eligible!==true))return {state:'skipped',reason:'Two eligible recovery generations in order are required.'};
 const {verifyGeneration}=require('./update-maintenance.cjs'),verification={...(inspect?{inspect}:{})};
 verifyGeneration(rows[1],job,verification);
 const previous=verifyGeneration(rows[0],job,verification),directory=previous.directory;
 const receipt=JSON.parse(fs.readFileSync(previous.receiptFile,'utf8')),archive=path.join(directory,archiveName),marker=path.join(directory,markerName);
 const rawNames=receipt.roots.map((_,index)=>sourceName(index));
 const before=available(directory);
 let info=previous.compressedData;
 if(!info){
  const bytes=receipt.roots.reduce((sum,row)=>sum+row.bytes,0);
  const existing=fs.existsSync(archive);
  spaceBudget([{directory,bytes:bytes*(existing?1:2)}]);
  const work=path.join(directory,'.compression');
  if(fs.existsSync(work)){ordinary(work,'directory');fs.rmSync(work,{recursive:true});}
  fs.mkdirSync(work,{mode:0o700});
  try{
   const temporary=existing?archive:path.join(work,archiveName),restored=path.join(work,'verify');
   fs.mkdirSync(restored,{mode:0o700});
   if(!existing){
    await pack({file:temporary,cwd:directory,gzip:{level:6},strict:true},rawNames);
    fs.chmodSync(temporary,0o600);
   }
   ordinary(temporary,'file');
   await restoreArchive(temporary,restored,receipt);
   verifyData(directory,receipt);
   const stat=ordinary(temporary,'file');
   if(stat.size>=bytes)return {state:'skipped',reason:'Compressing this recovery would not reduce storage.'};
   info={schemaVersion:1,recoveryReceiptHash:previous.receiptHash,bytes:stat.size,sha256:fileDigest(temporary),
    verifiedAt:new Date().toISOString(),sourceBytes:bytes};
   const fd=fs.openSync(temporary,'r+');try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   if(!existing)atomicRename(temporary,archive);
   atomic(marker,info);
  }finally{fs.rmSync(work,{recursive:true,force:true});}
 }
 verifiedArchive(directory,previous.receiptHash);
 for(const [index,name] of rawNames.entries()){
  const folder=path.join(directory,name),retiring=path.join(directory,'.'+name+'.archived');
  if(fs.existsSync(folder)){
   if(fs.existsSync(retiring))throw Error('Duplicate unpacked recovery needs inspection.');
   const snapshot=receipt.roots[index];ordinary(folder,'directory');
   if(tree(folder,dataOptions(snapshot)).hash!==snapshot.hash)throw Error('An unpacked recovery changed after archive verification.');
   fs.renameSync(folder,retiring);
  }
  if(fs.existsSync(retiring)){ordinary(retiring,'directory');fs.rmSync(retiring,{recursive:true});}
 }
 return {state:'complete',recoveryId:previous.id,compressedBytes:info.bytes,sourceBytes:info.sourceBytes,freeSpaceChange:available(directory)-before};
}
module.exports={verifyData,verifiedArchive,compressPreviousRecovery,extractVerifiedRecovery};
