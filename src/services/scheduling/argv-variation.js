import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const types=new Set(['date','identifier','data-file']);
const dataExtensions=new Set(['.txt','.md','.csv','.tsv','.json','.jsonl','.yaml','.yml','.log','.ics','.pdf']);
const validHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const absolutePath=value=>typeof value==='string'&&path.isAbsolute(value);
const within=(file,root)=>{
 const relative=path.relative(root,file);
 return relative!== '..'&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative);
};

function validArgumentSpec(spec){
 return Array.isArray(spec)&&spec.length>0&&spec.length<=16&&new Set(spec.map(row=>row?.index)).size===spec.length&&
  spec.every(row=>row&&Object.keys(row).length===2&&Number.isInteger(row.index)&&row.index>=1&&row.index<128&&types.has(row.type));
}

export function validSourcePins(inputs,sourceHash){
 return Array.isArray(inputs)&&inputs.length<=10000&&inputs.every(input=>input&&Object.keys(input).length===2&&
  absolutePath(input.path)&&validHash(input.sha256))&&hash(inputs)===sourceHash;
}

export function isDataArgumentEntrypoint(entry){return entry?.version===2&&entry.contract==='fixed-argv-data-v1';}

export function validDataArgumentEntrypoint(entry){
 return isDataArgumentEntrypoint(entry)&&Object.keys(entry).length===10&&absolutePath(entry.cwd)&&
  absolutePath(entry.executable)&&['scopeHash','executableSha256','sourceHash','argumentHash'].every(key=>validHash(entry[key]))&&
  validArgumentSpec(entry.variableArgs)&&validSourcePins(entry.inputs,entry.sourceHash);
}

function matchesType(value,type,cwd,folders){
 if(type==='date'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+'T00:00:00Z');
  return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
 }
 if(type==='identifier')return /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
 if(!value||value.startsWith('-'))return false;
 try{
  const file=fs.realpathSync(path.resolve(cwd,value)),stat=fs.statSync(file);
  return stat.isFile()&&dataExtensions.has(path.extname(file).toLowerCase())&&folders.some(folder=>within(file,folder.path));
 }catch{return false;}
}

export function dataArgumentEntrypoint(identity,argv,policy,withInput,spec){
 if(spec===undefined)return null;
 if(withInput||!validArgumentSpec(spec))throw Error('Choose up to 16 distinct data arguments. JSON stdin requires its own command approval.');
 const variableArgs=[...spec].sort((a,b)=>a.index-b.index);
 const byIndex=new Map(variableArgs.map(({index,type})=>[index,type]));
 for(const {index,type} of variableArgs){
  if(index>=argv.length||!matchesType(argv[index],type,identity.cwd,policy.executionPermissions.folders))
   throw Error('Command argument '+index+' does not match its declared '+type+' data type.');
 }
 const {cwd,scopeHash,executable,executableSha256,sourceHash,inputs}=identity;
 return {version:2,contract:'fixed-argv-data-v1',cwd,scopeHash,executable,executableSha256,sourceHash,inputs,variableArgs,
  argumentHash:hash(argv.map((value,index)=>byIndex.has(index)?{data:byIndex.get(index)}:value))};
}

export function matchesCommandEntrypoint(saved,candidate){
 if(!candidate||saved?.version!==candidate.version||saved.contract!==candidate.contract)return false;
 if(!['scopeHash','executable','executableSha256'].every(key=>saved[key]===candidate[key]))return false;
 return !isDataArgumentEntrypoint(candidate)||['cwd','sourceHash','argumentHash'].every(key=>saved[key]===candidate[key]);
}
