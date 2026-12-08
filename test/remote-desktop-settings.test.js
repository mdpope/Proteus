import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {RemoteDesktopSettings} from '../src/services/life/remote-desktop.js';

test('the authenticated preview can view shared computers without changing host access',async()=>{
 const hostId=randomUUID(),deviceId=randomUUID(),sessionId=randomUUID(),calls=[];
 const identity={origin:'https://life.example.test',accountId:'test',sessionId:'1',workspaceId:'1'};
 const api={assertIdentity:value=>assert.deepEqual(value,identity),authorized:async(url,{method})=>{
  calls.push(method);
  if(method==='GET')return {shared:[{id:deviceId,name:'Fixture desktop',access:'request'}]};
  if(method==='POST')return {id:sessionId,url:'https://viewer.example.test/proteus/enter?t=fixture'};
  assert.equal(method,'DELETE');
  return {disconnected:true};
 }};
 const settings=new RemoteDesktopSettings({life:{api,requireEnabled(){}},installation:()=>({hostId}),
  platform:'darwin',vault:null,agent:null,viewerOnly:true});
 for(const action of ['enroll','sharing','share-self','invite','answer','revoke','service']){
  await assert.rejects(settings.handle({action,identity}),/only view shared computers/);
 }
 assert.deepEqual(calls,[]);
 assert.equal((await settings.handle({action:'viewable',identity})).devices[0].id,deviceId);
 assert.equal((await settings.handle({action:'connect',identity,deviceId})).id,sessionId);
 assert.equal((await settings.handle({action:'disconnect',identity,sessionId})).disconnected,true);
});

test('desktop enrollment uses the current Life sign-in and keeps the installation key in the owner',async()=>{
 const hostId=randomUUID(),deviceId=randomUUID(),keyStore=new Map(),calls=[];
 const identity={origin:'https://life.example.test',accountId:'a'.repeat(64),sessionId:'1',workspaceId:'1'};
 let device,serviceAvailable=false;
 const api={
  assertIdentity(value){assert.deepEqual(value,identity);},
  async authorized(url,options){
   calls.push({url,options});
   if(!serviceAvailable)throw Object.assign(Error('Service unavailable'),{status:503});
   if(options.method==='POST'){
    device={id:deviceId,installationId:hostId,name:'Fixture desktop',sharingMode:'off',revision:1};
   }else if(options.method==='PUT'){
    device={...device,sharingMode:options.body.mode,revision:device.revision+1};
   }else return {owned:device?[device]:[]};
   return {...device,installationKey:'must never be forwarded'};
  },
 };
 const settings=new RemoteDesktopSettings({life:{api,requireEnabled(){}},installation:()=>({hostId,label:'Fixture desktop'}),
  platform:'darwin',vault:{read:id=>keyStore.get(id),write:(id,key)=>keyStore.set(id,key)}});
 assert.equal((await settings.handle({identity})).available,false);
 assert.equal(keyStore.size,0);
 serviceAvailable=true;
 assert.equal((await settings.handle({identity})).device,null);
 const enrolled=await settings.handle({action:'enroll',identity});
 assert.equal(enrolled.device.sharingMode,'off');
 assert.equal(enrolled.device.installationKey,undefined);
 await assert.rejects(settings.handle({action:'sharing',identity,mode:'managed',expectedRevision:2}),/Reload/);
 const result=await settings.handle({action:'sharing',identity,mode:'managed',expectedRevision:1});
 assert.equal(result.device.sharingMode,'managed');
 assert.equal(result.device.revision,2);
 const [enroll,share]=calls.filter(call=>call.options.desktopKey);
 assert.equal(share.options.desktopKey,enroll.options.desktopKey);
 assert.equal(share.options.body.expectedAccountId,identity.accountId);
 assert.equal(JSON.stringify(share.options.body).includes(share.options.desktopKey),false);
 assert.equal(keyStore.size,1);
});
