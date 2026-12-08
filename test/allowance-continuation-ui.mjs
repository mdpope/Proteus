import {_electron as electron} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
// Dec 4 regression: the allowance preference must be visible on the failure card, confirm
// that the owner saved it, and continue the chat after the provider-reported reset even
// when the account usage read is unavailable. Synthetic provider and disposable home only.
const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'proteus-allowance-continuation-ui-')));let app;const errors=[];
const inherited=['PATH','HOME','USER','LOGNAME','SHELL','LANG','LC_ALL','TMPDIR'];const env=Object.fromEntries(inherited.filter(key=>process.env[key]!==undefined).map(key=>[key,process.env[key]]));
Object.assign(env,{PROTEUS_HOME:home,PORT:'0',COPILOT_HOME:path.join(home,'copilot'),COPILOT_CLI_PATH:path.join(home,'no-copilot'),PROTEUS_CODEX_PATH:path.join(home,'no-codex'),PROTEUS_CLAUDE_PATH:path.join(home,'no-claude'),CLAUDE_CONFIG_DIR:path.join(home,'claude')});
try{
 const executablePath=process.env.PROTEUS_TEST_EXECUTABLE;
 app=await electron.launch({...(executablePath?{executablePath}:{}),args:[...(executablePath?[]:['.']),'--use-mock-keychain','--user-data-dir='+path.join(home,'browser')],env,timeout:60000});const page=await app.firstWindow();page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push(error.message));await page.locator('#topbar-home').waitFor();
 const id=await app.evaluate(({app},home)=>{
  const service=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService(),engine=service.engine,fixture={calls:[]};service.syntheticAllowance=fixture;
  engine.allowance.readQuota=async()=>({available:false,windows:[],error:'Synthetic usage read unavailable.'});engine.allowance.delayMs=200;
  engine.providers.rehearsal={run:async({prompt,emit})=>{fixture.calls.push(prompt);
   if(fixture.calls.length===1){fixture.resetAt=new Date(Date.now()+6000).toISOString();throw Object.assign(Error('Claude reports an exhausted allowance window. Model: synthetic. Provider-reported reset: soon.'),{code:'PROVIDER_RATE_LIMIT',resetAt:fixture.resetAt});}
   emit('assistant','Synthetic turn continued after the allowance reset');}};
  const run=engine.createRun({schemaVersion:1,id:'synthetic-allowance',name:'Synthetic allowance UI',enabled:false,cron:'0 9 * * *',timezone:'UTC',provider:'rehearsal',model:'',workspace:{cwd:home,additionalDirectories:[]},misfire:'skip',prompt:'Synthetic first turn'},'chat');run.title='Synthetic allowance UI';run.titleKind='manual';engine.persist(run);return run.id;
 },home);
 await page.locator('[data-page="runs"]').first().click();await page.locator('.chat-index-row').filter({hasText:'Synthetic allowance UI'}).click();
 const card=page.locator('.message.system').filter({hasText:'exhausted allowance window'});
 const box=card.getByRole('checkbox',{name:'Continue automatically when allowance resets'});await box.waitFor();assert.equal(await box.isChecked(),false);
 const failure=await app.evaluate(({app},id)=>{const run=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().engine.getRun(id);return run.events.find(event=>event.data?.failure?.kind==='allowance')?.data.failure;},id);
 assert.ok(Number.isFinite(Date.parse(failure.resetAt)),'The provider reset is retained on the failure event');
 await box.check();await card.getByText('On · saved on the executing computer').waitFor();
 const saved=await app.evaluate(({app},id)=>{const run=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService().engine.getRun(id);return structuredClone(run.allowanceContinuation);},id);
 assert.equal(saved.enabled,true);assert.equal(saved.pending.state,'waiting');assert.equal(saved.pending.source,'failure');
 await page.getByText('Synthetic turn continued after the allowance reset',{exact:true}).waitFor({timeout:30000});
 const facts=await app.evaluate(({app},id)=>{const s=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService(),run=s.engine.getRun(id);return {calls:s.syntheticAllowance.calls,resetAt:s.syntheticAllowance.resetAt,status:run.status,enabled:run.allowanceContinuation.enabled,pending:run.allowanceContinuation.pending};},id);
 assert.equal(facts.calls.length,2);assert.match(facts.calls[1],/allowance-limited turn/);assert.equal(facts.pending.state,'delivered');assert.ok(Date.parse(facts.pending.dispatchedAt)>=Date.parse(facts.resetAt),'Never continues before the provider reset');
 assert.equal(facts.enabled,true,'The preference stays on for later limits in this chat');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,synthetic:true,checks:['preference on the failure card','owner-confirmed saved state','provider reset kept on the failure','continues after reset with usage read unavailable','never before reset','preference persists']}));
}finally{await app?.close();fs.rmSync(home,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
