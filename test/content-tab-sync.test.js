import {privateTemporaryDirectory} from '../src/shared/private-paths.cjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {ContentTabs,contentTab} from '../src/services/workspaces/content-tabs.js';
import {normalizeContentTabDescriptor,normalizeContentTabHistory,sameContentTab,acknowledgesBrowserNavigation} from '../public/models/content-tab-descriptor.js';
import {createTabSynchronizer,rebaseTabChanges,tabChanges,syncableTabURL,shouldRemoveCapturedTab} from '../public/models/content-tab-sync.js';
const pendingCount=values=>[...values.keys()].filter(key=>key.startsWith('proteus.navigation.pending:')).length;
const tab=id=>({id,type:'browser',title:id,url:'https://example.test/'+id});
test('paired desktop local order leaves owner order alone while syncing metadata',async()=>{
 const scope={scope:'project',hostId:'paired-owner',id:'project'},sent=[];
 let local=['a','b'].map(tab),remote={revision:1,tabs:structuredClone(local)};
 const sync=createTabSynchronizer({scopes:()=>[scope],syncOrder:scope=>!scope.hostId,
  readLocal:async()=>structuredClone(local),apply:async()=>{},
  request:async(_scope,action,args)=>{
   if(action==='mutate'){sent.push(...args.operations);remote={revision:2,tabs:[tab('a'),{...tab('b'),title:'Renamed'}]};}
   return structuredClone(remote);
  }});
 await sync.sync(scope);
 local=[{...tab('b'),title:'Renamed'},tab('a')];await sync.sync(scope);
 assert.equal(sent.length,1);assert.equal(sent[0].action,'open');
 assert.deepEqual(remote.tabs.map(row=>row.id),['a','b']);
});
test('preservation settle waits for hydration and discovers scopes opened by it',async()=>{
 const first={scope:'project',id:'first'},second={scope:'project',id:'second'},peer={hostId:'remote-owner',scope:'project',id:'offline'};
 const visible=[first,peer],local=new Map([['first',[]],['second',[]]]);let release;
 const ready=new Promise(resolve=>{release=resolve;});let applied=false,done=false;
 const sync=createTabSynchronizer({scopes:()=>visible,readLocal:async scope=>structuredClone(local.get(scope.id)),request:async scope=>{assert.ok(!scope.hostId);return {revision:1,tabs:[{id:'chat:'+scope.id,type:'chat',chatId:scope.id,title:scope.id}]};},apply:async(scope,tabs)=>{if(scope===first&&!applied){await ready;applied=true;visible.push(second);}local.set(scope.id,structuredClone(tabs));}});
 const settled=sync.settle().then(result=>{done=true;return result;});await new Promise(resolve=>setImmediate(resolve));assert.equal(done,false);release();
 assert.deepEqual(await settled,{settled:true,scopes:2});assert.equal(local.get('first').length,1);assert.equal(local.get('second').length,1);
});
test('preservation settle fails on swallowed read errors and respects retry backoff',async()=>{
 let requests=0;const scope={scope:'project',id:'unavailable'};
 const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>[],request:async()=>{requests++;throw Error('offline');},apply:async()=>{assert.fail('No owner response');}});
 await assert.rejects(sync.settle(),/synchronization has not completed/);await assert.rejects(sync.settle(),/synchronization has not completed/);assert.equal(requests,1);
});
test('preservation settle retains an uncertain mutation receipt',async()=>{
 const scope={scope:'project',id:'uncertain'},values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};let local=[];
 const sync=createTabSynchronizer({pendingStorage:storage,scopes:()=>[scope],readLocal:async()=>structuredClone(local),request:async(_scope,action)=>{if(action==='get')return {revision:1,tabs:[]};throw Error('Connection lost after submission');},apply:async(_scope,tabs)=>{local=structuredClone(tabs);}});
 await sync.settle();local=[tab('pending')];await assert.rejects(sync.settle(),/synchronization has not completed/);
 const before=[...values];assert.ok(before.some(([key])=>key.startsWith('proteus.navigation.request:')));await assert.rejects(sync.settle(),/synchronization has not completed/);assert.deepEqual([...values],before);
});
test('preservation settle rejects journal backoff and unresolved navigation conflicts',async()=>{
 for(const code of ['JOURNAL_BUSY','NAVIGATION_CONFLICT']){
  const scope={scope:'project',id:code};let requests=0;
  const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>[],request:async()=>{requests++;throw Object.assign(Error(code),{code});},apply:async()=>{}});
  await assert.rejects(sync.settle(),/synchronization has not completed/);if(code==='JOURNAL_BUSY'){await assert.rejects(sync.settle(),/synchronization has not completed/);assert.equal(requests,1);}
 }
});
test('explicit draft replacement retains its position after owner chat creation',async t=>{
 const host=hostStore(t),scope={scope:'project',id:'draft-replacement'},before=tab('before'),draft=tab('draft'),after=tab('after');
 host.mutate({...scope,expectedRevision:0,operations:[before,draft,after].map(tab=>({action:'open',tab}))});
 let local=[before,draft,after];const values=new Map(),errors=[];
 const sync=createTabSynchronizer({explicitCloseOnly:true,scopes:()=>[scope],pendingStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},readLocal:async()=>structuredClone(local),request:async(_scope,action,args)=>action==='get'?host.get(scope.scope,scope.id):host.mutate({...scope,...args}),apply:async(_scope,tabs)=>{local=structuredClone(tabs);},onError:error=>errors.push(error)});
 await sync.all();const chat={id:'chat:replacement',type:'chat',title:'Replacement',chatId:'replacement'};
 host.mutate({...scope,expectedRevision:host.get(scope.scope,scope.id).revision,operations:[{action:'open',tab:chat}]});
 local=[before,{...chat,navigationPending:true},after];sync.close(scope,draft.id);await sync.all();
 assert.deepEqual(host.get(scope.scope,scope.id).tabs.map(tab=>tab.id),['before','chat:replacement','after']);assert.deepEqual(local.map(tab=>tab.id),['before','chat:replacement','after']);assert.deepEqual(errors,[]);
});
test('owner-committed native placement adopts its history and order instead of publishing another navigation seed',async()=>{
 const scope={scope:'workspace',id:'destination'},known=tab('known'),entries=['back','selected','forward'].map(id=>({id,url:'https://example.test/'+id,title:id}));
 const moved={...tab('moved'),url:entries[1].url,history:{entries,index:1,currentEntryId:'selected',revision:8}};
 let remote={revision:1,tabs:[known]},local=[known];const errors=[];
 const sync=createTabSynchronizer({navigation:true,scopes:()=>[scope],readLocal:async()=>structuredClone(local),request:async(_scope,action)=>{assert.equal(action,'get','a committed move needs no duplicate mutation or fabricated visits');return structuredClone(remote);},apply:async(_scope,tabs)=>{local=structuredClone(tabs);},onError:error=>errors.push(error)});
 await sync.all();remote={revision:2,tabs:[known,moved]};local=[{...moved,navigationPending:false},known];
 await sync.all();assert.deepEqual(local,remote.tabs);assert.deepEqual(local[1].history.entries,entries);assert.equal(local[1].history.currentEntryId,'selected');assert.deepEqual(errors,[]);
});
test('human navigation after an owner move diffs against the transferred stack, preserving pending operation identity',async()=>{
 const scope={scope:'workspace',id:'pending-move'},known=tab('known'),a={id:'a',url:'https://example.test/a',title:'A'},b={id:'b',url:'https://example.test/b',title:'B'};
 const moved={...tab('moved'),url:a.url,history:{entries:[a],index:0,currentEntryId:'a',revision:8}};
 let remote={revision:1,tabs:[known]},local=[known];const sent=[],errors=[];
 const sync=createTabSynchronizer({navigation:true,scopes:()=>[scope],readLocal:async()=>structuredClone(local),request:async(_scope,action,args)=>{if(action==='get')return structuredClone(remote);sent.push(...args.operations);remote={revision:3,tabs:[known,{...moved,url:b.url,history:{entries:[a,b],index:1,currentEntryId:'b',revision:9}}]};return structuredClone(remote);},apply:async(_scope,tabs)=>{local=structuredClone(tabs);},onError:error=>errors.push(error)});
 await sync.all();remote={revision:2,tabs:[known,moved]};local=[{...moved,url:b.url,navigationPending:true,history:{entries:[a,b],index:1,currentEntryId:'b',revision:8}},known];
 await sync.all();assert.equal(sent.filter(op=>op.action==='browser-navigate').length,1);assert.equal(sent.find(op=>op.action==='browser-navigate').entryId,'b');assert.equal(sent.find(op=>op.action==='browser-navigate').baseRevision,8);assert.ok(!sent.some(op=>op.action==='reorder'||op.action==='open'&&op.tab.url===''));assert.deepEqual(errors,[]);
});
test('legacy browser protection never hides explicit new navigation from the canonical project',async t=>{
 const host=hostStore(t),scope={scope:'project',id:'legacy-and-new'},kept=tab('known');
 host.mutate({...scope,expectedRevision:0,operations:[{action:'open',tab:kept}]});
 let local=[kept,tab('legacy'),{...tab('new'),navigationPending:true}],errors=[];
 const sync=createTabSynchronizer({scopes:()=>[scope],preserveUntracked:()=>true,readLocal:async()=>structuredClone(local),request:async(_scope,action,args)=>action==='get'?host.get(scope.scope,scope.id):host.mutate({...scope,...args}),apply:async(_scope,tabs,captured)=>{local=[...local.filter(tab=>!captured.some(item=>item.id===tab.id)),...tabs];},onError:error=>errors.push(error)});
 await sync.all();assert.deepEqual(host.get(scope.scope,scope.id).tabs.map(tab=>tab.id),['known','new']);assert.ok(local.some(tab=>tab.id==='legacy'));
 local=local.map(tab=>tab.id==='legacy'?{...tab,navigationPending:true}:tab);await sync.all();assert.ok(host.get(scope.scope,scope.id).tabs.some(tab=>tab.id==='legacy'),'human navigation in a retained legacy tab explicitly publishes it');assert.deepEqual(errors,[]);
});
test('a stale Team mirror cannot reopen fifteen closed tabs with metadata after four new standup tabs open',async t=>{
 const host=hostStore(t),scope={scope:'team',id:'team'},old=Array.from({length:15},(_,i)=>tab('old-'+i)),fresh=Array.from({length:4},(_,i)=>tab('standup-'+i));
 host.mutate({...scope,expectedRevision:0,operations:old.map(tab=>({action:'open',tab}))});
 let local=structuredClone(old);const errors=[];
 const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async(_scope,tabs)=>{local=structuredClone(tabs);},onError:error=>errors.push(error),request:async(_scope,action,args)=>action==='get'?host.get(scope.scope,scope.id):host.mutate({...scope,...args})});
 await sync.all();
 local=local.map(tab=>({...tab,title:'Passive title refresh '+tab.id}));
 host.mutate({...scope,expectedRevision:host.get(scope.scope,scope.id).revision,operations:[...old.map(tab=>({action:'close',id:tab.id})),...fresh.map(tab=>({action:'open',tab}))]});
 await sync.all();await sync.all();
 assert.deepEqual(host.get(scope.scope,scope.id).tabs.map(tab=>tab.id),fresh.map(tab=>tab.id));
 assert.deepEqual(local.map(tab=>tab.id),fresh.map(tab=>tab.id));assert.deepEqual(errors,[]);
});
test('metadata arriving after a close cannot create a tab, while a fresh explicit open still can',t=>{
 const host=hostStore(t),scope={scope:'team',id:'team'};
 host.mutate({...scope,expectedRevision:0,operations:[{action:'open',tab:tab('old')}]});
 host.mutate({...scope,expectedRevision:1,operations:[{action:'close',id:'old'}]});
 const metadata=tabChanges([tab('old')],[{...tab('old'),title:'Delayed native title'}]);
 const result=host.mutate({...scope,expectedRevision:2,operations:metadata});
 assert.deepEqual(result.tabs,[]);assert.equal(result.revision,2);
 const opened=host.mutate({...scope,expectedRevision:2,operations:tabChanges([],[tab('new')])});
 assert.deepEqual(opened.tabs.map(tab=>tab.id),['new']);
});
test('navigation acknowledgement ignores passive metadata but preserves exact selection, full branch and profile guards',()=>{
 const history={entries:['a','b','c'].map(id=>({id,url:'https://example.test/'+id,title:id})),index:1,currentEntryId:'b',revision:2};
 const local={...tab('view'),url:'https://example.test/b',history,navigationPending:true,lastActivityAt:'2026-10-23T12:00:00Z'};
 const remote={...local,title:'New native title',navigationPending:false,history:{...structuredClone(history),revision:4}};
 assert.equal(acknowledgesBrowserNavigation(local,remote),true);
 for(const changed of [{...remote,profileId:'other'},{...remote,history:{...remote.history,index:2,currentEntryId:'c'}},{...remote,history:{...remote.history,entries:remote.history.entries.slice(0,2)}},{...remote,history:{...remote.history,revision:1}},{...remote,url:'https://example.test/redirect'}])assert.equal(acknowledgesBrowserNavigation(local,changed),false);
 assert.equal(acknowledgesBrowserNavigation({...local,navigationPending:false},remote),false);
});
test('each navigation receipt is acknowledged before metadata can observe another desktop selection',async()=>{
 const scope={scope:'project',id:'receipt-order'},entry=id=>({id,url:'https://example.test/'+id,title:id});
 const original={...tab('view'),url:entry('a').url,history:{entries:[entry('a')],index:0,currentEntryId:'a',revision:1}};
 let local=[structuredClone(original)],remote={revision:1,tabs:[structuredClone(original)]};const order=[],errors=[];
 const sync=createTabSynchronizer({navigation:true,scopes:()=>[scope],readLocal:async()=>structuredClone(local),
  acknowledge:async(_scope,tabs)=>{order.push('ack:'+tabs[0].history.currentEntryId);if(acknowledgesBrowserNavigation(local[0],tabs[0]))local[0].navigationPending=false;},
  apply:async(_scope,tabs)=>{if(!local[0].navigationPending)local=structuredClone(tabs);},onError:error=>errors.push(error),
  request:async(_scope,action,args)=>{
   if(action==='get')return structuredClone(remote);
   const op=args.operations[0];order.push(op.action);
   if(op.action==='browser-navigate')remote={revision:2,tabs:[{...original,url:entry('b').url,history:{entries:[entry('a'),entry('b')],index:1,currentEntryId:'b',revision:2}}]};
   else{
    assert.equal(local[0].navigationPending,false,'the native pending branch is settled before metadata I/O');
    remote={revision:3,tabs:[{...remote.tabs[0],title:'Other desktop',url:entry('c').url,history:{entries:[entry('a'),entry('b'),entry('c')],index:2,currentEntryId:'c',revision:3}}]};
   }
   return structuredClone(remote);
  }});
 await sync.all();local=[{...original,title:'Changed metadata',url:entry('b').url,navigationPending:true,history:{entries:[entry('a'),entry('b')],index:1,currentEntryId:'b',revision:1}}];
 await sync.all();assert.deepEqual(errors,[]);assert.deepEqual(order,['browser-navigate','ack:b','open']);
 assert.equal(local[0].history.currentEntryId,'c');await sync.all();assert.deepEqual(order,['browser-navigate','ack:b','open'],'old pending selection is never republished as Back');
});
test('awaited synchronization includes a reconciliation queued during the first response',async()=>{
 const scope={scope:'project',id:'p'},gates=[],applied=[];let requests=0,complete=false;
 const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>[],apply:async(_scope,tabs)=>applied.push(tabs),request:async()=>{const revision=++requests;await new Promise(resolve=>gates.push(resolve));return {revision,tabs:[]};}});
 const first=sync.sync(scope).then(()=>{complete=true;});await new Promise(resolve=>setImmediate(resolve));
 const queued=sync.sync(scope);gates.shift()();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(requests,2);assert.equal(complete,false,'follow presentation must not precede the queued navigation reconciliation');
 gates.shift()();await Promise.all([first,queued]);assert.equal(complete,true);assert.equal(applied.length,2);
});
test('repeated synchronization failures back off by scope while retaining uncertain request identity',async()=>{
 const bad={hostId:'owner',scope:'project',id:'pending'},healthy={hostId:'owner',scope:'project',id:'healthy'},values=new Map();
 let clock=0,fail=true,healthyReads=0;const submissions=[],errors=[];
 const sync=createTabSynchronizer({now:()=>clock,scopes:()=>[bad,healthy],pendingStorage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},
  readLocal:async scope=>scope===bad?[tab('new')]:[],apply:async()=>{},onError:error=>errors.push(error.message),
  request:async(scope,action,args,receipt)=>{
   if(scope===healthy){healthyReads++;return {revision:1,tabs:[]};}
   if(action==='get')return {revision:0,tabs:[]};
   submissions.push({args:structuredClone(args),receipt:structuredClone(receipt)});
   if(fail)throw Error('The previous command outcome is uncertain. Refresh before trying a new action.');
   return {revision:1,tabs:[tab('new')]};
  }});
 await sync.all();const pending=[...values.entries()];
 for(let pass=0;pass<10;pass++)await sync.all();
 assert.equal(submissions.length,1);assert.equal(healthyReads,11);assert.deepEqual([...values.entries()],pending);
 clock=1000;await sync.all();assert.equal(submissions.length,2);
 clock=2999;await sync.all();assert.equal(submissions.length,2);
 clock=3000;fail=false;await sync.all();assert.equal(submissions.length,3);
 assert.deepEqual(submissions[1],submissions[0]);assert.deepEqual(submissions[2],submissions[0]);
 assert.equal(errors.length,1);assert.equal(pendingCount(values),0);
 const reads=healthyReads;await sync.all();assert.equal(healthyReads,reads+1,'Successful recovery resumes normal synchronization');
});
test('tab deltas carry close, rename/navigation and order with concurrent additions preserved',()=>{const operations=tabChanges([tab('a'),tab('b')],[{...tab('b'),title:'Renamed'},tab('c')]);assert.deepEqual(operations.map(op=>op.action),['close','open','open','reorder']);const rebased=rebaseTabChanges(operations,[tab('a'),tab('b'),tab('remote')]);assert.deepEqual(rebased.at(-1).ids,['b','c','remote']);});
test('initial host descriptors win; local edits and concurrent remote opens reconcile after revision conflict',async()=>{const scope={scope:'chat',id:'fixture'};let local=[tab('old')],remote={revision:1,tabs:[tab('a')]},first=true;const errors=[];const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>local,apply:async(_scope,tabs)=>{local=tabs;},request:async(_scope,action,args)=>{if(action==='get')return structuredClone(remote);if(first){first=false;remote={revision:2,tabs:[...remote.tabs,tab('remote')]};throw new Error('Content tabs changed. Refresh before retrying this action.');}assert.equal(args.expectedRevision,2);for(const op of args.operations){if(op.action==='open'){remote.tabs=remote.tabs.filter(t=>t.id!==op.tab.id);remote.tabs.push(op.tab);}if(op.action==='close')remote.tabs=remote.tabs.filter(t=>t.id!==op.id);if(op.action==='reorder')remote.tabs=op.ids.map(id=>remote.tabs.find(t=>t.id===id));}remote.revision++;return structuredClone(remote);},onError:error=>errors.push(error)});await sync.all();assert.deepEqual(local,[tab('a')]);local=[{...tab('a'),title:'User rename'},tab('local')];await sync.all();assert.deepEqual(local.map(t=>t.id),['a','local','remote']);assert.equal(local[0].title,'User rename');assert.deepEqual(errors,[]);});
test('failed offline mutation keeps local additions for reconnect',async()=>{const scope={scope:'team',id:'team'};let local=[],offline=false,clock=0,remote={revision:0,tabs:[]};const sync=createTabSynchronizer({now:()=>clock,scopes:()=>[scope],readLocal:async()=>local,apply:async(_scope,tabs)=>local=tabs,request:async(_scope,action,args)=>{if(offline)throw new Error('offline');if(action==='get')return remote;remote={revision:1,tabs:args.operations.filter(op=>op.action==='open').map(op=>op.tab)};return remote;}});await sync.all();local=[tab('new')];offline=true;await sync.all();assert.equal(local.length,1);offline=false;clock+=1000;await sync.all();assert.equal(remote.tabs[0].id,'new');});

test('full redirect addresses retain login paths, queries and fragments while refusing URL userinfo',()=>{for(const url of ['https://example.test/login','https://example.test/page?code=synthetic','https://example.test/page#access_token=synthetic'])assert.equal(syncableTabURL(url),url);assert.equal(syncableTabURL('https://user:password@example.test/'),null);assert.equal(syncableTabURL('file:///tmp/local'),null);});

test('closing a chat forgets local baseline so reopening restores saved children without deletes',async()=>{const scope={scope:'chat',id:'fixture'};let local=[],mutations=0;const tabs=[tab('a'),tab('b')];const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>local,apply:async(_scope,value)=>local=value,request:async(_scope,action)=>{if(action!=='get')mutations++;return {revision:3,tabs};}});await sync.all();assert.equal(local.length,2);sync.forget(scope);local=[];await sync.all();assert.deepEqual(local,tabs);assert.equal(mutations,0);});

function hostStore(t){const home=privateTemporaryDirectory(path.join(os.tmpdir(),'proteus-tab-sync-'));t.after(()=>fs.rmSync(home,{recursive:true,force:true}));return new ContentTabs(home);}
test('repeated renderer roundtrips through the actual host omit unchanged mutations and writes',async t=>{
  let writes=0,mutations=0;const host=hostStore(t),write=host.write.bind(host);host.write=data=>{writes++;write(data);};
  const scope={scope:'chat',id:'roundtrip'};
  let local=[{url:'https://EXAMPLE.test',profileId:'default',title:'Page\u0000',type:'browser',id:'browser-a',history:{index:1,entries:[{url:'https://example.test/login',title:'Private'},{url:'https://example.test/',title:'Page',pageState:'private'}]}}];
  const errors=[];
  const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async(_scope,tabs)=>{local=tabs.map(value=>({url:value.url,history:value.history,profileId:'default',title:value.title,type:value.type,id:value.id}));},request:async(_scope,action,args)=>{if(action==='get')return host.get(scope.scope,scope.id);mutations++;return host.mutate({...scope,...args});},onError:error=>errors.push(error)});
  for(let pass=0;pass<6;pass++)await sync.all();
  assert.equal(mutations,1);assert.equal(writes,1);assert.equal(host.get(scope.scope,scope.id).revision,1);assert.deepEqual(errors,[]);
  local[0].url='https://example.test/next';delete local[0].history;await sync.all();
  assert.equal(mutations,2);assert.equal(writes,2);assert.equal(host.get(scope.scope,scope.id).tabs[0].url,local[0].url);
  for(let pass=0;pass<3;pass++)await sync.all();assert.equal(mutations,2);
});

test('comparison matches host defaults and filtering while retaining every portable edit',()=>{
  const profile='11111111-1111-4111-8111-111111111111',documentId='a'.repeat(64);
  const examples=[{...tab('a'),profileId:'default',customTitle:'',title:'\u0000a',url:'https://EXAMPLE.test/a'},
    {id:'arbitrary',type:'document',title:'Notes',documentId,mediaType:'unknown',chatId:'invalid/id'},
    {id:'arbitrary',type:'chat',title:'Chat',chatId:'fixture'},
    {id:'arbitrary',type:'terminal',title:'Terminal',terminalId:'fixture'}];
  for(const value of examples)assert.deepEqual(normalizeContentTabDescriptor(value),contentTab(value));
  const before=contentTab({...tab('a'),history:{index:0,entries:[{url:tab('a').url,title:'A'}]}});
  for(const edit of [{title:'Renamed'},{customTitle:'Custom'},{profileId:profile},{url:'https://example.test/b'},{history:{index:0,entries:[{url:tab('a').url,title:'Changed'}]}}]){
    assert.equal(tabChanges([before],[{...before,...edit}]).filter(op=>op.action==='open').length,1);
  }
  assert.equal(sameContentTab(before,{...before,url:'https://example.test/login'}),false);
  assert.equal(tabChanges([examples[1]],[{...examples[1],mediaType:'text/html'}]).length,1);
});

test('shared canonical history retains the full portable list while desktop engine restoration keeps its legacy bounded window',()=>{
  const {normalizeHistory}=createRequire(import.meta.url)('../desktop/browser/browser-history.cjs');
  const entries=Array.from({length:70},(_,index)=>({id:'entry-'+index,url:`https://example.test/${index}?q=${'x'.repeat(1600)}`,title:'🎉'.repeat(150),pageState:'private'}));
  entries[36]={id:'entry-36',url:'https://example.test/callback?token=private',title:'Private'};
  const history=normalizeContentTabHistory({entries,index:30,currentEntryId:'entry-30',revision:7});
  assert.equal(history.entries.length,70);assert.equal(history.currentEntryId,'entry-30');assert.equal(history.entries[history.index].id,'entry-30');assert.equal(history.revision,7);assert.ok(new TextEncoder().encode(JSON.stringify(history)).length<=512*1024);assert.doesNotMatch(JSON.stringify(history),/pageState/);
  const engine=normalizeHistory({entries,index:30});assert.ok(engine.entries.length<=50);assert.ok(new TextEncoder().encode(JSON.stringify(engine)).length<=32768);assert.doesNotMatch(JSON.stringify(engine),/pageState/);
  assert.equal(normalizeContentTabHistory({entries,index:36}).entries[36].url,entries[36].url);
});

test('already applied local changes and a conflict resolved by the other client need no retry mutation',async t=>{
  const host=hostStore(t),scope={scope:'chat',id:'conflict'};let local=[tab('a')],mutations=0,conflict=true;
  host.mutate({...scope,expectedRevision:0,operations:[{action:'open',tab:tab('a')}]});
  const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async(_scope,tabs)=>local=tabs,request:async(_scope,action,args)=>{
    if(action==='get')return host.get(scope.scope,scope.id);mutations++;
    if(conflict){conflict=false;host.mutate({...scope,expectedRevision:args.expectedRevision,operations:args.operations});}
    return host.mutate({...scope,...args});
  }});
  await sync.all();local[0].title='Shared edit';await sync.all();assert.equal(mutations,1);assert.equal(local[0].title,'Shared edit');assert.equal(host.get(scope.scope,scope.id).revision,2);
  local[0].title='Same remote edit';host.mutate({...scope,expectedRevision:2,operations:[{action:'open',tab:local[0]}]});await sync.all();assert.equal(mutations,1);
});

test('no-op rebase preserves remote closes, concurrent additions and meaningful ordering',()=>{
  assert.deepEqual(rebaseTabChanges([{action:'open',tab:{...tab('a'),profileId:'default'}},{action:'close',id:'gone'},{action:'reorder',ids:['a','b']}],[tab('a'),tab('b')]),[]);
  const ops=tabChanges([tab('a'),tab('b')],[tab('b'),tab('a')]);
  assert.deepEqual(rebaseTabChanges(ops,[tab('a'),tab('remote')]),[]);
  assert.deepEqual(rebaseTabChanges(ops,[tab('a'),tab('b'),tab('remote')]),[{action:'reorder',ids:['b','a','remote']}]);
});

test('host no-op comparison preserves an existing file with alternate descriptor key order and defaults',t=>{
  const host=hostStore(t),saved={schemaVersion:1,scopes:{'chat:saved':{revision:4,extension:'retained',tabs:[{url:'https://example.test/a',title:'a',profileId:'default',type:'browser',id:'a'}]}}};
  fs.writeFileSync(host.file,JSON.stringify(saved));const before=fs.readFileSync(host.file,'utf8');
  let changes=0;host.onChange=()=>changes++;
  const result=host.mutate({scope:'chat',id:'saved',expectedRevision:4,operations:[{action:'open',tab:tab('a')}]});
  assert.equal(result.revision,4);assert.equal(changes,0);assert.equal(fs.readFileSync(host.file,'utf8'),before);
});

test('a remotely closed normalized tab stays closed and additions during I/O remain for the next pass',async t=>{
  const host=hostStore(t),scope={scope:'chat',id:'inflight'};let local=[tab('a')],duringGet=false,mutations=0;
  host.mutate({...scope,expectedRevision:0,operations:[{action:'open',tab:tab('a')}]});
  const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async(_scope,tabs,captured)=>{const additions=local.filter(value=>!captured.some(old=>old.id===value.id));local=[...tabs.map(value=>({...value,profileId:'default'})),...additions];},request:async(_scope,action,args)=>{
    if(action==='get'){if(duringGet){duringGet=false;local.push(tab('late'));}return host.get(scope.scope,scope.id);}
    mutations++;return host.mutate({...scope,...args});
  }});
  await sync.all();host.mutate({...scope,expectedRevision:1,operations:[{action:'close',id:'a'}]});duringGet=true;await sync.all();assert.deepEqual(local.map(value=>value.id),['late']);assert.equal(mutations,0);
  await sync.all();assert.deepEqual(host.get(scope.scope,scope.id).tabs.map(value=>value.id),['late']);assert.equal(mutations,1);
});

test('a previously synchronized blank tab records its first URL through navigation instead of metadata seeding',()=>{
 const before={id:'new-tab',type:'browser',title:'New tab',url:''},entry={id:'first-entry',url:'https://example.test/first',title:'First'};
 const changes=tabChanges([before],[{...before,url:entry.url,title:entry.title,history:{index:0,currentEntryId:entry.id,entries:[entry]}}],{navigation:true});
 assert.equal(changes[0].action,'browser-navigate');assert.equal(changes[0].baseRevision,0);assert.notEqual(changes[0].operationId,entry.id);assert.equal(changes[0].url,entry.url);
 assert.equal(changes.find(op=>op.action==='open').tab.url,'');
});

test('navigation conflicts retain durable operations, stop automatic retries and require explicit resolution',async()=>{
 const scope={scope:'chat',id:'conflict-navigation'},entry=(id,url)=>({id,url,title:id}),a=entry('a','https://example.test/a'),b=entry('b','https://example.test/b');
 const original={id:'browser',type:'browser',title:'a',url:a.url,history:{entries:[a],index:0,currentEntryId:'a',revision:1}};
 let local=[structuredClone(original)],remote={revision:2,tabs:[structuredClone(original)]},submits=0,applications=0,preserved;
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 const sync=createTabSynchronizer({navigation:true,pendingStorage:storage,scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async(_scope,tabs,_captured,options)=>{applications++;if(options?.discardPendingNavigation)assert.equal(options.discardPendingNavigation,true);local=structuredClone(tabs);},request:async(_scope,action)=>{if(action==='get')return structuredClone(remote);submits++;const error=Error('Navigation changed on the owning computer. Preserve this pending action and refresh.');error.code='NAVIGATION_CONFLICT';throw error;}});
 await sync.all();local=[{...original,url:b.url,title:'b',navigationPending:true,history:{entries:[a,b],index:1,currentEntryId:'b',revision:1}}];await sync.all();assert.equal(submits,1);assert.equal(pendingCount(values),1);assert.equal(local[0].url,b.url);for(let i=0;i<3;i++)await sync.all();assert.equal(submits,1);
 await assert.rejects(sync.settle(),/Local tab synchronization has not completed/);
 remote={revision:3,tabs:[{...original,title:'Owner won'}]};await sync.resolve(scope,{preserve:async tabs=>preserved=tabs});assert.equal(preserved[0].url,b.url);assert.equal(local[0].title,'Owner won');assert.equal(pendingCount(values),0);assert.equal(values.size,1);assert.equal(JSON.parse([...values.values()][0]).pending[0].url,b.url);assert.equal(applications,2);
 assert.deepEqual(await sync.settle(),{settled:true,scopes:1});assert.equal(submits,1);
});

test('a navigation receipt retry keeps the original operation ID and timestamp across a restarted synchronizer',async()=>{
 const scope={scope:'chat',id:'receipt-retry'},a={id:'a',url:'https://example.test/a',title:'A'},b={id:'b',url:'https://example.test/b',title:'B'},original={id:'browser',type:'browser',title:'A',url:a.url,history:{entries:[a],index:0,currentEntryId:'a',revision:1}};
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 let local=[structuredClone(original)],remote={revision:1,tabs:[structuredClone(original)]},first=true,attempts=[];
 const options={navigation:true,pendingStorage:storage,scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async(_scope,tabs)=>local=structuredClone(tabs),request:async(_scope,action,args)=>{if(action==='get')return structuredClone(remote);const operation=args.operations.find(op=>op.action==='browser-navigate');if(operation){attempts.push(structuredClone(operation));if(first){first=false;throw Error('transport closed after committed operation');}}remote={revision:2,tabs:structuredClone(local)};return structuredClone(remote);}};
 const sync=createTabSynchronizer(options);await sync.all();local=[{...original,url:b.url,title:'B',history:{entries:[a,b],index:1,currentEntryId:'b',revision:1}}];await sync.all();assert.equal(pendingCount(values),1);
 const resumed=createTabSynchronizer(options);await resumed.all();assert.equal(values.size,0);assert.equal(attempts.length,2);assert.deepEqual(attempts[0],attempts[1]);
});

test('full signed redirect URLs are retained in descriptors and navigation without unsafe schemes or URL userinfo',t=>{
 const {safeHistoryURL}=createRequire(import.meta.url)('../desktop/browser/browser-history.cjs'),host=hostStore(t);
 const keys=['code','state','cookie','signedCookie','X-Amz-Signature','X-Goog-Credential','Key-Pair-Id'];let revision=0;
 for(const key of keys)for(const address of [`https://example.test/login?${key}=fixture`,`https://example.test/callback#${key}=fixture`]){
   assert.equal(safeHistoryURL(address),address);assert.equal(syncableTabURL(address),address);
   revision=host.mutate({scope:'main',id:'main',expectedRevision:revision,operations:[{action:'open',tab:{...tab('signed'),url:address}}]}).revision;
 }
 const expanded='https://example.test/'+ '🎉'.repeat(1000);assert.equal(safeHistoryURL(expanded),null);assert.equal(syncableTabURL(expanded),null);
 assert.equal(safeHistoryURL('https://user:password@example.test/'),null);
});

test('paged navigation hydrates complete history before applying and caches the exact revision',async()=>{
 const scope={scope:'chat',id:'paged'},entries=Array.from({length:5},(_,i)=>({id:'entry-'+i,url:'https://example.test/'+i,title:String(i)}));let calls=0,applied=[];
 const partial={id:'browser',type:'browser',title:'2',url:entries[2].url,history:{entries:entries.slice(2,4),index:0,currentEntryId:'entry-2',revision:9,offset:2,total:5,hasMore:true,nextCursor:'partial'}};
 const sync=createTabSynchronizer({navigation:true,scopes:()=>[scope],readLocal:async()=>applied,apply:async(_scope,tabs)=>applied=tabs,request:async(_scope,action,args)=>{if(action==='get')return {revision:4,tabs:[partial]};assert.equal(action,'history');calls++;const offset=args.start?0:Number(args.cursor);return {revision:9,currentEntryId:'entry-2',offset,total:5,entries:entries.slice(offset,offset+2),hasMore:offset+2<5,nextCursor:offset+2<5?String(offset+2):null};}});
 await sync.all();assert.equal(calls,3);assert.equal(applied[0].history.entries.length,5);assert.equal(applied[0].history.index,2);await sync.all();assert.equal(calls,3);
});

test('a stale navigation page preserves the current local stack and never applies a partial list',async()=>{
 const scope={scope:'team',id:'team'},entry={id:'local',url:'https://example.test/local',title:'Local'},local=[{id:'browser',type:'browser',url:entry.url,title:'Local',history:{entries:[entry],index:0,currentEntryId:'local',revision:1}}];let applications=0,errors=[];
 const sync=createTabSynchronizer({navigation:true,scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async()=>applications++,onError:error=>errors.push(error.message),request:async(_scope,action,args)=>action==='get'?{revision:3,tabs:[{id:'browser',type:'browser',url:entry.url,title:'Owner',history:{entries:[entry],index:0,currentEntryId:'local',revision:2,offset:200,total:201,hasMore:false}}]}:{revision:args.start?2:3,currentEntryId:'local',offset:args.start?0:1,total:201,entries:[entry],hasMore:true,nextCursor:'second'}});
 await sync.all();assert.equal(applications,0);assert.equal(local[0].history.entries.length,1);assert.match(errors[0],/changed while loading history/);
});

test('a selected entry title update uses redirect metadata without creating another visit',()=>{
 const entry={id:'current',url:'https://example.test/page',title:'Before'},before={id:'browser',type:'browser',url:entry.url,title:'Before',history:{entries:[entry],index:0,currentEntryId:'current',revision:3}},after={...before,title:'After',history:{...before.history,entries:[{...entry,title:'After'}]}};
 const operations=tabChanges([before],[after],{navigation:true});const redirect=operations.find(op=>op.action==='browser-redirect');assert.equal(redirect.entryId,'current');assert.equal(redirect.title,'After');assert.equal(redirect.baseRevision,3);assert.equal(operations.filter(op=>op.action==='browser-navigate'||op.action==='browser-traverse').length,0);assert.equal(redirect.visitedAt,undefined);
});

test('mutable renderer history cannot change the synchronized baseline or captured snapshot',async()=>{
 const scope={scope:'main',id:'main'},entry={id:'entry',url:'https://example.test/page',title:'Before'};
 let local=[],capturedTitle,mutations=[];const remote={revision:1,tabs:[{id:'browser',type:'browser',title:'Before',url:entry.url,history:{entries:[entry],index:0,currentEntryId:entry.id,revision:1}}]};
 const sync=createTabSynchronizer({navigation:true,scopes:()=>[scope],readLocal:async()=>local,apply:async(_scope,tabs,captured)=>{capturedTitle=captured[0]?.history.entries[0].title;local=tabs;},request:async(_scope,action,args)=>{if(action==='get')return structuredClone(remote);mutations.push(...args.operations);return structuredClone(remote);}});
 await sync.all();local[0].history.entries[0].title='After';await sync.all();
 assert.equal(mutations.find(op=>op.action==='browser-redirect')?.title,'After','History edits remain visible as changes against an immutable baseline');
 assert.equal(capturedTitle,'After');
});


test('navigation operation identities are independent of entries and moving seeded history does not publish it again',()=>{
 const entry={id:'stable-entry',url:'https://example.test/page',title:'Page'},browser={id:'stable-tab',type:'browser',url:entry.url,title:entry.title,history:{entries:[entry],index:0,currentEntryId:entry.id,revision:0}};
 const first=tabChanges([], [browser],{navigation:true}),second=tabChanges([], [browser],{navigation:true});
 const navigation=first.find(op=>op.action==='browser-navigate');assert.equal(navigation.entryId,entry.id);assert.notEqual(navigation.operationId,entry.id);assert.notEqual(navigation.operationId,second.find(op=>op.action==='browser-navigate').operationId);
 assert.deepEqual(rebaseTabChanges(first,[browser]),[],'The moved descriptor already contains its navigation, without recording another visit');
 assert.deepEqual(rebaseTabChanges([{...navigation,title:'Changed'}],[browser]),[{...navigation,title:'Changed'}],'Conflicting content is never silently acknowledged');
});

test('operation identity conflicts stop retry storms and preserve pending data until explicit resolution',async()=>{
 const scope={scope:'workspace',id:'identity-conflict'},entry={id:'a',url:'https://example.test/a',title:'A'},original={id:'browser',type:'browser',url:entry.url,title:entry.title,history:{entries:[entry],index:0,currentEntryId:entry.id,revision:1}};
 let local=[structuredClone(original)],submits=0,errors=0;const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const sync=createTabSynchronizer({navigation:true,pendingStorage:storage,scopes:()=>[scope],readLocal:async()=>local,apply:async(_scope,tabs)=>local=structuredClone(tabs),onError:()=>errors++,request:async(_scope,action)=>{if(action==='get')return {revision:1,tabs:[original]};submits++;throw Object.assign(Error('Navigation operation ID was already used.'),{code:'NAVIGATION_OPERATION_CONFLICT'});}});
 await sync.all();local[0].history.entries.push({id:'b',url:'https://example.test/b',title:'B'});local[0].history.index=1;local[0].url='https://example.test/b';await sync.all();for(let i=0;i<5;i++)await sync.all();assert.equal(submits,1);assert.equal(errors,1);assert.equal(pendingCount(values),1);assert.equal(local[0].history.entries.length,2);
 await sync.resolve(scope);assert.equal(pendingCount(values),0);assert.equal(values.size,1);assert.equal(local[0].url,entry.url);await sync.all();assert.equal(submits,1);
});

for(const hostId of [undefined,'owner'])test(`untracked saved ${hostId?'peer':'local'} chat aliases survive initial authoritative scope without reopening owner views`,async()=>{
 const scope={...(hostId?{hostId}:{}),scope:'project',id:'work'},alias={id:'chat:legacy',type:'chat',chatId:'legacy',title:'Saved alias'};
 let local=[alias,tab('retained')],remote={revision:19,tabs:[tab('retained')]},mutations=0;
 const errors=[],options={scopes:()=>[scope],preserveUntracked:(_scope,tab)=>tab.type==='chat',readLocal:async()=>structuredClone(local),request:async(_scope,action)=>{assert.equal(action,'get','Saved aliases must not cause owner mutations');return structuredClone(remote);},apply:async(_scope,tabs,captured)=>{local=[...local.filter(tab=>!captured.some(item=>item.id===tab.id)),...tabs];},onError:error=>errors.push(error)};
 let sync=createTabSynchronizer(options);await sync.all();await sync.all();assert.ok(local.some(tab=>tab.id===alias.id));
 sync=createTabSynchronizer(options);await sync.all();assert.ok(local.some(tab=>tab.id===alias.id),'restart preserves local alias');
 local=local.filter(tab=>tab.id!==alias.id);await sync.all();assert.ok(!local.some(tab=>tab.id===alias.id),'explicit local close stays closed');
 local.unshift(alias);sync=createTabSynchronizer(options);await sync.all();remote={revision:20,tabs:[alias,tab('retained')]};await sync.all();
 remote={revision:21,tabs:[tab('retained')]};await sync.all();assert.ok(!local.some(tab=>tab.id===alias.id),'closure is authoritative after owner actually exposes descriptor');assert.deepEqual(errors,[]);
});

test('two native browser aliases publish one descriptor and never send duplicate reorder identities',async()=>{
 const scope={scope:'workspace',id:'aliases'},browser=tab('shared');let local=[browser,{...browser}],remote={revision:4,tabs:[browser]},mutations=0;const errors=[];
 const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async(_scope,tabs,captured)=>{assert.equal(captured.length,1);assert.equal(tabs.length,1);},request:async(_scope,action)=>{assert.equal(action,'get');return structuredClone(remote);},onError:error=>errors.push(error)});
 await sync.all();await sync.all();assert.equal(local.length,2);assert.deepEqual(errors,[]);
});

for(const hostId of [undefined,'owner'])test(`an owner-observed ${hostId?'peer':'local'} chat closed while offline stays closed after renderer restart`,async()=>{
 const scope={...(hostId?{hostId}:{}),scope:'project',id:'work'},chat={id:'chat:known',type:'chat',chatId:'known',title:'Known'},alias={id:'chat:legacy',type:'chat',chatId:'legacy',title:'Local alias'};
 let local=[chat,alias],remote={revision:20,tabs:[chat]};const storage=new Map(),errors=[];
 const options={scopes:()=>[scope],preserveUntracked:(_scope,tab)=>tab.type==='chat',pendingStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},readLocal:async()=>structuredClone(local),request:async(_scope,action)=>{assert.equal(action,'get');return structuredClone(remote);},apply:async(_scope,tabs,captured)=>{local=[...local.filter(tab=>!captured.some(item=>item.id===tab.id)),...tabs];},onError:error=>errors.push(error)};
 await createTabSynchronizer(options).all();remote={revision:21,tabs:[]};await createTabSynchronizer(options).all();
 assert.deepEqual(local,[alias],'Known owner closure wins; never-observed legacy alias remains');assert.deepEqual(errors,[]);
});

test('a later native alias pending navigation is retained while divergent pending aliases never overwrite each other',async()=>{
 const scope={scope:'workspace',id:'aliases'},a={id:'a',url:'https://example.test/a',title:'A'},b={id:'b',url:'https://example.test/b',title:'B'},before={id:'shared',type:'browser',title:'A',url:a.url,history:{entries:[a],index:0,currentEntryId:'a',revision:1}},pending={...before,title:'B',url:b.url,navigationPending:true,history:{entries:[a,b],index:1,currentEntryId:'b',revision:1}};
 let local=[before,pending],remote={revision:4,tabs:[before]},operations=[];const errors=[];
 const options={navigation:true,scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply:async()=>{},request:async(_scope,action,args)=>{if(action==='get')return structuredClone(remote);operations.push(...args.operations);return {revision:5,tabs:[pending]};},onError:error=>errors.push(error)};
 await createTabSynchronizer(options).all();assert.ok(operations.some(op=>op.action==='browser-navigate'&&op.entryId==='b'));assert.deepEqual(errors,[]);
 local=[{...before,navigationPending:true},pending];operations=[];await createTabSynchronizer(options).all();assert.equal(operations.length,0);assert.match(errors[0].message,/different pending navigation/);assert.equal(local.length,2);
});

for(const hostId of [undefined,'owner'])test(`a ${hostId?'peer':'local'} chat first exposed by its seed acknowledgement retains owner-close semantics across immediate restart`,async()=>{
 const scope={...(hostId?{hostId}:{}),scope:'project',id:'fresh'},chat={id:'chat:new',type:'chat',chatId:'new',title:'New'};
 let local=[chat],remote={revision:0,tabs:[]};const storage=new Map(),errors=[];
 const options={scopes:()=>[scope],preserveUntracked:(_scope,tab)=>tab.type==='chat',pendingStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},readLocal:async()=>structuredClone(local),request:async(_scope,action)=>{if(action!=='get')remote={revision:1,tabs:[chat]};return structuredClone(remote);},apply:async(_scope,tabs,captured)=>{local=[...local.filter(tab=>!captured.some(item=>item.id===tab.id)),...tabs];},onError:error=>errors.push(error)};
 await createTabSynchronizer(options).all();remote={revision:2,tabs:[]};await createTabSynchronizer(options).all();assert.deepEqual(local,[]);assert.deepEqual(errors,[]);
});

test('an older pending acknowledgement preserves a newer local replacement until its own synchronization',async()=>{
 const scope={scope:'project',id:'pending-replacement'};let clock=0,fail=false,local=[tab('a')],remote={revision:1,tabs:[tab('a')]};
 const apply=async(_scope,tabs,captured)=>{const capturedIds=new Set(captured.map(t=>t.id)),ids=new Set(tabs.map(t=>t.id));local=local.filter(t=>ids.has(t.id)||!capturedIds.has(t.id));for(const t of tabs)if(!local.some(v=>v.id===t.id)&&!capturedIds.has(t.id))local.push(t);};
 const sync=createTabSynchronizer({now:()=>clock,scopes:()=>[scope],readLocal:async()=>structuredClone(local),apply,request:async(_scope,action,args)=>{if(action==='get')return structuredClone(remote);if(fail){fail=false;throw Error('synthetic acknowledgement lost');}for(const op of args.operations){if(op.action==='open')remote.tabs.push(op.tab);if(op.action==='close')remote.tabs=remote.tabs.filter(t=>t.id!==op.id);if(op.action==='reorder')remote.tabs=op.ids.map(id=>remote.tabs.find(t=>t.id===id));}remote.revision++;return structuredClone(remote);}});
 await sync.all();local.push(tab('b'));fail=true;await sync.all();local=[tab('a'),tab('c')];clock=1000;await sync.all();assert.deepEqual(local.map(t=>t.id),['a','c']);await sync.all();assert.deepEqual(remote.tabs.map(t=>t.id),['a','c']);
});


test('membership-only owner removal preserves a newly opened local terminal until it can publish',async t=>{
 const host=hostStore(t),scope={scope:'main',id:'main'},browser=tab('old-browser'),terminal={id:'terminal:new',type:'terminal',title:'New terminal',terminalId:'new'};
 host.mutate({...scope,expectedRevision:0,operations:[{action:'open',tab:browser}]});
 let local=[browser],selected=browser.id,initialMembership,errors=[];
 const sync=createTabSynchronizer({scopes:()=>[scope],readLocal:async()=>structuredClone(local),request:async(_scope,action,args)=>action==='get'?host.get(scope.scope,scope.id):host.mutate({...scope,...args}),apply:async(_scope,owner,captured,options={})=>{
  const ids=new Set(owner.map(x=>x.id)),capturedIds=new Set(captured.map(x=>x.id));
  local=local.filter(item=>{const remove=shouldRemoveCapturedTab(item.id,ids,capturedIds,options);if(remove&&selected===item.id)selected='overview';return !remove;});
  if(options.membershipOnly){initialMembership={ids:local.map(x=>x.id),selected,removedIds:options.removedIds};return;}
  for(const item of owner)if(!local.some(x=>x.id===item.id))local.push(structuredClone(item));
 },onError:error=>errors.push(error)});
 await sync.all();
 host.mutate({...scope,expectedRevision:host.get(scope.scope,scope.id).revision,operations:[{action:'close',id:browser.id}]});
 local.push(terminal);selected=terminal.id;await sync.all();
 assert.deepEqual(initialMembership,{ids:[terminal.id],selected:terminal.id,removedIds:[browser.id]});
 assert.ok(local.some(x=>x.id===terminal.id));assert.equal(selected,terminal.id);
 assert.ok(host.get(scope.scope,scope.id).tabs.some(x=>x.id===terminal.id),'new terminal reaches owner');assert.deepEqual(errors,[]);
});

test('new creation arriving during the first authoritative read survives until its owner acknowledgement',async t=>{
 const host=hostStore(t),scope={scope:'main',id:'main'},kept=tab('kept'),fresh={id:'new-blank',type:'browser',title:'New tab',url:''};
 host.mutate({...scope,expectedRevision:0,operations:[{action:'open',tab:kept}]});
 let local=[kept,{...fresh}],release,entered;const readStarted=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve),errors=[];let first=true;
 const sync=createTabSynchronizer({navigation:true,explicitCloseOnly:true,scopes:()=>[scope],readLocal:async()=>local.map(({pendingOpen,...item})=>({...item,navigationPending:pendingOpen===true})),request:async(_scope,action,args)=>{if(action!=='get')return host.mutate({...scope,...args});const current=host.get(scope.scope,scope.id);if(first){first=false;entered();await gate;}return current;},apply:async(_scope,owner,captured,options={})=>{
  const ids=new Set(owner.map(item=>item.id)),capturedIds=new Set(captured.map(item=>item.id));
  local=local.filter(item=>!shouldRemoveCapturedTab(item.id,ids,capturedIds,{...options,pendingOpen:item.pendingOpen===true}));
  if(!options.membershipOnly)for(const item of owner){let current=local.find(value=>value.id===item.id);if(!current)local.push({...item});else{Object.assign(current,item);delete current.pendingOpen;}}
 },onError:error=>errors.push(error)});
 const reading=sync.all();await readStarted;local.find(item=>item.id===fresh.id).pendingOpen=true;release();await reading;
 assert.ok(local.some(item=>item.id===fresh.id&&item.pendingOpen),'late explicit creation must survive the older snapshot');
 await sync.all();assert.ok(host.get(scope.scope,scope.id).tabs.some(item=>item.id===fresh.id));assert.equal(local.find(item=>item.id===fresh.id).pendingOpen,undefined,'owner acknowledgement settles creation intent');assert.deepEqual(errors,[]);
});

test('confirmed owner closes override late creation intent and delayed selection cannot reopen them',async t=>{
 const host=hostStore(t),scope={scope:'main',id:'main'},fresh={id:'closed-blank',type:'browser',title:'New tab',url:''};
 host.mutate({...scope,expectedRevision:0,operations:[{action:'open',tab:fresh}]});host.mutate({...scope,expectedRevision:1,operations:[{action:'close',id:fresh.id}]});
 for(const pendingOpen of [true,false]){
  let local=[{...fresh,pendingOpen}];const errors=[];
  const sync=createTabSynchronizer({navigation:true,explicitCloseOnly:true,scopes:()=>[scope],readLocal:async()=>local.map(item=>({...item,navigationPending:item.pendingOpen===true})),request:async(_scope,action,args)=>action==='get'?host.get(scope.scope,scope.id):host.mutate({...scope,...args}),apply:async(_scope,owner,captured,options={})=>{const ids=new Set(owner.map(item=>item.id)),capturedIds=new Set(captured.map(item=>item.id));local=local.filter(item=>!shouldRemoveCapturedTab(item.id,ids,capturedIds,{...options,pendingOpen:item.pendingOpen===true}));},onError:error=>errors.push(error)});
  await sync.all();assert.equal(local.length,0);assert.equal(host.get(scope.scope,scope.id).tabs.length,0);assert.ok(host.get(scope.scope,scope.id).closed[fresh.id]);assert.deepEqual(errors,[]);
 }
});
test('activity timestamps publish at minute granularity, so reading a page does not write to the owner',()=>{
 const base={id:'browser',type:'browser',title:'Page',url:'https://example.test/',lastTouchedAt:'2026-11-03T12:00:00.000Z',lastActivityAt:'2026-11-03T12:00:00.000Z'};
 assert.deepEqual(tabChanges([base],[{...base,lastTouchedAt:'2026-11-03T12:00:30.000Z',lastActivityAt:'2026-11-03T12:00:59.000Z'}]),[],'scroll ticks are coalesced');
 const later=tabChanges([base],[{...base,lastTouchedAt:'2026-11-03T12:01:00.000Z'}]);assert.equal(later.length,1);assert.equal(later[0].tab.lastTouchedAt,'2026-11-03T12:01:00.000Z');
 assert.equal(tabChanges([base],[{...base,title:'Changed',lastTouchedAt:'2026-11-03T12:00:30.000Z'}]).length,1,'a real change is never held back');
});
