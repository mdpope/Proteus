import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);const {BrowserBlocker}=require('../desktop/browser/browser-blocker.cjs');const {ElectronBlocker}=require('@ghostery/adblocker-electron');
test('bundled Fox Admiral override blocks its loader with an existing filter cache and stays publisher scoped',()=>{
 const home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-fox-filter-'));
 try{
  const cached=ElectronBlocker.parse('||ads.example^');fs.writeFileSync(path.join(home,'browser-filter-cache.bin'),Buffer.from(cached.serialize()));const blocker=new BrowserBlocker(home);
  const request=(url,referrer='https://www.foxnews.com/',resourceType='script')=>{let result;blocker.before({url,referrer,resourceType},value=>{assert.equal(result,undefined);result=value;});return result;};
  assert.deepEqual(request('https://woodstockcustom.com/assets/js/synthetic/ems.js'),{cancel:true});
  assert.deepEqual(request('https://woodstockcustom.com/j/synthetic/engage.js','https://www.foxnews.com/politics/synthetic'),{cancel:true});
  for(const url of ['https://woodstockcustom.com/assets/js/synthetic/ems.js','https://succeedscene.com/static/js/n788j14hc/kj','https://succeedscene.com/files/hcppuzlh1/d5l.js','https://doeeyeddear.com/static/js/n788j14hc/kj']){
   assert.deepEqual(request(url),{cancel:true});
   for(const referrer of ['https://example.com/','https://foxnews.com.evil.test/',''])assert.deepEqual(request(url,referrer),{});
  }
  assert.deepEqual(request('https://woodstockcustom.com/article','https://www.foxnews.com/','mainFrame'),{});
  assert.deepEqual(request('https://static.foxnews.com/core.js'),{});
  assert.deepEqual(request('https://woodstockcustom.com.evil.test/ems.js'),{});
  assert.deepEqual(request('https://succeedscene.com.evil.test/files/hcppuzlh1/d5l.js'),{});
  assert.deepEqual(request('https://doeeyeddear.com.evil.test/static/js/n788j14hc/kj'),{});
  assert.deepEqual(request('https://succeedscene.com/form/we7lL7XfveDMrFf','https://www.foxnews.com/','xhr'),{});
  assert.deepEqual(request('https://succeedscene.com/openads/img/admr.js'),{},'the detection bait must not be blocked by this rule');
  assert.deepEqual(request('https://succeedscene.com/openads/img/admr.js?v=1'),{});
  assert.deepEqual(request('https://doeeyeddear.com/openads/img/admr.js'),{});
  assert.deepEqual(request('https://ads.example/ad.js'),{cancel:true},'normal filtering stays active');
  blocker.engine=null;assert.deepEqual(request('https://woodstockcustom.com/assets/js/synthetic/ems.js'),{});
 }finally{fs.rmSync(home,{recursive:true,force:true});}
});
test('filter refresh coalesces, activates only after atomic cache replacement, retains prior filters on failure',async()=>{
 const home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-filter-update-')),original=ElectronBlocker.fromPrebuiltAdsAndTracking;let release,calls=0;
 const engine={serialize:()=>new Uint8Array([1,2,3]),onBeforeRequest(_details,callback){callback({cancel:true});}};
 try{ElectronBlocker.fromPrebuiltAdsAndTracking=async()=>{calls++;await new Promise(resolve=>release=resolve);return engine;};const blocker=new BrowserBlocker(home),first=blocker.update(),second=blocker.update();assert.equal(calls,1);assert.equal(blocker.status().updating,true);release();await Promise.all([first,second]);assert.equal(blocker.engine,engine);assert.equal(blocker.status().updating,false);assert.ok(blocker.status().updatedAt);const saved=fs.readFileSync(blocker.file);let decision;blocker.before({},value=>decision=value);assert.deepEqual(decision,{cancel:true});ElectronBlocker.fromPrebuiltAdsAndTracking=async()=>{throw new Error('Synthetic offline');};await assert.rejects(blocker.update(),/offline/);assert.deepEqual(fs.readFileSync(blocker.file),saved);assert.equal(blocker.engine,engine);assert.equal(blocker.status().ready,true);assert.match(blocker.status().error,/offline/);
 }finally{ElectronBlocker.fromPrebuiltAdsAndTracking=original;fs.rmSync(home,{recursive:true,force:true});}
});

test('FedEx sign-in can load its first-party security script without allowing other traffic',()=>{
 const home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-fedex-filter-'));
 try{
  const blocker=new BrowserBlocker(home);
  blocker.engine={onBeforeRequest(_details,callback){callback({cancel:true});}};
  const login='https://www.fedex.com/secure-login/en-us/', script='https://www.fedex.com/akam/13/319f1df6';
  const request=(url,referrer=login,resourceType='script')=>{
   let result;
   blocker.before({url,referrer,resourceType},value=>{result=value;});
   return result;
  };
  assert.deepEqual(request(script),{});
  assert.deepEqual(request(script+'?test=1'),{});
  assert.deepEqual(request(script,'https://www.fedex.com/en-us/'),{cancel:true});
  assert.deepEqual(request(script,'https://example.test/secure-login/'),{cancel:true});
  assert.deepEqual(request(script,login,'xhr'),{cancel:true});
  assert.deepEqual(request(script.replace('fedex.com','fedex.com.example.test')),{cancel:true});
  assert.deepEqual(request('https://smetrics.fedex.com/analytics.js'),{cancel:true});
 }finally{fs.rmSync(home,{recursive:true,force:true});}
});

test('cosmetic scriptlets isolate proxy helpers, deduplicate identical injections and reset on document generation',async()=>{
 const {default:vm}=await import('node:vm'),home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-scriptlet-isolation-')),blocker=new BrowserBlocker(home);
 const script='function proxyApplyFn(){};proxyApplyFn.nativeToString=Function.prototype.toString;Function.prototype.toString=new Proxy(Function.prototype.toString,{apply:function(target,self){return proxyApplyFn.nativeToString.call(self)}});';
 try{
  const broken=vm.createContext({});vm.runInContext(script,broken);vm.runInContext(script,broken);assert.throws(()=>vm.runInContext('String(function synthetic(){})',broken),/Maximum call stack/);
  let context=vm.createContext({}),calls=0;const sender={async insertCSS(){},async executeJavaScript(code){calls++;vm.runInContext(code,context);}};blocker.engine={getCosmeticsFilters:()=>({active:true,styles:'',scripts:[script,script]})};
  await blocker.inject({sender},'https://x.com/',undefined,{revision:1});assert.match(vm.runInContext('String(function synthetic(){})',context),/synthetic/);assert.equal(calls,1);
  await blocker.inject({sender},'https://x.com/',undefined,{revision:1});assert.equal(calls,1);
  context=vm.createContext({});await blocker.inject({sender},'https://x.com/',undefined,{revision:2});assert.equal(calls,2);assert.match(vm.runInContext('String(function synthetic(){})',context),/synthetic/);
 }finally{fs.rmSync(home,{recursive:true,force:true});}
});
