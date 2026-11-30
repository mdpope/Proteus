import fs from 'node:fs';
import path from 'node:path';
import {verifyRelease,windowsReleaseOrigin,releaseLimits} from './desktop-releases.js';
import {verifyMacInstallImage} from './mac-install-image.js';
import packages from '../../../desktop/updates/update-package.cjs';
const escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
/** Prepare an explicit public allowlist locally. Never deploy private build inputs. */
export function stageDesktopRelease(input,output,verification={}, {requireMacImage=false}={}){
 if(!path.isAbsolute(input||'')||!path.isAbsolute(output||''))throw Error('Supply absolute release and new staging folders.');
 if(fs.statSync(path.join(input,'release.json')).size>1024*1024)throw Error('The release manifest is too large.');
 const envelopeBytes=fs.readFileSync(path.join(input,'release.json')),envelope=JSON.parse(envelopeBytes);
 const declared=JSON.parse(Buffer.from(envelope.payload,'base64url').toString('utf8'));
 const release=verifyRelease(envelope,{...verification,platform:declared.platform,arch:declared.arch,channel:declared.channel});
 if(!['x64','arm64'].includes(release.arch)||!['darwin','linux','win32'].includes(release.platform)||release.distribution?.kind!=='static'||release.distribution.origin!==windowsReleaseOrigin)throw Error('Choose a signed publisher desktop release.');
 if(fs.existsSync(output))throw Error('Staging already exists. Inspect it before replacing anything.');
 if(release.platform!=='win32'&&release.installer)throw Error('Unexpected installer for this platform.');
 fs.mkdirSync(path.dirname(output),{recursive:true});
 const staging=fs.mkdtempSync(path.join(path.dirname(output),'.proteus-release-'));
 try {
  const folder=path.join(staging,'public');
  const files=stageVerifiedFiles(input,folder,release,envelope,envelopeBytes,requireMacImage);
  if(fs.existsSync(output))throw Error('Staging already exists. Inspect it before replacing anything.');
  fs.renameSync(folder,output);
  return {origin:windowsReleaseOrigin,releaseId:release.id,platform:release.platform,arch:release.arch,files};
 } finally {
  fs.rmSync(staging,{recursive:true,force:true});
 }
}

function stageVerifiedFiles(input,output,release,envelope,envelopeBytes,requireMacImage){
 const artifacts=[release.artifact,...(release.installer?[release.installer]:[])];
 const base=path.join(output,'downloads','proteus'),immutable=path.join(base,'releases',release.id),catalog=path.join(base,release.channel);
 for(const directory of [immutable,catalog])fs.mkdirSync(directory,{recursive:true});
 const copyFlags=fs.constants.COPYFILE_EXCL|fs.constants.COPYFILE_FICLONE;
 const hashes=new Map();
 for(const artifact of artifacts){
  const source=path.join(input,artifact.filename),file=path.join(immutable,artifact.filename),stat=fs.lstatSync(source);
  if(!stat.isFile()||stat.size!==artifact.bytes)throw Error('Signed artifact differs: '+artifact.filename);
  fs.copyFileSync(source,file,copyFlags);
  if(packages.fileDigest(file)!==artifact.sha256)throw Error('Signed artifact differs: '+artifact.filename);
  hashes.set(file,artifact.sha256);
 }
 let image;
 if(release.platform==='darwin'){
  const filename='Proteus-'+release.version+'-mac-'+(release.arch==='x64'?'intel':'arm64')+'.dmg';
  const source=path.join(input,filename),stat=fs.lstatSync(source,{throwIfNoEntry:false});
  if(stat){
   if(!stat.isFile()||!stat.size||stat.size>releaseLimits.archiveBytes)throw Error('Choose a bounded regular Mac disk image.');
   const file=path.join(immutable,filename);
   fs.copyFileSync(source,file,copyFlags);
   verifyMacInstallImage(file,release);
   image={path:'/downloads/proteus/releases/'+release.id+'/'+filename,sha256:packages.fileDigest(file)};
   hashes.set(file,image.sha256);
  }else if(requireMacImage&&release.channel==='stable'){
   throw Error('Include the notarized first-install image '+filename+' in this Mac release folder.');
  }
 }
 fs.writeFileSync(path.join(immutable,'release.json'),envelopeBytes,{flag:'wx'});
 fs.writeFileSync(path.join(catalog,release.platform+'-'+release.arch+'.json'),JSON.stringify({schemaVersion:1,releases:[envelope]},null,2)+'\n',{flag:'wx'});
 const label={darwin:'macOS',linux:'Linux',win32:'Windows'}[release.platform],page=path.join(base,{darwin:'mac',linux:'linux',win32:'windows'}[release.platform],release.arch);
 fs.mkdirSync(page,{recursive:true});
 const download=image||release.installer||release.artifact;
 const kind=image?'disk image':release.installer?'installer':'release archive';
 const install=image?'<p>Open the disk image and drag Proteus into Applications.</p>':'';
 fs.writeFileSync(path.join(page,'index.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Proteus for ${label} — publisher</title><style>body{background:#f4f6f4;color:#18251e;font:17px/1.6 system-ui;margin:8vh auto;padding:32px;max-width:760px}a{color:#185d3e}code{overflow-wrap:anywhere}</style><main><h1>Proteus for ${label}</h1><p>Version ${escape(release.version)} · ${release.arch}</p><p><a href="${escape(download.path)}">Download ${label} ${kind}</a></p>${install}<p>For an installed copy, open Engine Room → Updates.</p><p><a href="/downloads/proteus/releases/${release.id}/release.json">Signed update manifest</a> · <a href="${escape(release.artifact.path)}">Update archive</a></p><p>SHA-256 <code>${download.sha256}</code></p></main></html>`,{flag:'wx'});
 const files=[];const walk=directory=>{for(const row of fs.readdirSync(directory,{withFileTypes:true})){const file=path.join(directory,row.name);if(row.isDirectory())walk(file);else files.push({path:path.relative(output,file).split(path.sep).join('/'),bytes:fs.statSync(file).size,sha256:hashes.get(file)??packages.fileDigest(file)});}};walk(output);
 return files;
}
