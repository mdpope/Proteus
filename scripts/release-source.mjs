import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

// An old package may carry only a short Git revision. Publication can bind its
// full immutable commit only after every recorded runtime/build input matches it.
export function releaseSourceCommit(source,{commit,checkout,git,windowsTerminalBuild,compilerHash}={}){
 if(!commit)return source.sourceCommit;
 const windows=source.platform==='win32'&&source.arch==='x64';
 const fullWindowsPin=windows&&source.sourceCommit===commit;
 const shortPin=typeof source.gitHead==='string'&&/^[a-f0-9]{7,64}$/.test(source.gitHead)&&commit.startsWith(source.gitHead);
 const matchingRevision=source.gitHead===undefined?fullWindowsPin:shortPin;
 if(!/^[a-f0-9]{40,64}$/.test(commit)||source.dirty||source.sourceCommit&&source.sourceCommit!==commit||!matchingRevision)throw Error('The source pin does not match the clean packaged revision.');
 const resolved=(git||execFileSync)('git',['rev-parse','--verify',commit+'^{commit}'],{cwd:checkout,encoding:'utf8'}).trim();
 if(resolved!==commit)throw Error('Use the complete immutable source commit.');
 const required=new Map();
 for(const group of ['runtimeFiles','buildInputs']){
  const entries=Object.entries(source[group]||{});if(!entries.length)throw Error('The package has no recorded '+group+'.');
  for(const [name,expected] of entries){
   if(!/^[a-f0-9]{64}$/.test(expected)||name.startsWith('/')||name.split('/').includes('..'))throw Error('Invalid packaged source entry.');
   if(windows&&group==='runtimeFiles'&&name==='desktop/terminal/windows-terminal-guardian.exe'){
    const receipt=windowsTerminalBuild;
    if(!receipt||receipt.output!==name||receipt.testOnlyJobFailureSeam!==false||receipt.helperSha256!==expected||!/^[a-f0-9]{64}$/.test(compilerHash||'')||receipt.compilerSha256!==compilerHash||!/^[a-f0-9]{64}$/.test(receipt.sourceSha256||'')||receipt.sourceSha256!==source.buildInputs?.['native/windows-terminal/guardian.cs']||!['scripts/package-windows.mjs','scripts/build-windows-terminal-guardian.mjs','scripts/prepare-windows-terminal.mjs'].every(file=>source.buildInputs?.[file]))throw Error('The generated Windows helper requires its verified compiler/source/output receipt.');
    continue;
   }
   if(required.has(name)&&required.get(name)!==expected)throw Error('The recorded input digests disagree for '+name);
   required.set(name,expected);
  }
 }
 const verify=(name,bytes)=>{if(!sourceBytesMatch(bytes,required.get(name),{windows}))throw Error('The source pin differs from packaged input: '+name);};
 if(git){for(const name of required.keys())verify(name,git('git',['show',commit+':'+name],{cwd:checkout,maxBuffer:64*1024*1024}));}
 else verifyGitInputs(checkout,commit,required,verify);
 return commit;
}

// Bound total batch memory and Git process count independently of file count.
// Address blobs by object ID, avoiding shell quoting and filename delimiters.
function verifyGitInputs(checkout,commit,required,verify){
 const entries=execFileSync('git',['ls-tree','-r','-l','-z',commit],{cwd:checkout,encoding:'utf8',maxBuffer:16*1024*1024});
 let batch=[],size=0,matched=0;
 const flush=()=>{
  if(!batch.length)return;
  const data=execFileSync('git',['cat-file','--batch'],{cwd:checkout,input:batch.map(row=>row.id+'\n').join(''),maxBuffer:size+batch.length*128+1});
  let offset=0;
  for(const row of batch){
   const end=data.indexOf(10,offset);
   if(end<0||data.toString('ascii',offset,end)!==row.id+' blob '+row.size||data[end+1+row.size]!==10)throw Error('Incomplete Git blob batch.');
   verify(row.name,data.subarray(end+1,end+1+row.size));offset=end+row.size+2;
  }
  if(offset!==data.length)throw Error('Unexpected Git object response.');
  batch=[];size=0;
 };
 for(const entry of entries.split('\0')){
  const tab=entry.indexOf('\t'),name=entry.slice(tab+1);
  if(!required.has(name))continue;
  const [mode,type,id,rawSize]=entry.slice(0,tab).trim().split(/\s+/),bytes=Number(rawSize);
  if(!['100644','100755'].includes(mode)||type!=='blob'||!Number.isSafeInteger(bytes)||bytes<0||bytes>64*1024*1024)throw Error('Invalid source input: '+name);
  if(size+bytes>8*1024*1024||batch.length>=512)flush();
  batch.push({name,id,size:bytes});size+=bytes;matched++;
 }
 flush();if(matched!==required.size)throw Error('The source pin differs from packaged input: missing Git file.');
}

// Windows Git checkouts and copied terminal licenses can differ solely in line endings.
// Prove either exact byte representation; never normalize arbitrary binary data.
export function sourceBytesMatch(bytes,expected,{windows=false}={}){
 const hash=value=>createHash('sha256').update(value).digest('hex');
 if(hash(bytes)===expected)return true;
 if(!windows||bytes.includes(0))return false;
 let text;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch{return false;}
 const lf=text.replace(/\r\n/g,'\n');
 return hash(Buffer.from(lf))===expected||hash(Buffer.from(lf.replace(/\n/g,'\r\n')))===expected;
}
