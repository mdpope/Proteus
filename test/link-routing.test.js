import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {matches,routeRule,selectWindow,targetKey}=require('../desktop/link-routing/rules.cjs');
const {LinkRoutingStore}=require('../desktop/link-routing/store.cjs');
const {BrowserRegistration}=require('../desktop/link-routing/registration.cjs');
const destination={hostId:'local',workspaceId:'studio',projectId:'chat'};
test('recent project survives restart independently of picker choices and preferences',t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-project-activity-'));
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const store=new LinkRoutingStore(home);
 assert.equal(store.recentProject(),null);
 const preferences=store.read().revision;
 store.recordProjectActivity(destination);
 const feature={hostId:'local',feature:'team'};
 store.recordLast(feature);
 store.recordProjectActivity(feature);
 const active={hostId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',workspaceId:'other',projectId:'review'};
 store.recordProjectActivity(active);
 const restarted=new LinkRoutingStore(home);
 assert.deepEqual(restarted.recentProject(),active);
 assert.deepEqual(restarted.last(),feature);
 assert.equal(restarted.read().revision,preferences);
});
test('feature destinations retain stable defaults and rules without impersonating a project or remote owner',t=>{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-feature-links-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 const store=new LinkRoutingStore(home);
 for(const feature of ['team','reminders','scratchpad']){
  const target={hostId:'local',feature};store.recordLast(target);assert.deepEqual(store.last(),target);
  store.saveDefaults({mode:'fixed',autoSelectSeconds:3,destination:target},store.read().revision);
  const rules=[{id:'feature',pattern:'example.test',enabled:true,destination:target}];
  store.save(rules,store.read().revision);assert.equal(routeRule(rules,'https://example.test/',[target]).target,target);
  assert.notEqual(targetKey(target),targetKey({...destination,projectId:feature}));
 }
 for(const target of [{feature:'unknown'},{feature:'team',hostId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'}])assert.throws(()=>store.saveDefaults({mode:'fixed',autoSelectSeconds:0,destination:target},store.read().revision));
});
test('link rules preserve host boundaries, subdomains, globs and path-prefix behavior',()=>{
  for(const pattern of ['example.com','*.example.com','https://example.com/team','example.com/te?m/*'])assert.equal(matches(pattern,'https://example.com/team/work?q=1'),true,pattern);
  assert.equal(matches('example.com','https://a.example.com/'),true);
  assert.equal(matches('example.com','https://notexample.com/'),false);
  assert.equal(matches('example.com/team','https://example.com/teammate'),false);
  assert.equal(matches('example.com','https://user:secret@example.com/'),false);
  assert.equal(matches('example.com','file:///example.com'),false);
});
test('unavailable first matching destination prompts and never silently uses the next rule',()=>{
  const second={...destination,projectId:'other'},rules=[{pattern:'example.com',destination},{pattern:'example.com',destination:second}];
  assert.equal(routeRule(rules,'https://example.com',[second]).unavailable,true);
  rules[0].enabled=false;assert.equal(routeRule(rules,'https://example.com',[second]).target,second);
});
test('external links prefer a project window, then workspace, then main; identical remote IDs stay separate',()=>{
  const ctx=(id,tabs,focused=false)=>({id,window:{isDestroyed:()=>false,isFocused:()=>focused},session:{get:()=>({tabs})}});
  const root={type:'workspace',workspaceId:'studio'},project={...root,projectId:'chat'};
  const main=ctx('main',[]),workspace=ctx('workspace',[root],true),target=ctx('project',[project]),remote=ctx('remote',[{...project,hostId:'different-host'}]);
  assert.equal(selectWindow([main,workspace,remote,target],destination),target);
  project.navigationClosed=true;assert.equal(selectWindow([main,workspace,target],destination),workspace);
  root.hidden=true;assert.equal(selectWindow([main,workspace,target],destination),main);
});
test('external links go to the window already displaying the project instead of switching the focused window',()=>{
  const ctx=(id,session,focused=false)=>({id,window:{isDestroyed:()=>false,isFocused:()=>focused},session:{get:()=>session}});
  const project={id:'project-tab',type:'workspace',workspaceId:'studio',projectId:'chat'},other={id:'other-tab',type:'workspace',workspaceId:'studio',projectId:'elsewhere'};
  const main=ctx('main',{active:'other-tab',tabs:[project,other]},true);
  const second=ctx('second',{active:'child',tabs:[{...project},{id:'child',type:'browser',parentId:'project-tab'}]});
  assert.equal(selectWindow([main,second],destination),second);
  assert.equal(selectWindow([main],destination),main,'Without a displaying window the focused window that has the project is used');
});
test('rule storage rejects stale writes, preserves unknown fields and never overwrites invalid state',t=>{
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-link-rules-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const store=new LinkRoutingStore(home),initial=store.read();
  const saved=store.save([{id:'rule',enabled:true,pattern:'*.example.com',destination}],initial.revision);
  assert.equal(saved.rules.length,1);assert.throws(()=>store.save([],initial.revision),/changed/);
  const value={schemaVersion:1,rules:saved.rules,future:{preserve:true}};fs.writeFileSync(store.file,JSON.stringify(value));
  assert.deepEqual(store.save([],store.read().revision).future,{preserve:true});
  fs.writeFileSync(store.file,'invalid');assert.throws(()=>store.read(),/preserved/);assert.equal(fs.readFileSync(store.file,'utf8'),'invalid');
});
test('browser registration is explicit, scoped to this app, verifies both schemes and disables development copies',async()=>{
  const defaults=new Set(),commands=[];
  const app={isPackaged:true,getAppPath:()=>'/Applications/Proteus.app/Contents/Resources/app',isDefaultProtocolClient:scheme=>defaults.has(scheme),getApplicationNameForProtocol:()=> 'Safari',setAsDefaultProtocolClient:scheme=>{defaults.add(scheme);return true;}};
  const registration=new BrowserRegistration(app,{platform:'darwin',execute:async(...args)=>commands.push(args)});
  assert.equal(registration.status().isDefault,false);assert.equal(commands.length,0);
  await registration.act('register');assert.deepEqual(commands[0][1],['-f','-R','-trusted',path.resolve('/Applications/Proteus.app')]);assert.equal(defaults.size,0);
  assert.equal((await registration.act('make-default')).isDefault,true);
  app.isPackaged=false;await assert.rejects(()=>registration.act('register'),/installed macOS/);
  assert.notEqual(targetKey(destination),targetKey({...destination,hostId:'other'}));
});

test('production bundle declares ownership of both web protocols while previews declare none',async()=>{
 const {browserBundleInfo}=await import('../desktop/link-routing/bundle-info.cjs').then(module=>module.default);
 assert.equal(browserBundleInfo({preview:true}).CFBundleURLTypes,undefined);
 assert.match(browserBundleInfo({preview:true}).NSLocalNetworkUsageDescription,/local network/);
 assert.match(browserBundleInfo().NSLocalNetworkUsageDescription,/local network/);
 const declarations=browserBundleInfo().CFBundleURLTypes;
 for(const scheme of ['http','https']){const item=declarations.find(item=>item.CFBundleURLSchemes.includes(scheme));assert.equal(item.LSHandlerRank,'Owner');assert.equal(item.CFBundleTypeRole,'Viewer');}
 assert.ok(declarations.some(item=>item.CFBundleURLSchemes.includes('proteus-desktop')));
});

test('provider sign-in launcher honors browser preference without silently switching browsers',async()=>{
 const {openPreferredBrowser}=require('../desktop/link-routing/preferred-browser.cjs'),calls=[];
 const options={embedded:async url=>calls.push(['embedded',url]),system:async url=>calls.push(['system',url])};
 await openPreferredBrowser('https://auth.example.test/sign-in',{...options,preference:'embedded'});
 await openPreferredBrowser('https://auth.example.test/sign-in',{...options,preference:'system'});
 assert.deepEqual(calls.map(call=>call[0]),['embedded','system']);
 await assert.rejects(openPreferredBrowser('https://auth.example.test/',{system:options.system}),/not ready/);
 await assert.rejects(openPreferredBrowser('https://user:password@auth.example.test/',options),/without credentials/);assert.equal(calls.length,2);
});

test('SafariSelector handoff targets its installed bundle explicitly without invoking the default browser',async()=>{
 const {openSafariSelector}=require('../desktop/link-routing/preferred-browser.cjs'),calls=[];
 const launch=async(...args)=>calls.push(args),url='https://example.test/a?x=one&y=two';
 assert.deepEqual(await openSafariSelector(url,{platform:'darwin',launch}),{handedOff:true,browser:'safariselector'});
 assert.deepEqual(calls,[['/usr/bin/open',['-b','org.proteusapp.review.SafariSelector',url]]]);
 await assert.rejects(openSafariSelector('file:///tmp/test',{platform:'darwin',launch}),/HTTP/);
 await assert.rejects(openSafariSelector(url,{platform:'linux',launch}),/macOS/);
 await assert.rejects(openSafariSelector(url,{platform:'darwin',launch:async()=>{throw Error('missing');}}),/installed/);
 assert.equal(calls.length,1);
});

test('the current site opens once in the system browser without carrying over the authenticated address',async()=>{
 const {openPublicSite}=require('../desktop/link-routing/preferred-browser.cjs'),calls=[];
 const system=async url=>calls.push(['system',url]),launch=async (command,args)=>calls.push([command,args]);
 const address='https://example.invalid/callback/private-path?code=fixture#session';
 await openPublicSite(address,{platform:'darwin',handlerName:()=> 'Chrome',system,launch});
 await openPublicSite(address,{platform:'darwin',handlerName:()=> 'Proteus',system,launch});
 assert.deepEqual(calls,[['system','https://example.invalid/'],['/usr/bin/open',['-b','com.apple.Safari','https://example.invalid/']]]);
 await assert.rejects(openPublicSite('https://user:fixture@example.invalid/',{system,launch}),/public HTTP/);
 assert.equal(calls.length,2);
});
