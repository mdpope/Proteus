import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {captureNavigation,verifyNavigation,navigationComparison} from '../src/services/updates/navigation-preservation.js';
import {Updates} from '../src/services/updates/updates.js';
function fixture(){
 const data={workspaces:[{id:'workspace',name:'Synthetic',folders:['/PRIVATE_PATH']}],projects:[{id:'project',name:'Synthetic',workspaceId:'workspace'}],defaultProjectIds:{workspace:'project'},memberships:{chat:{projectId:'project'}},scopes:{'project:project':{revision:1,tabs:[{id:'browser',type:'browser',url:'https://PRIVATE_URL.invalid',history:{entries:[{id:'a',url:'https://PRIVATE_URL.invalid'}],index:0}},{id:'chat:chat',type:'chat',chatId:'chat'}],closed:{retired:1}}}};
 const session={active:'runtime-browser',tabs:[{id:'project-root',type:'workspace',projectId:'project'},{id:'runtime-browser',contentTabId:'browser',type:'browser',parentId:'project-root'}],chatDrafts:{chat:'PRIVATE_DRAFT'}};
 const service={context:{config:()=>data},workspaceProjects:{read:()=>data},contentTabs:{read:()=>data},navigationSessions:()=>[{id:'window',session}]};
 return {data,session,service};
}
test('private upgrade receipts compare canonical navigation and tolerate runtime view remapping',()=>{
 const f=fixture(),before=captureNavigation(f.service);assert.doesNotMatch(JSON.stringify(before),/PRIVATE_PATH|PRIVATE_URL|PRIVATE_DRAFT/);
 f.session.tabs[1].id='new-runtime-browser';f.session.active='new-runtime-browser';
 assert.deepEqual(verifyNavigation(before,captureNavigation(f.service)),{workspaces:1,projects:1,scopes:1,tabs:2,windows:1});
});
test('loss, reassignment, order/history corruption and closed-tab resurrection block acceptance',()=>{
 for(const corrupt of [f=>f.data.workspaces=[],f=>f.data.projects[0].workspaceId='wrong',f=>f.data.memberships.chat.projectId='wrong',f=>f.data.scopes['project:project'].tabs.reverse(),f=>f.data.scopes['project:project'].tabs.pop(),f=>f.data.scopes['project:project'].tabs[0].history.entries=[],f=>f.data.scopes['project:project'].closed={},f=>f.session.chatDrafts={}]){
  const f=fixture(),before=captureNavigation(f.service);corrupt(f);assert.throws(()=>verifyNavigation(before,captureNavigation(f.service)),/changed during upgrade/);
 }
});

test('failed preservation identifies affected identities without paths, URLs or drafts',()=>{
 const f=fixture(),before=captureNavigation(f.service);f.data.scopes['project:project'].tabs[0].history.entries=[];
 const comparison=navigationComparison(before,captureNavigation(f.service));assert.equal(comparison.verified,false);assert.equal(comparison.expected.tabs,2);assert.equal(comparison.found.tabs,2);
 assert.deepEqual(comparison.differences,[{kind:'tab',id:'browser',detail:'descriptor-changed'}]);assert.doesNotMatch(JSON.stringify(comparison),/PRIVATE_URL|PRIVATE_PATH|PRIVATE_DRAFT/);
 assert.equal(navigationComparison(before,before).verified,true);
});

test('window mismatch reports changed fields and tab placements without exposing drafts',()=>{
 const f=fixture(),before=captureNavigation(f.service);
 f.session.tabs[1].parentId=null;f.session.tabs.push({id:'new-tab',type:'browser'});
 f.session.active='new-tab';f.session.chatDrafts.chat='NEW_PRIVATE_DRAFT';
 const after=captureNavigation(f.service),comparison=navigationComparison(before,after);
 assert.equal(comparison.verified,false);
 assert.ok(comparison.differences.some(row=>row.kind==='window-tab'&&row.id==='browser'&&row.windowId==='window'&&row.detail==='placement-changed'));
 assert.ok(comparison.differences.some(row=>row.kind==='window-tab'&&row.id==='new-tab'&&row.detail==='added'));
 for(const field of ['active-changed','drafts-changed','tab-order-or-membership-changed'])assert.ok(comparison.differences.some(row=>row.detail===field));
 assert.doesNotMatch(JSON.stringify(comparison),/PRIVATE_DRAFT|PRIVATE_URL|PRIVATE_PATH/);
 assert.throws(()=>verifyNavigation(before,after),/changed during upgrade/);
 const old=structuredClone(before);delete old.windows[0].details;
 assert.deepEqual(navigationComparison(old,after).differences,[{kind:'windows',id:'window',detail:'state-changed'}]);
});

test('two windows in one project retain independent selection and diagnose only the affected window',()=>{
 const f=fixture(),other=structuredClone(f.session);
 other.tabs[1].id='other-runtime';other.active='project-root';other.chatDrafts.chat='other private draft';
 f.service.navigationSessions=()=>[{id:'first',session:f.session},{id:'second',session:other}];
 const before=captureNavigation(f.service);
 f.session.tabs[1].id='first-restored';f.session.active='first-restored';other.tabs[1].id='second-restored';
 assert.equal(navigationComparison(before,captureNavigation(f.service)).verified,true);
 other.tabs[1].hidden=true;const result=navigationComparison(before,captureNavigation(f.service));
 assert.equal(result.verified,false);assert.ok(result.differences.some(row=>row.kind==='window-tab'&&row.windowId==='second'&&row.id==='browser'&&row.detail==='placement-changed'));
 assert.ok(!result.differences.some(row=>row.id==='first'||row.windowId==='first'));
 assert.throws(()=>verifyNavigation(before,captureNavigation(f.service)),/changed during upgrade/);
});

test('rollback preserves the candidate boot’s navigation evidence',t=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-navigation-'));
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const f=fixture(),receipt={runs:[],navigation:captureNavigation(f.service)};
 const job={id:'job',file:path.join(directory,'job.json'),preservationHash:'fixture-hash',outcome:'updated'};
 const controller=Object.create(Updates.prototype);
 Object.assign(controller,{service:f.service,sessionId:'candidate-session'});
 f.session.chatDrafts={};
 assert.throws(()=>controller.preservedNavigation(job,receipt),/changed during upgrade/);
 const read=filename=>JSON.parse(fs.readFileSync(path.join(directory,filename),'utf8'));
 const candidate=read('navigation-verification-candidate.json');
 assert.equal(candidate.sessionId,'candidate-session');
 assert.ok(candidate.comparison.differences.some(row=>row.detail==='drafts-changed'));

 controller.sessionId='rollback-session';
 job.outcome='rollback';
 f.session.chatDrafts.chat='PRIVATE_DRAFT';
 assert.equal(controller.preservedNavigation(job,receipt).navigation.windows,1);
 const rollback=read('navigation-verification-rollback.json');
 assert.equal(rollback.sessionId,'rollback-session');
 assert.equal(rollback.comparison.verified,true);
 assert.deepEqual(read('navigation-verification.json'),rollback);
 assert.deepEqual(read('navigation-verification-candidate.json'),candidate);
});
