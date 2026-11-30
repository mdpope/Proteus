// Build the public first-install image from an accepted native app. The Apple
// account and its notary credential stay in the operator's existing Keychain.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {sign} from '@electron/osx-sign';
import {artifactHash} from '../src/services/updates/release-transfer.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const run=(exe,args)=>execFileSync(exe,args,{encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:4*1024*1024});
function unlocked(){
  if(process.platform!=='darwin'||JSON.parse(run('python3',[path.join(root,'scripts/apple-session.py')])).state!=='unlocked')throw Error('Unlock the signing Mac before using its existing identity.');
}
function verify(bundle){run('/usr/bin/codesign',['--verify','--deep','--strict',bundle]);}
export async function hardenMacPackage(bundle,identity){
  unlocked();
  if(!identity||identity==='-')throw Error('Choose an existing Developer ID Application signing identity.');
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-entitlements-'));let index=0;
  try{
    await sign({app:bundle,identity,identityValidation:false,preAutoEntitlements:false,gatekeeperAssess:false,
      ignore:file=>/\/prebuilds\/darwin-(?:arm64|x64)\/(?:copilot-runtime|runtime\.node)$/.test(file),
      optionsForFile(file){
        const options={hardenedRuntime:true},original=spawnSync('/usr/bin/codesign',['-d','--entitlements',':-',file],{stdio:['ignore','pipe','ignore']});
        if(original.status===0&&original.stdout.includes(Buffer.from('<plist'))){
          const target=path.join(scratch,String(++index)+'.plist');
          fs.writeFileSync(target,original.stdout,{flag:'wx',mode:0o600});options.entitlements=target;
        }
        return options;
      }});
    verify(bundle);
    const details=spawnSync('/usr/bin/codesign',['-dv','--verbose=4',bundle],{encoding:'utf8'});
    if(details.status!==0||!/^Authority=Developer ID Application:/m.test(details.stderr)||!/^Timestamp=/m.test(details.stderr)||!/\(runtime\)/.test(details.stderr))throw Error('The app did not pass the Developer ID, trusted timestamp and hardened runtime checks.');
  }finally{fs.rmSync(scratch,{recursive:true,force:true});}
}
function notarize(file,profile){
  const verdict=JSON.parse(run('xcrun',['notarytool','submit',file,'--keychain-profile',profile,'--wait','--output-format','json']));
  if(verdict.status!=='Accepted')throw Error('Apple notarization did not accept this submission. Inspect submission '+verdict.id+'.');
  return verdict.id;
}
async function createImage({app:bundle,image,identity,profile}){
  unlocked();
  if(![bundle,image].every(value=>typeof value==='string'&&path.isAbsolute(value))||path.basename(bundle)!=='Proteus.app'||!image.endsWith('.dmg')||!identity||!profile||fs.existsSync(image))throw Error('Select the verified Proteus.app, existing signing identity and notary profile, and an unused disk image.');
  verify(bundle);
  const scratch=fs.mkdtempSync(path.join(path.dirname(image),'.proteus-image-'));
  const volume=path.join(scratch,'volume'),mounted=path.join(scratch,'mounted'),output=path.join(scratch,'Proteus.dmg');
  let attached=false;
  try{
    fs.mkdirSync(volume);fs.mkdirSync(mounted);
    const archive=path.join(scratch,'app.zip');
    run('ditto',['-c','-k','--keepParent',bundle,archive]);
    const appSubmission=notarize(archive,profile);
    run('xcrun',['stapler','staple',bundle]);run('xcrun',['stapler','validate',bundle]);
    run('spctl',['--assess','--type','execute',bundle]);
    run('ditto',[bundle,path.join(volume,'Proteus.app')]);fs.symlinkSync('/Applications',path.join(volume,'Applications'));
    run('hdiutil',['create','-quiet','-format','UDZO','-volname','Proteus','-srcfolder',volume,output]);
    run('/usr/bin/codesign',['--force','--timestamp','--sign',identity,output]);
    const imageSubmission=notarize(output,profile);
    run('xcrun',['stapler','staple',output]);run('xcrun',['stapler','validate',output]);
    run('spctl',['--assess','--type','open','--context','context:primary-signature',output]);
    run('hdiutil',['attach','-quiet','-readonly','-nobrowse','-mountpoint',mounted,output]);attached=true;
    if(fs.readlinkSync(path.join(mounted,'Applications'))!=='/Applications')throw Error('The Applications shortcut did not verify.');
    verify(path.join(mounted,'Proteus.app'));
    run('xcrun',['stapler','validate',path.join(mounted,'Proteus.app')]);
    run('hdiutil',['detach','-quiet',mounted]);attached=false;
    const sha256=await artifactHash(output),bytes=fs.statSync(output).size;
    fs.linkSync(output,image);
    return {image,bytes,sha256,appSubmission,imageSubmission,gatekeeper:true,mounted:true};
  }finally{
    if(attached)run('hdiutil',['detach','-quiet',mounted]);
    fs.rmSync(scratch,{recursive:true,force:true});
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{app:{type:'string'},image:{type:'string'},identity:{type:'string'},profile:{type:'string'}}});
  console.log(JSON.stringify(await createImage(values)));
}
