// Two disposable owners and a loopback relay. All terminal input is synthetic.
import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {startServer} from '../src/server.js';
import {startRelay} from '../relay/server.js';
import {secret} from '../src/services/remote/remote-crypto.js';
import {TerminalStore} from '../src/services/tools/terminals.js';
import {remoteTerminals} from '../src/services/tools/remote-terminals.js';
import {until} from './remote-client.mjs';

const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'pterm-pair-')));
function home(name){
 const folder=path.join(root,name),cwd=path.join(folder,'work');
 fs.mkdirSync(cwd,{recursive:true});
 fs.writeFileSync(path.join(folder,'settings.json'),JSON.stringify({schemaVersion:1,provider:'rehearsal',model:'',timezone:'UTC',workspace:{cwd,additionalDirectories:[]},skillDirectories:[],mcpServers:{}}));
 return folder;
}
let app, owner, relay, store;
try{
 const token=secret();relay=await startRelay({port:0,token});
 const url='ws://127.0.0.1:'+relay.port,ownerHome=home('destination'),clientHome=home('controller');
 owner=await startServer({home:ownerHome,port:0,timers:false});
 store=new TerminalStore(ownerHome,{workspaceFiles:owner.workspaceFiles});
 owner.remoteTerminal=(action,args,authorize)=>remoteTerminals(store,action,args,authorize);
 const profile=store.profiles();
 store.saveProfiles([{...profile.profiles[0],name:'Destination profile',shell:'/bin/sh',command:'printf "OWNER_READY\\n"; read line; printf "OWNER_RESULT:%s\\n" "$line"; read finish'}],profile.revision);
 const original=await store.create({profileId:'default'});
 await owner.remote.configure({enabled:true,mode:'external',label:'Terminal destination',relayURL:url,publicURL:url,relayToken:token});
 await until(()=>owner.remote.status==='online');
 app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+path.join(clientHome,'browser')],env:{...process.env,PROTEUS_HOME:clientHome,PORT:'0'},timeout:60000});
 const page=await app.firstWindow();page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.locator('#topbar-home').waitFor();
 const invitation=await owner.remote.pairing();
 await page.evaluate(code=>window.desktop.peers({action:'pair',code}),invitation.code);
 const device=owner.remote.info().devices[0],hostId=owner.remote.identity().hostId;
 await page.evaluate(hostId=>window.desktop.peers({action:'connect',hostId}),hostId);
 const request=(method,args={})=>page.evaluate(input=>window.desktop.peers({action:'request',...input}),{hostId,method,args});
 await assert.rejects(request('terminal.options'),/Enable Use terminal sessions/);
 await assert.rejects(request('terminal.read',{id:original.id}),/Enable Use terminal sessions/);
 await assert.rejects(request('terminal.read',{id:original.id,archive:true}),/Enable Use terminal sessions/);
 owner.remote.setTerminalAccess(device.id,true);
 assert.equal(owner.remote.info().devices[0].terminalAccess,true);
 assert.equal(store.info(store.find(original.id)).agentShared,false);
 const open=async()=>{
  await page.locator('#tab-add-menu summary').click();
  await page.locator('#main [data-new-tab-action]').filter({hasText:/^Terminal$/}).click();
  await page.locator('#terminal-computer').selectOption(hostId);
  await page.locator('#terminal-session option').filter({hasText:'Destination profile'}).waitFor({state:'attached'});
 };
 await open();await page.locator('#terminal-session').selectOption('live:'+original.id);
 await page.locator('#dialog-submit').click();await page.locator('.remote-terminal-page canvas').waitFor();
 assert.equal(store.sessions.size,1);
 assert.match(await page.locator('[data-terminal-status]').textContent(),/Terminal destination.*Started in/);
 assert.equal(await page.locator('[data-terminal-share]').isDisabled(),true);
 await page.locator('.terminal-canvas textarea').focus();
 await page.keyboard.type('SYNTHETIC_REMOTE');await page.keyboard.press('Enter');
 await until(()=>store.snapshot(original.id).data.includes('OWNER_RESULT:SYNTHETIC_REMOTE'));
 const response=await request('terminal.read',{id:original.id});
 assert.match(response.data,/OWNER_RESULT:SYNTHETIC_REMOTE/);
 assert.equal((await request('terminal.read',{id:original.id,cursor:response.cursor})).data,'');
 await page.getByRole('button',{name:'Output history',exact:true}).click();
 await until(async()=> (await page.locator('.terminal-history-page').textContent()).includes('OWNER_RESULT:SYNTHETIC_REMOTE'));
 await page.locator('#close-dialog').click();
 await page.locator('[data-close="terminal:peer:'+hostId+':'+original.id+'"]').click();
 assert.equal(store.info(store.find(original.id)).status,'running','Closing the view keeps the owner shell');
 await open();await page.locator('#terminal-session').selectOption('process');
 await page.locator('#terminal-profile').selectOption('default');await page.locator('#dialog-submit').click();
 await page.locator('.remote-terminal-page canvas').waitFor();
 const created=[...store.sessions.values()].find(record=>record.id!==original.id);
 assert.equal(created.profile.name,'Destination profile');
 await until(()=>store.snapshot(created.id).data.includes('OWNER_READY'));
 owner.remote.setTerminalAccess(device.id,false);
 await page.locator('[data-terminal-problem]').filter({hasText:'Enable Use terminal sessions'}).waitFor();
 assert.equal(await page.locator('.remote-terminal-page canvas').count(),0);
 await assert.rejects(request('terminal.input',{id:created.id,data:'REVOKED_INPUT\r'}),/Enable Use terminal sessions/);
 await assert.rejects(request('terminal.create',{profileId:'default',rootId:'',directory:''}),/Enable Use terminal sessions/);
 assert.doesNotMatch(store.snapshot(created.id).data,/REVOKED_INPUT/);
 assert.deepEqual(errors,[]);
 console.log('Remote terminals passed owner grants, existing PTY I/O, profile launch, detach, and live revocation.');
}finally{
 await app?.close();await store?.dispose();await owner?.close();await relay?.close();
 fs.rmSync(root,{recursive:true,force:true});
}
