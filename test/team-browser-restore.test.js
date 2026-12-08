import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreTeamBrowsers} from '../public/models/team-browser-restore.js';

test('team restoration reuses same-window views and recreates missing views with retained history',async()=>{
 const history={entries:[{id:'entry',url:'https://example.test/'}],index:0,currentEntryId:'entry',revision:2};
 const team={active:'local-two',tabs:[{id:'local-one',type:'browser',browserId:'old-one',contentTabId:'shared-one',history},{id:'local-two',type:'browser',browserId:'old-two',contentTabId:'shared-two',history,navigationPending:true},{id:'note',type:'scratch'}]};
 const created=[];const result=await restoreTeamBrowsers(team,[{id:'native-one',group:'team',restoreIdentity:'shared-one'},{id:'other-window',group:'main',restoreIdentity:'shared-two'}],async tab=>{created.push(structuredClone(tab));return {id:'native-two'};});
 assert.equal(result.active,'local-two');assert.equal(result.tabs[0].browserId,'native-one');assert.equal(result.tabs[1].browserId,'native-two');
 assert.deepEqual(created[0].history,history);assert.equal(created[0].navigationPending,true);assert.equal(result.tabs[2].id,'note');assert.equal(team.tabs[1].browserId,'old-two');
});
test('failed restoration retains its saved tab and retries on a subsequent restore',async()=>{
 const team={tabs:[{id:'view',type:'browser',browserId:'old',contentTabId:'shared',url:'https://example.test/',history:{entries:[],index:-1}}]};
 const failed=await restoreTeamBrowsers(team,[],async()=>{throw Error('unavailable');});
 assert.equal(failed.tabs[0].restoreFailed,true);assert.equal(failed.tabs[0].browserId,'old');assert.deepEqual(failed.tabs[0].history,team.tabs[0].history);
 const restored=await restoreTeamBrowsers(failed,[],async()=>({id:'new'}));assert.equal(restored.tabs[0].browserId,'new');assert.equal(restored.tabs[0].restoreFailed,undefined);
});
