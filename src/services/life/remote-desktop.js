import {createHash,randomBytes} from 'node:crypto';
import {ManagedCredentialVault} from '../integrations/managed-credential-vault.js';
import {RemoteDesktopAgent,agentArchitecture} from './remote-desktop-agent.js';

const base='/api/v1/app/remote-desktop';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export class RemoteDesktopSettings {
 constructor({life,home,storage,installation,vault=new ManagedCredentialVault(home,storage,{directory:'remote-desktop-credentials'}),platform=process.platform,agent=home?new RemoteDesktopAgent(home,{platform}):null,viewerOnly=false}){
  Object.assign(this,{life,installation,vault,platform,agent,viewerOnly});
 }
 async handle({action='status',identity,mode,expectedRevision,email,permission,grantId,decision,command,kind,deviceId,sessionId,client}={}){
  if(this.viewerOnly&&!['viewable','connect','disconnect'].includes(action))throw Error('This preview can only view shared computers.');
  const session=this.life.api;
  if(action==='status'&&!identity)return {available:false,reason:'Sign in to Life to configure Remote Desktop.'};
  this.life.requireEnabled();
  session.assertIdentity(identity);
  const local=this.installation();
  if(!uuid.test(local?.hostId||'')||!['darwin','win32','linux'].includes(this.platform))throw Error('Configure sharing on the owning Proteus desktop.');
  const request=async(path,{method='GET',body,desktopKey}={})=>{
   const options={method,desktopKey};
   if(method!=='GET')options.body={...body,expectedAccountId:identity.accountId};
   else path+='?'+new URLSearchParams({expectedAccountId:identity.accountId});
   session.assertIdentity(identity);
   const value=await session.authorized(base+path,options);
   session.assertIdentity(identity);
   return value;
  };
  let catalog;
  try{catalog=await request('');}
  catch(error){
   if(action==='status'&&error.status===503)return {available:false,reason:'Remote Desktop is unavailable on this Life service.'};
   throw error;
  }
  const device=catalog.owned?.find(item=>item.installationId===local.hostId);
  const view=device?{id:device.id,name:device.name,sharingMode:device.sharingMode,revision:device.revision}:null;
  const devicePath=uuid.test(view?.id||'')?'/devices/'+view.id:null;
  if(action==='viewable')return {devices:(catalog.shared||[]).map(({id,name,ownerName,access})=>({id,name,ownerName,access}))};
  if(action==='status'){
   const grants=devicePath?(await request(devicePath+'/grants')).items:[];
   return {available:true,device:view,grants,invitations:catalog.invitations||[],shared:catalog.shared||[],service:this.agent?.status()||null,
    serviceSupported:!!agentArchitecture(this.platform)};
  }
  if(action==='connect'&&uuid.test(deviceId||'')){
   const opened=await request('/devices/'+deviceId+'/sessions',{method:'POST',body:{client:String(client||'Proteus desktop').slice(0,40)}});
   if(!/^https:\/\/[^/]+\/proteus\/enter\?t=/.test(opened.url||''))throw Error('The Remote Desktop service returned an invalid viewer address.');
   return opened;
  }
  if(action==='disconnect'&&uuid.test(sessionId||''))return request('/sessions/'+sessionId,{method:'DELETE'});
  if(action==='share-self'&&devicePath)return request(devicePath+'/invitations',{method:'POST',body:{self:true,permission:'manage'}});
  if(action==='service'){
   if(!this.agent)throw Error('The Remote Desktop service runs on the owning desktop.');
   if(command==='stop')return {service:await this.agent.stop()};
   if(command==='settings'){
    if(!['screen','accessibility'].includes(kind)||!this.agent.openSettings)throw Error('This computer has no Remote Desktop privacy settings to open.');
    await this.agent.openSettings(kind);
    return {service:this.agent.status()};
   }
   if(!view||view.sharingMode==='off')throw Error('Turn on sharing for this computer before starting Remote Desktop.');
   if(command==='restart'&&this.agent.installed())return {service:await this.agent.restart()};
   if(!['start','restart'].includes(command))throw Error('Choose start, stop or restart.');
   await this.prepareAgent(identity,view,request);
   return {service:this.agent.start()};
  }
  if(action==='answer'&&uuid.test(grantId||'')&&['accept','decline'].includes(decision)){
   return request('/invitations/'+grantId,{method:'PUT',body:{decision}});
  }
  if(action==='invite'&&devicePath&&typeof email==='string'&&email.trim().length<=254&&['request','manage'].includes(permission)){
   return request(devicePath+'/invitations',{method:'POST',body:{email:email.trim(),permission}});
  }
  if(action==='revoke'&&devicePath&&uuid.test(grantId||'')){
   return request(devicePath+'/grants/'+grantId,{method:'DELETE'});
  }
  if(action!=='enroll'&&action!=='sharing')throw Error('Unsupported Remote Desktop action.');
  if(action==='sharing'&&(!view||!uuid.test(view.id)||!['off','attended','managed'].includes(mode)||view.revision!==expectedRevision))throw Error('Reload the enrolled desktop before changing sharing.');
  const keyId='remote-desktop:'+createHash('sha256').update(JSON.stringify([identity.origin,identity.accountId,local.hostId])).digest('hex');
  let key=this.vault.read(keyId);
  if(!key){
   if(device)throw Error('The enrolled desktop key is unavailable.');
   key=randomBytes(32).toString('hex');
   this.vault.write(keyId,key);
  }
  if(!/^[a-f0-9]{64}$/.test(key))throw Error('The enrolled desktop key is invalid.');
  const endpoint=action==='enroll'?'/devices':'/devices/'+view.id+'/sharing';
  const body=action==='enroll'?{installationId:local.hostId,name:local.label,platform:this.platform}:{mode,expectedRevision};
  const saved=await request(endpoint,{method:action==='enroll'?'POST':'PUT',desktopKey:key,body});
  const savedDevice={id:saved.id,name:saved.name,sharingMode:saved.sharingMode,revision:saved.revision};
  // The companion runs only while sharing is on.
  if(action==='sharing'&&this.agent){
   if(savedDevice.sharingMode==='off')await this.agent.stop();
   else if(agentArchitecture(this.platform)){
    try{await this.prepareAgent(identity,savedDevice,request,key);this.agent.start();}
    catch(error){return {available:true,device:savedDevice,service:this.agent.status(),serviceError:error.message};}
   }
  }
  return {available:true,device:savedDevice,service:this.agent?.status()||null};
 }
 keyFor(identity){
  const local=this.installation();
  return this.vault.read('remote-desktop:'+createHash('sha256').update(JSON.stringify([identity.origin,identity.accountId,local.hostId])).digest('hex'));
 }
 async prepareAgent(identity,device,request,key=this.keyFor(identity)){
  const architecture=agentArchitecture(this.platform);
  if(!architecture)throw Error('Remote Desktop sharing is not available on this platform yet.');
  if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('The enrolled desktop key is unavailable. Enroll this computer again.');
  const prepared=await request('/devices/'+device.id+'/agent',{method:'POST',desktopKey:key,body:{architecture}});
  if(!this.agent.installed()||this.agent.saved().deviceId!==device.id)await this.agent.install({agentUrl:prepared.agentUrl,settingsUrl:prepared.settingsUrl,deviceId:device.id});
  return prepared;
 }
}
