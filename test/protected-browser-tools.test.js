import test from 'node:test';
import assert from 'node:assert/strict';
import {browserHistoryTools} from '../src/services/browser/browser-history-tools.js';
import {remoteDesktopTools} from '../src/services/life/remote-desktop-tools.js';

const deviceId='11111111-1111-4111-8111-111111111111',operationId='22222222-2222-4222-8222-222222222222';
function engineFixture(){
 const run={id:'chat',trigger:'chat'},controller=new AbortController();
 return {run,controller,running:new Map([[run.id,{controller}]]),getRun:()=>run,persist(){}};
}
test('browsing history reads only after exact human approval and rejects a changed tab',async()=>{
 const engine=engineFixture();
 const profiles={list:()=>({items:[{id:'default',name:'Default'}]})};
 let queries=0,answer='deny',movesOnApproval=false;
 let tab={id:'tab',title:'Example',profileId:'default',profileName:'Default',url:'https://example.test/',history:{index:0,entries:[{url:'https://example.test/',title:'Example'}]}};
 engine.ask=async(_run,request)=>{
  assert.equal(request.details.managedApprovalRequired,true);
  if(movesOnApproval)tab={...tab,url:'https://replacement.test/'};
  return answer;
 };
 const history={query:async filters=>{queries++;assert.equal(filters.profileId,'default');assert.equal(filters.limit,4);return {items:[{url:'https://example.test/',title:'Example',visitedAt:filters.from}],hasMore:false};}};
 const [tool]=browserHistoryTools({engine,profiles,history,readTab:()=>tab},engine.run.id);
 const query={action:'query',profileId:'default',from:'2026-12-01',before:'2026-12-02',limit:4};
 assert.deepEqual(JSON.parse(await tool.handler(query)),{approved:false});assert.equal(queries,0);
 answer='approve-auto';assert.deepEqual(JSON.parse(await tool.handler(query)),{approved:false});assert.equal(queries,0);
 answer='approve';assert.equal(JSON.parse(await tool.handler(query)).items.length,1);assert.equal(queries,1);
 assert.equal(JSON.parse(await tool.handler({action:'tab',tabId:'tab'})).items[0].current,true);
 movesOnApproval=true;
 await assert.rejects(tool.handler({action:'tab',tabId:'tab'}),/history changed/);
 await assert.rejects(tool.handler({...query,profileId:'other'}),/profile/);
});

test('Remote Desktop opens an authorized private viewer once and keeps the entry ticket out of results',async()=>{
 const engine=engineFixture(),account={accountId:'viewer'};
 let connects=0,closes=0,close;
 const ticket='https://remote.example.test/proteus/enter?t=private-fixture';
 const [tool]=remoteDesktopTools({engine,identity:()=>account,settings:async()=>({handle:async args=>{
  assert.equal(args.identity,account);
  if(args.action==='viewable')return {devices:[{id:deviceId,name:'Test computer'}]};
  if(args.action==='disconnect'){closes++;return {};}
  assert.equal(args.deviceId,deviceId);connects++;
  return {id:'fixture-session',url:ticket,attended:true,expiresAt:'2026-12-04T23:00:00Z'};
 }}),placeViewer:async(run,device,url,disconnect)=>{
  assert.equal(run.id,'chat');assert.equal(device.id,deviceId);assert.equal(url,ticket);
  close=disconnect;return {tabId:'new-tab',destination:{type:'project',id:'origin-project'}};
 }},engine.run.id);
 const args={action:'open',deviceId,operationId},opened=await tool.handler(args);
 assert.equal(JSON.parse(opened).status,'awaiting-owner');assert.equal(JSON.parse(opened).destination.id,'origin-project');
 assert.doesNotMatch(opened,/private-fixture/);assert.doesNotMatch(JSON.stringify(engine.run),/private-fixture/);
 assert.equal(await tool.handler(args),opened);assert.equal(connects,1);
 await close();assert.equal(closes,1);
});
