const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {atomic,digest,fileDigest}=require('./update-package.cjs');
const {atomicRename}=require('../../src/shared/atomic-rename.cjs');

// Release migrations are packaged with the accepted candidate. Entries name
// an introduced version and exact owner-relative JSON files and implement
// synchronous transforms. Incompatible format changes require their own protocol.
const migrations=Object.freeze([]);
const version=value=>{const parts=/^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(value||'');return parts?parts.slice(1).map(Number):null;};
function compare(left,right){
 for(const [index,part] of left.entries())if(part!==right[index])return part-right[index];
 return 0;
}
const bindings=job=>({jobId:job.id,home:job.home,previous:job.previous.hash,candidate:job.candidate.hash});
const journalPath=job=>path.join(path.dirname(job.file),'data-migrations');
const limit=8*1024*1024;

function target(home,relative){
 if(typeof relative!=='string'||!relative.endsWith('.json')||!relative.split('/').every(name=>/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(name)))
  throw Error('Migration paths must be exact owner-relative JSON files.');
 let file=home;
 const parts=relative.split('/');
 for(const [index,part] of parts.entries()){
  file=path.join(file,part);
  const info=fs.lstatSync(file);
  const last=index===parts.length-1;
  if(info.isSymbolicLink()||!(last?info.isFile()&&info.size<=limit:info.isDirectory()))throw Error('Migration target is outside the allowed file format.');
 }
 return file;
}
function readPlan(job){
 const directory=journalPath(job),file=path.join(directory,'plan.json');
 if(!fs.existsSync(file))return null;
 const info=fs.lstatSync(file);
 if(info.isSymbolicLink()||!info.isFile()||info.size>limit)throw Error('Invalid migration journal.');
 const plan=JSON.parse(fs.readFileSync(file,'utf8'));
 if(plan.schemaVersion!==1||JSON.stringify(plan.binding)!==JSON.stringify(bindings(job))||!Array.isArray(plan.files))
  throw Error('Migration journal does not belong to this update.');
 return plan;
}
function replaceFile(file,source,expected){
 const info=fs.lstatSync(source);
 if(!info.isFile()||info.isSymbolicLink()||info.size>limit||fileDigest(source)!==expected)throw Error('A staged migration file changed.');
 const temp=path.join(path.dirname(file),'.proteus-update-'+crypto.randomUUID());
 const mode=fs.statSync(file).mode&0o777;
 try{
  const fd=fs.openSync(temp,'wx',mode);
  try{fs.writeFileSync(fd,fs.readFileSync(source));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  fs.chmodSync(temp,mode);
  atomicRename(temp,file);
 }finally{fs.rmSync(temp,{force:true});}
}
function planMigration(job,registry){
 if(!registry.length)return null;
 const before=version(job.previous.version),after=version(job.candidate.version);
 if(!before||!after)throw Error('The packaged migration version is invalid.');
 const selected=registry.filter(step=>{
  const introduction=version(step.version);
  if(!introduction)throw Error('A packaged migration uses an invalid release version.');
  return compare(before,introduction)<0&&compare(after,introduction)>=0;
 });
 if(!selected.length)return null;
 const inputs=new Map();
 for(const step of selected){
  for(const [relative,transform] of Object.entries(step.files)){
   const file=target(job.home,relative);
   const input=inputs.get(relative)||{before:fs.readFileSync(file),next:null};
   if(!input.next)input.next=input.before;
   const next=transform(JSON.parse(input.next.toString('utf8')));
   input.next=Buffer.from(JSON.stringify(next,null,2)+'\n');
   if(input.next.length>limit)throw Error('A migration output exceeds the supported file size.');
   JSON.parse(input.next.toString('utf8'));
   inputs.set(relative,input);
  }
 }
 const directory=journalPath(job);
 if(fs.existsSync(directory)){
  const info=fs.lstatSync(directory);
  if(!info.isDirectory()||info.isSymbolicLink()||fs.readdirSync(directory).some(name=>!/^\d+\.(before|after)$/.test(name)))
   throw Error('An incomplete migration journal needs inspection.');
  fs.rmSync(directory,{recursive:true});
 }
 fs.mkdirSync(directory,{mode:0o700});
 const files=[];
 for(const [relative,input] of inputs){
  const index=files.length;
  const beforeHash=digest(input.before),afterHash=digest(input.next);
  if(beforeHash===afterHash)continue;
  fs.writeFileSync(path.join(directory,index+'.before'),input.before,{mode:0o600,flag:'wx',flush:true});
  fs.writeFileSync(path.join(directory,index+'.after'),input.next,{mode:0o600,flag:'wx',flush:true});
  files.push({relative,beforeHash,afterHash});
 }
 const plan={schemaVersion:1,binding:bindings(job),steps:selected.map(step=>step.id),files};
 atomic(path.join(directory,'plan.json'),plan);
 return plan;
}
function applyDataMigrations(job,registry=migrations){
 const plan=readPlan(job)||planMigration(job,registry);
 if(!plan)return {state:'not-required'};
 const directory=journalPath(job);
 for(const [index,row] of plan.files.entries()){
  const file=target(job.home,row.relative),hash=fileDigest(file);
  if(hash===row.afterHash)continue;
  if(hash!==row.beforeHash)throw Error('A migration target no longer matches its recorded input.');
  replaceFile(file,path.join(directory,index+'.after'),row.afterHash);
 }
 return {state:'applied',steps:plan.steps,files:plan.files.length};
}
function rollbackDataMigrations(job){
 const plan=readPlan(job);
 if(!plan)return null;
 const directory=journalPath(job);
 // Validate all targets first, so an unexpected writer leaves every file available for review.
 const rows=plan.files.map((row,index)=>{
  const file=target(job.home,row.relative),hash=fileDigest(file);
  if(hash!==row.beforeHash&&hash!==row.afterHash)throw Error('A migrated file changed after startup. Recovery requires review.');
  return {row,index,file,changed:hash===row.afterHash};
 });
 for(const {row,index,file,changed} of rows.reverse()){
  if(changed)replaceFile(file,path.join(directory,index+'.before'),row.beforeHash);
 }
 return {state:'rolled-back',steps:plan.steps,files:plan.files.length};
}
module.exports={applyDataMigrations,rollbackDataMigrations};
