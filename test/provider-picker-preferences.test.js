import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {inferenceProviderChoices, providerPickerIDs, visiblePickerDefaults} from '../public/features/chats/provider-choices.js';
import {ModelCatalog} from '../src/models/model-catalog.js';
import {copilotAgentTools} from '../src/services/chats/agent-tools.js';
import {remoteState} from '../src/services/remote/remote.js';
import {providerPickerPreferences, providerPickerTools} from '../src/services/settings/provider-picker.js';
import {SettingsStore} from '../src/services/settings/settings.js';

const statuses={
  copilot:{available:true}, codex:{available:false,configured:true,error:'Temporarily offline'},
  claude:{available:false,authenticationRequired:true}, deepseek:{available:false,credentialConfigured:false},
  'llama-cpp':null, 'shared-llm':{sources:[
    {hostId:'first',providerId:'mtplx',hostLabel:'First',available:true},
    {hostId:'second',providerId:'llama-cpp',hostLabel:'Second',available:false}
  ]}
};

test('provider picker preserves defaults and uses owner order and visibility only for fresh choices', () => {
  const before=inferenceProviderChoices(statuses);
  assert.deepEqual(before.map(choice=>choice.provider),['copilot','codex','claude','deepseek','llama-cpp','shared-llm','shared-llm','rehearsal']);
  const preferences={order:['shared-llm','codex','future-provider'],hidden:['copilot','rehearsal'],hideUnconfigured:true};
  const visible=inferenceProviderChoices(statuses,{preferences});
  assert.deepEqual(visible.map(choice=>choice.provider),['shared-llm','shared-llm','codex','llama-cpp']);
  assert.deepEqual(visible.slice(0,2).map(choice=>choice.sourceHost),['first','second']);
  assert.equal(visible[1].available,false);
  assert.deepEqual(providerPickerIDs(Object.keys(statuses),statuses,preferences),['shared-llm','codex','llama-cpp']);
  const defaults={provider:'copilot',model:'old',reasoningEffort:'high',contextTier:'long',serviceTier:'fast',timezone:'UTC'};
  assert.equal(visiblePickerDefaults(defaults,statuses,{}),defaults);
  assert.deepEqual(visiblePickerDefaults(defaults,statuses,preferences),{provider:'',model:'',reasoningMode:'',reasoningEffort:'',contextTier:'default',serviceTier:'',timezone:'UTC'});
  assert.equal(defaults.provider,'copilot');
});

test('selected providers and exact shared sources survive hiding and unavailable catalogs', () => {
  const prefs={hidden:[...Object.keys(statuses),'rehearsal']};
  assert.deepEqual(inferenceProviderChoices(statuses,{preferences:prefs}),[]);
  assert.equal(inferenceProviderChoices(statuses,{preferences:prefs,selected:'copilot'})[0].available,true);
  const [firstShared]=inferenceProviderChoices(statuses).filter(choice=>choice.provider==='shared-llm');
  assert.deepEqual(inferenceProviderChoices(statuses,{preferences:prefs,selected:firstShared.id}),[firstShared]);
  const [unavailable]=inferenceProviderChoices({...statuses,'shared-llm':null},{preferences:prefs,selected:firstShared.id});
  assert.equal(unavailable.available,false);
  assert.equal(unavailable.sourceHost,'first');
});

test('picker settings persist with revision checks and are projected per owner without filtering execution defaults',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'proteus-provider-picker-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const first=new SettingsStore(root,root), secondHome=path.join(root,'second');
  fs.mkdirSync(secondHome);
  const second=new SettingsStore(secondHome,secondHome);
  const initial=first.get();
  const settings=first.save({...initial,preferences:{clickedLinks:'system'}},initial.revision);
  const [tool]=providerPickerTools(request=>providerPickerPreferences(first,request,Object.keys(statuses)));
  assert.deepEqual(copilotAgentTools([tool.name]),[tool.name]);
  const configured={order:['deepseek','copilot'],hidden:['copilot'],hideUnconfigured:true};
  const saved=JSON.parse(await tool.handler({action:'set',preferences:configured,expectedRevision:settings.revision}));
  assert.deepEqual(saved.preferences,configured);
  assert.ok(saved.providers.includes('deepseek'));
  await assert.rejects(tool.handler({action:'set',preferences:{hidden:[]},expectedRevision:settings.revision}),/changed outside/);
  await assert.rejects(tool.handler({action:'set',preferences:{order:['copilot','copilot']},expectedRevision:saved.revision}),/unique/);
  assert.equal(first.get().preferences.clickedLinks,'system');
  const service={engine:{listRuns:()=>[],providers:{},schedules:{list:()=>[]}},context:{get:()=>({entries:[]})},catalogs:Object.fromEntries(Object.entries(statuses).map(([id,value])=>[id,{value}]))};
  const owner=remoteState({...service,settings:new SettingsStore(root,root)}), legacy=remoteState({...service,settings:second});
  assert.deepEqual(owner.providerPicker,configured);
  assert.deepEqual(owner.providerStatuses,statuses);
  assert.equal(owner.defaults.provider,'copilot');
  assert.equal(legacy.providerPicker,undefined);
  assert.equal(legacy.defaults.provider,'copilot');
});

test('provider discovery retains explicit setup metadata through a failed catalog refresh',async()=>{
  const catalog=new ModelCatalog(async()=>({available:false,configured:false,error:'Sign in first'}));
  assert.equal((await catalog.get()).configured,false);
  catalog.load=async()=>({available:true,models:[{id:'synthetic'}]});
  assert.equal((await catalog.get(true)).configured,undefined);
  assert.equal(catalog.value.available,true);
});
