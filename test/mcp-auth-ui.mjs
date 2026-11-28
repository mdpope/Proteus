import { _electron as electron } from 'playwright';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-auth-ui-'));let app;
try{
 app=await electron.launch({args:['.','--use-mock-keychain','--user-data-dir='+path.join(home,'electron')],env:{...process.env,PROTEUS_HOME:home,PORT:'0'},timeout:60000});const page=await app.firstWindow();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const id=await app.evaluate(async(_,home)=>{const service=process.mainModule.require(process.cwd()+'/desktop/main.cjs').getService(),engine=service.engine;engine.drain=async()=>{};let connected=false,reads=0,logins=0;engine.providers.copilot={mcpStatus:async()=>{reads++;if(engine.authFixtureSlow)await new Promise(r=>setTimeout(r,engine.authFixtureSlow===true?2000:engine.authFixtureSlow));return{servers:[{name:'synthetic-integration',status:connected?'connected':'needs-auth',remote:true}]}},mcpLogin:async()=>{logins++;await new Promise(r=>setTimeout(r,800));setTimeout(()=>{connected=true;},4000);return{server:'synthetic-integration',status:'sign-in-required'};}};engine.authFixtureReads=()=>reads;engine.authFixtureLogins=()=>logins;const run=engine.createRun({...engine.schedules.list()[0],provider:'copilot',model:'synthetic',workspace:{cwd:home,additionalDirectories:[]}});run.status='completed';run.trigger='chat';run.title='Synthetic MCP sign-in fixture';engine.persist(run);return run.id;},home);
 await page.route('**/app.js',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:(await response.text())+'\nwindow.openFixtureChat=id=>runTab({id,title:"Synthetic MCP sign-in fixture"});'});
 });
 await page.reload();await page.locator('#topbar-home').waitFor();
 await page.evaluate(id=>window.openFixtureChat(id),id);await page.locator('#mcp-connections').click();const button=await page.locator('[data-connect-mcp]').elementHandle();await page.waitForTimeout(5500);assert.ok(await button.evaluate(e=>e.isConnected),'Unchanged status polling preserves controls');await app.evaluate(()=>{process.mainModule.require(process.cwd()+'/desktop/main.cjs').getService().engine.authFixtureSlow=6000;});
 const slowCheck=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/mcp'&&response.request().postDataJSON().action==='status');
 await page.locator('#dialog-submit').click();await page.locator('[data-connect-mcp]').click();
 const queuedAt=Date.now();await page.getByText('Waiting for the current connection check before sign-in…',{exact:true}).waitFor();
 await page.getByText('Sign-in failed: A connection check is still running. Wait for it to finish, then retry sign-in.',{exact:true}).waitFor({timeout:4500});
 assert.ok(Date.now()-queuedAt<4500,'A slow check returns bounded retry feedback');assert.equal(await page.locator('[data-connect-mcp]').isDisabled(),false);
 assert.equal(await app.evaluate(()=>process.mainModule.require(process.cwd()+'/desktop/main.cjs').getService().engine.authFixtureLogins()),0,'A timed-out queued sign-in never overlaps the check');
 await slowCheck;await app.evaluate(()=>{process.mainModule.require(process.cwd()+'/desktop/main.cjs').getService().engine.authFixtureSlow=2000;});
 await page.locator('#dialog-submit').click();await page.locator('[data-connect-mcp]').click();
 await page.getByText('Waiting for the current connection check before sign-in…',{exact:true}).waitFor();assert.equal(await page.locator('[data-connect-mcp]').isDisabled(),true);
 await page.getByText('Finish sign-in in the browser on this computer. Checking automatically for the connection…',{exact:true}).waitFor();
 await page.getByText('Connected to synthetic-integration. Continue or steer the chat to retry its work.',{exact:true}).waitFor({timeout:15000});assert.equal(await page.locator('[data-connect-mcp]').count(),0);
 await page.screenshot({path:path.join(home,'proteus-auth-connected.png')});await page.locator('#close-dialog').click();
 const count=await app.evaluate(()=>process.mainModule.require(process.cwd()+'/desktop/main.cjs').getService().engine.authFixtureReads());await page.waitForTimeout(5500);
 assert.equal(await app.evaluate(()=>process.mainModule.require(process.cwd()+'/desktop/main.cjs').getService().engine.authFixtureReads()),count,'Closing dialog stops polling');assert.deepEqual(errors,[]);console.log('MCP bounded check waiting, no overlapping sign-in, automatic completion, stable controls and polling cleanup passed.');
}finally{if(app)await app.close();fs.rmSync(home,{recursive:true,force:true});}
