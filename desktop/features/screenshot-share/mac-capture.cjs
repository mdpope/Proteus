const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {privateTemporaryDirectory}=require('../../../src/shared/private-paths.cjs');

const run=promisify(execFile);
const shortcut='Command+Shift+E';
const permissionMessage='Allow Proteus to record the screen in System Settings → Privacy & Security → Screen Recording, then try again.';
const privacySettings='x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';

// macOS registers an app in Screen Recording only after that exact signed
// identity asks for capture. An entry left by an earlier signing identity can
// show as enabled while this build is denied, so offer a scoped reset for
// Proteus's own bundle ID. A grant takes effect after Proteus relaunches.
async function offerScreenRecordingSettings({dialog,shell,parent,status='denied',requestAccess,resetAccess,relaunch}){
 const stale=status==='denied'&&typeof resetAccess==='function';
 const buttons=['Open System Settings',...(stale?['Reset Proteus Access']:[]),...(relaunch?['Quit and Reopen']:[]),'Not Now'];
 const options={type:'info',title:'Screen Recording',message:'Allow Proteus to capture screenshots',
  detail:status==='not-determined'
   ?'macOS now lists Proteus under Privacy & Security → Screen & System Audio Recording. Turn it on, then quit and reopen Proteus and press ⌘⇧E again.'
   :'In Privacy & Security, turn on Proteus under Screen & System Audio Recording. If it already shows as enabled, remove that entry and add the installed Proteus app again'+(stale?', or choose Reset Proteus Access to clear the old entry and ask again':'')+'. Quit and reopen Proteus after changing access, then retry the shortcut.',
  buttons,defaultId:0,cancelId:buttons.length-1,noLink:true};
 if(status==='not-determined')await requestAccess?.().catch(()=>{});
 const {response}=await (parent?dialog.showMessageBox(parent,options):dialog.showMessageBox(options));
 const choice=buttons[response];
 if(choice==='Open System Settings')await shell.openExternal(privacySettings);
 else if(choice==='Reset Proteus Access'){
  await resetAccess();
  await requestAccess?.().catch(()=>{});
  await shell.openExternal(privacySettings);
 }else if(choice==='Quit and Reopen')relaunch();
}

/** Asks macOS to register this signed build for Screen Recording without capturing pixels. */
function screenRecordingRequester(desktopCapturer){
 return ()=>desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false}).then(()=>undefined);
}

/** Clears only Proteus's own Screen Recording decision; other apps are untouched. */
function screenRecordingReset(bundleId,execute=run){
 if(!/^[A-Za-z0-9.-]+$/.test(bundleId||''))return null;
 return ()=>execute('/usr/bin/tccutil',['reset','ScreenCapture',bundleId],{timeout:5000,maxBuffer:8192}).then(()=>undefined);
}

function installMacRegionCapture({globalShortcut,systemPreferences,receive,report,requestPermission,registerShortcut=true}){
 let active=null,permissionPrompt=null;
 function needsPermission(){return ['denied','restricted','not-determined'].includes(systemPreferences.getMediaAccessStatus('screen'));}
 function explainPermission(){
  const status=systemPreferences.getMediaAccessStatus('screen');
  if(!permissionPrompt)permissionPrompt=Promise.resolve().then(()=>requestPermission?requestPermission(status):report(permissionMessage))
   .catch(()=>report(permissionMessage)).finally(()=>{permissionPrompt=null;});
  return permissionPrompt;
 }
 async function capture(){
  if(active)return;
  if(needsPermission())return explainPermission();
  const controller=new AbortController();
  active=controller;
  let directory;
  try{
   directory=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-region-'));
   const file=path.join(directory,'capture.png');
   let failure;
   try{await run('/usr/sbin/screencapture',['-i','-s','-x','-t','png',file],{signal:controller.signal});}
   catch(error){failure=error;}
   if(controller.signal.aborted)return;
   let info;
   try{info=await fs.stat(file);}
   catch(error){
    if(error.code==='ENOENT'&&(!failure||failure.code===1&&!failure.stderr?.trim()))return;
    throw failure||error;
   }
   if(info.size>32*1024*1024)throw Error('The selected area exceeds the 32 MB screenshot limit.');
   receive(await fs.readFile(file));
  }catch(error){
   if(!controller.signal.aborted){
    if(needsPermission())await explainPermission();
    else report('Could not capture the selected area. '+(error.code?'Check Screen Recording access and try again.':error.message));
   }
  }finally{
   if(directory)await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});
   if(active===controller)active=null;
  }
 }
 const registered=registerShortcut&&globalShortcut.register(shortcut,()=>void capture());
 return {capture,registered,close(){if(registered)globalShortcut.unregister(shortcut);active?.abort();}};
}

async function registerScreenshotExtension(installation){
 const extension=path.join(installation,'Contents','PlugIns','ProteusScreenshotShare.appex');
 const info=await fs.stat(extension).catch(error=>{if(error.code!=='ENOENT')throw error;return null;});
 if(!info?.isDirectory())throw Error('The installed app is missing Send to Proteus in Contents/PlugIns.');
 await run('/usr/bin/pluginkit',['-a',extension],{timeout:5000,maxBuffer:8192});
}

module.exports={installMacRegionCapture,offerScreenRecordingSettings,registerScreenshotExtension,screenRecordingRequester,screenRecordingReset};
