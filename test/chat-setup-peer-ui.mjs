// Isolated Electron home and two loopback hosts. No operational prompts or real pairing keys.
import {_electron as electron} from 'playwright';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import assert from 'node:assert/strict';
import {startServer} from '../src/server.js';import {startRelay} from '../relay/server.js';import {atomicJSON} from '../src/shared/files.js';import {secret} from '../src/services/remote/remote-crypto.js';import {until} from './remote-client.mjs';
const home=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-desktop-peers-ui-')),localHome=path.join(home,'local'),apps=[],token=secret(),relay=await startRelay({port:0,token}),url=`ws://127.0.0.1:${relay.port}`,errors=[];
let app,page;
function settings(h,provider='rehearsal'){const cwd=path.join(h,'workspace');fs.mkdirSync(cwd,{recursive:true});atomicJSON(path.join(h,'settings.json'),{schemaVersion:1,provider,model:provider==='copilot'?'synthetic':'',reasoningEffort:provider==='copilot'?'high':'',serviceTier:provider==='copilot'?'fast':'',contextTier:provider==='copilot'?'default':'',timezone:'UTC',workspace:{cwd,additionalDirectories:[]},skillDirectories:[],mcpServers:{}});return cwd;}
settings(localHome);
async function launch(){app=await electron.launch({...(process.env.PROTEUS_PREVIEW_EXECUTABLE?{executablePath:process.env.PROTEUS_PREVIEW_EXECUTABLE,args:['--use-mock-keychain']}:{args:['.','--use-mock-keychain','--user-data-dir='+path.join(localHome,'electron')]}),env:{...process.env,PROTEUS_HOME:localHome,PROTEUS_PREVIEW_HOME:path.join(home,'preview'),CODEX_HOME:path.join(home,'unused-codex'),COPILOT_HOME:path.join(home,'unused-copilot'),PORT:'0'},timeout:60000});page=await app.firstWindow();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));await page.route('**/api/usage',route=>route.fulfill({json:{providers:Object.fromEntries(['copilot','codex','claude'].map((id,i)=>[id,{windows:[{id:'fixture',label:'Synthetic allowance',remainingPercent:75-i*10}]}]))}}));await page.locator('#tab-add-menu summary').waitFor();}
try{
 for(const label of ['Alpha','Beta']){const h=path.join(home,label),cwd=settings(h,'copilot');fs.writeFileSync(path.join(cwd,'AGENTS.md'),'# '+label+' synthetic instructions');fs.mkdirSync(path.join(cwd,'.github/agents'),{recursive:true});fs.writeFileSync(path.join(cwd,'.github/agents',label+'.agent.md'),'---\nname: '+label+' helper\ndescription: Synthetic agent\n---\nRead only synthetic fixtures.');fs.mkdirSync(path.join(cwd,'.github/skills',label),{recursive:true});fs.writeFileSync(path.join(cwd,'.github/skills',label,'SKILL.md'),'---\nname: '+label+'-skill\ndescription: Synthetic skill\n---\nUse synthetic data.');const remote=await startServer({home:h,port:0,timers:false,providers:{copilot:{acceptedMediaTypes:['image/png'],status:async()=>({available:true,models:[]}),steer:async()=>{},run:async({ask,emit,run})=>{if(run.schedule.prompt==='Question draft fixture'){await ask({type:'question',question:label+' fixture question'});}else await ask({type:'permission',details:{kind:'read',path:cwd}});emit('assistant',label+' synthetic completed');}},claude:{status:async()=>({available:true,models:[{id:'alternate',name:label+' alternate model',controls:{reasoningEfforts:['high'],contextTiers:[{id:'default',promptTokens:2000}],serviceTiers:[{id:'fast',name:'Fast'}]}}]}),run:async({emit})=>emit('assistant',label+' alternate provider completed')}}});const receive=remote.remote.receive.bind(remote.remote);remote.remote.receive=async(peer,packet)=>{try{return await receive(peer,packet);}catch(error){console.error('Synthetic host rejection:',error.message,'type:',packet.type,'sequence:',packet.seq,'expected:',peer.incoming+1);throw error;}};const catalog={available:true,models:[{id:'synthetic',name:label+' model',controls:{reasoningEfforts:['low','high'],contextTiers:[{id:'default',promptTokens:1000}],serviceTiers:[{id:'fast',name:'Fast'}]}}]};for(const kind of ['shared','optional']){fs.mkdirSync(path.join(h,kind));fs.writeFileSync(path.join(h,kind,'AGENTS.md'),'# '+label+' '+kind+' context');}remote.context.mutate(config=>{config.libraryFolders=[path.join(h,'shared'),path.join(h,'optional')];config.universalFolders=[path.join(h,'shared')];},remote.context.config().revision);await remote.context.refreshAsync();remote.catalogs.copilot.value=catalog;remote.catalogs.copilot.get=async()=>catalog;await remote.remote.configure({enabled:true,mode:'external',label,relayURL:url,publicURL:url,relayToken:token});await until(()=>remote.remote.status==='online');apps.push(remote);}
 await launch();
 const preference=(app,providerPicker)=>{const settings=app.settings.get();app.settings.save({...settings,preferences:{...settings.preferences,providerPicker}},settings.revision);};
 preference(apps[0],{order:['claude','copilot'],hidden:['codex']});
 preference(apps[1],{hidden:['claude']});
 await page.locator('[data-page="engine"]').click();await page.locator('[data-engine-section="providers"]').click();
 const picker=page.locator('[data-provider-picker]');await picker.locator('[data-picker-provider="copilot"]').uncheck();
 const move=picker.locator('[data-picker-down="copilot"]');await move.focus();
 await page.evaluate(async owner=>{
  window.fixturePickerRefreshes=0;
  const observer=new MutationObserver(records=>{if(records.some(event=>[...event.removedNodes].some(node=>node instanceof Element&&node.matches('[data-provider-picker]'))))window.fixturePickerRefreshes++;});
  observer.observe(document.querySelector('#main'),{childList:true});
  const {settings}=await fetch('/api/state?summaries=1').then(response=>response.json());
  const response=await fetch('/api/settings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({expectedRevision:settings.revision,settings:{...settings,preferences:{...settings.preferences,computerOrder:[owner]}}})});
  if(!response.ok)throw Error('Could not trigger a fixture owner settings refresh.');
 },apps[0].remote.config.hostId);
 await page.waitForFunction(()=>window.fixturePickerRefreshes>0);
 assert.equal(await move.evaluate(button=>button===document.activeElement),true,'Picker refresh preserves keyboard focus');
 assert.equal(await picker.locator('[data-picker-provider="copilot"]').isChecked(),false,'Picker refresh preserves the unsaved draft');
 const orderedProviders=()=>picker.locator('[data-picker-provider]').evaluateAll(fields=>fields.map(field=>field.dataset.pickerProvider));
 const beforeMove=await orderedProviders();await move.press('Enter');const reordered=await orderedProviders();
 assert.equal(reordered.indexOf('copilot'),beforeMove.indexOf('copilot')+1);
 await picker.locator('[data-picker-save]').click();await picker.getByText('Picker preferences saved.').waitFor();
 assert.ok(await page.locator('[data-provider-auth="copilot"]').count(),'Hidden provider retains its Engine Room setup controls');
 const savedPicker=JSON.parse(fs.readFileSync(path.join(localHome,'settings.json'),'utf8')).preferences.providerPicker;
 assert.deepEqual(savedPicker.hidden,['copilot']);assert.deepEqual(savedPicker.order,reordered);
 const [a,b]=apps.map(v=>v.remote.config.hostId);
 for(let i=0;i<apps.length;i++){await page.locator('[data-page="engine"]').click();await page.locator('[data-engine-section="connections"]').click();await page.locator('#peer-code').waitFor();assert.equal(await page.locator('#peer-label').count(),0);await page.locator('#peer-code').fill((await apps[i].remote.pairing()).code);await page.locator('#peer-pair').click();await page.locator(`[data-peer-connect="${apps[i].remote.config.hostId}"]`).waitFor();}

 await page.locator('#tab-add-menu summary').click();await page.locator('.new-tab-actions button').filter({hasText:'New chat'}).click();const root=()=>page.locator('#main [data-chat-setup]'),field=name=>root().locator('[id$="-'+name+'"]');await field('prompt').fill('Synthetic owner-scoped unsent peer draft');assert.equal(await field('provider-route').locator('option[value="copilot"]').count(),0);await field('title').fill('Owner-scoped peer rehearsal');await field('destination').locator('option[value="'+a+'"]').waitFor({state:'attached'});await field('destination').selectOption(a);
 await field('peer-provider-route').locator('option[value="claude"]').waitFor({state:'attached'});
 assert.deepEqual(await field('peer-provider-route').locator('option').evaluateAll(options=>options.slice(1,3).map(option=>option.value)),['claude','copilot']);
 assert.equal(await field('peer-provider-route').locator('option[value="codex"]').count(),0);
 await field('peer-prompt').waitFor();assert.equal(await field('peer-prompt').inputValue(),'Synthetic owner-scoped unsent peer draft');await field('peer-provider-route').selectOption('copilot');await field('peer-model').locator('option[value="synthetic"]').waitFor({state:'attached'});assert.match(await field('peer-folders').innerText(),/Alpha/);assert.equal(await root().locator('.new-chat-toolbar [data-model-picker$="-peer-model"]').count(),1,'remote setup uses the shared composer model controls');assert.equal(await field('peer-context-preview').isVisible(),false,'no empty context preview box');await root().locator('.peer-source-folders summary').click();assert.ok((await root().locator('.peer-source-folders').innerText()).trim().length>'Other configured source folders'.length,'source folder details show content or an explicit empty state');await page.screenshot({path:process.env.PEER_SETUP_SCREENSHOT||'/private/tmp/proteus-chat-setup-peer.png'});await root().locator('.new-chat-composer').screenshot({path:process.env.PEER_COMPOSER_SCREENSHOT||'/private/tmp/proteus-chat-setup-peer-composer.png'});await root().locator('.peer-sources summary').click();assert.ok(await root().locator('[data-source-kind-icon="agent"]').count());const optionalId=apps[0].context.get().entries.find(entry=>entry.path.includes('/Alpha/optional/')).id;await root().locator('[data-peer-source="'+optionalId+'"]').check();
 const setupId=await root().getAttribute('data-chat-setup');const browser=await page.evaluate(()=>window.desktop.browser({action:'create'}));await page.locator('[data-tab="'+browser.id+'"]').click();await page.locator('#browser-home-url').waitFor();await page.locator('[data-tab="'+setupId+'"]').click();assert.equal(await field('peer-prompt').inputValue(),'Synthetic owner-scoped unsent peer draft');assert.equal(await root().locator('[data-peer-source="'+optionalId+'"]').isChecked(),true);
 await field('destination').selectOption(b);await field('peer-prompt').waitFor();assert.equal(await field('peer-provider').inputValue(),'');assert.equal(await field('peer-provider-route').locator('option[value="claude"]').count(),0);assert.equal(await field('peer-prompt').inputValue(),'Synthetic owner-scoped unsent peer draft');assert.ok(!(await field('peer-chat-fields').innerText()).includes('/Alpha/'));assert.equal(await root().locator('[data-peer-source]:checked').count(),0);
 const alpha=apps[0],crossRoot=path.join(home,'Alpha','separate-workspace'),instruction=path.join(crossRoot,'AGENTS.md');
 fs.mkdirSync(crossRoot);fs.writeFileSync(instruction,'# Cross-workspace paired source\nOriginal');
 alpha.context.mutate(config=>{config.workspaces.push({...structuredClone(config.workspaces[0]),id:'separate-source',name:'Separate fixture workspace',cwd:crossRoot});},alpha.context.config().revision);
 await alpha.context.refreshAsync();
 const sourceId=alpha.context.get('separate-source').entries.find(entry=>entry.path===fs.realpathSync(instruction)).id;
 alpha.context.mutate(config=>{config.favorites=[...config.favorites,sourceId];},alpha.context.config().revision);
 const commands=[];let pendingRefresh,releaseRefresh,enteredRefresh,drop;
 const command=alpha.remote.command.bind(alpha.remote);
 alpha.remote.command=async(peer,message)=>{
   if(['chat.start','chat.context.refresh','chat.start.status'].includes(message.method))commands.push(message);
   if(message.method==='chat.context.refresh'&&pendingRefresh){enteredRefresh=true;await pendingRefresh;}
   return command(peer,message);
 };
 const send=alpha.remote.send.bind(alpha.remote);
 alpha.remote.send=(peer,message,method)=>{
   if(drop&&method==='chat.start'&&message.type==='result'&&message.result?.runId){drop=false;return;}
   return send(peer,message,method);
 };
 await field('destination').selectOption(a);
 await field('peer-provider-route').selectOption('claude');
 await field('peer-model').locator('option[value="alternate"]').waitFor({state:'attached'});
 await field('peer-model').selectOption('alternate');
 await field('peer-model-effort').selectOption('high');
 await field('peer-model-speed').selectOption('fast');
 if(!await root().locator('.peer-sources').evaluate(details=>details.open))await root().locator('.peer-sources summary').click();
 const source=()=>root().locator('[data-peer-source="'+sourceId+'"]');
 await source().check();
 await field('peer-source-filter').fill('cross-workspace');
 fs.writeFileSync(instruction,'# Cross-workspace paired source\nUpdated');
 await field('peer-prompt').press('Enter');
 const feedback=()=>root().locator('.new-chat-context-feedback');
 await feedback().getByText(/Cross-workspace paired source changed on disk/).waitFor();
 assert.equal(alpha.engine.listRuns().length,0);
 const failed=commands.find(message=>message.method==='chat.start');
 assert.ok(failed?.args.selectedIds.includes(sourceId));
 await page.evaluate(hostId=>window.desktop.peers({action:'disconnect',hostId}),a);
 await root().getByRole('button',{name:'Refresh context',exact:true}).click();
 await feedback().getByText(/disconnected|reconnecting/i).waitFor();
 assert.equal(await field('peer-prompt').inputValue(),'Synthetic owner-scoped unsent peer draft');
 await page.evaluate(hostId=>window.desktop.peers({action:'connect',hostId}),a);
 pendingRefresh=new Promise(resolve=>{releaseRefresh=resolve;});
 await root().getByRole('button',{name:'Retry refresh',exact:true}).click();
 await until(()=>enteredRefresh);
 await root().locator('[data-refresh-picker]').evaluate(button=>{button.click();button.click();});
 await field('peer-prompt').fill('Synthetic owner-scoped unsent peer draft\nEdited while refreshing');
 await page.locator('#tab-add-menu summary').click();
 await page.locator('.new-tab-actions button').filter({hasText:'New chat'}).click();
 await field('destination').selectOption(b);
 await field('peer-prompt').fill('Beta unsent draft stays independent.');
 releaseRefresh();pendingRefresh=null;
 await until(()=>commands.some(message=>message.method==='chat.context.refresh'&&message.args.previousStartId===failed.id));
 assert.equal(await field('peer-prompt').inputValue(),'Beta unsent draft stays independent.');
 assert.equal(await feedback().innerText(),'');
 await page.locator('[data-tab="'+setupId+'"]').click();
 await feedback().getByText('Context refreshed',{exact:true}).waitFor();
 assert.equal(commands.filter(message=>message.method==='chat.context.refresh').length,1);
 assert.equal(await source().isChecked(),true);
 assert.equal(await field('peer-source-filter').inputValue(),'cross-workspace');
 assert.equal(await field('peer-model-effort').inputValue(),'high');
 assert.equal(await field('peer-model-speed').inputValue(),'fast');
 assert.equal(await field('peer-prompt').inputValue(),'Synthetic owner-scoped unsent peer draft\nEdited while refreshing');
 assert.equal(alpha.engine.listRuns().length,0);
 drop=true;
 await field('peer-prompt').press('Enter');
 await until(()=>!drop&&alpha.engine.listRuns().length===1);
 await page.reload();
 await field('peer-prompt').waitFor();
 await root().getByRole('button',{name:'Check Send status',exact:true}).click();
 await until(()=>page.evaluate(async()=>{const s=await window.desktop.workspaceSession({action:'get'});return s.tabs.find(t=>t.id===s.active)?.type==='remote-run';}));
 const starts=commands.filter(message=>message.method==='chat.start'),checked=commands.filter(message=>message.method==='chat.start.status');
 assert.equal(starts.length,2);assert.notEqual(starts[0].id,starts[1].id);
 assert.equal(checked.at(-1).args.requestId,starts[1].id);
 const created=alpha.engine.listRuns()[0];
 assert.equal(alpha.engine.listRuns().length,1);assert.equal(apps[1].engine.listRuns().length,0);
 assert.equal(created.schedule.provider,'claude');assert.equal(created.schedule.model,'alternate');
 assert.equal(created.schedule.prompt,'Synthetic owner-scoped unsent peer draft\nEdited while refreshing');
 assert.equal(created.schedule.context.entries.find(entry=>entry.id===sourceId).content,'# Cross-workspace paired source\nUpdated');
 assert.deepEqual(errors,[]);
 console.log('PASS paired New Chat retains its owner and draft through offline retry and navigation, replaces a proven stale request after refresh, and resolves a dropped Send acknowledgement through the original receipt');
}finally{await app?.close();for(const remote of apps)await remote.close();await relay.close();fs.rmSync(home,{recursive:true,force:true,maxRetries:10,retryDelay:100});}
