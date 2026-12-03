const local=new Set(['mtplx','llama-cpp']);
const names={copilot:'Copilot',codex:'Codex',claude:'Claude',openrouter:'OpenRouter',deepseek:'DeepSeek',mtplx:'MTPLX','llama-cpp':'llama.cpp','shared-llm':'Shared local models',rehearsal:'Local rehearsal'};
export const pickerProviderName=id=>names[id]||id;
export const emptyProviderPicker='No providers are shown. Open Engine Room on this computer to show a provider.';

export function providerPickerShows(provider, catalog, preferences) {
  return !(Array.isArray(preferences?.hidden) && preferences.hidden.includes(provider)) && !(preferences?.hideUnconfigured===true &&
    (catalog?.configured===false || catalog?.credentialConfigured===false || catalog?.authenticationRequired===true));
}

function inPickerOrder(items, providerId, preferences) {
  if(!Array.isArray(preferences?.order) || !preferences.order.length)return items;
  const positions=new Map(preferences.order.map((id,index)=>[id,index]));
  return items.sort((first,second)=>(positions.get(providerId(first))??positions.size)-(positions.get(providerId(second))??positions.size));
}

export function providerPickerIDs(ids, statuses, preferences) {
  return inPickerOrder(ids.filter(id=>providerPickerShows(id,statuses[id],preferences)),id=>id,preferences);
}

export function visiblePickerDefaults(defaults, statuses, preferences) {
  if(!defaults.provider || providerPickerShows(defaults.provider,statuses[defaults.provider],preferences))return defaults;
  return {...defaults,provider:'',model:'',reasoningMode:'',reasoningEffort:'',contextTier:'default',serviceTier:''};
}

export function inferenceProviderChoices(statuses={}, {ownerLabel='This computer',ownerId='',selected='',preferences}={}) {
  const choices=[];
  for(const [provider,catalog] of Object.entries(statuses)) {
    if(provider==='local-process'||provider==='shared-llm')continue;
    choices.push({id:provider,provider,label:(names[provider]||provider)+(local.has(provider)?' · '+ownerLabel:''),available:catalog?.available!==false});
  }
  const shared=statuses['shared-llm'],sources=new Map();
  for(const source of [...(shared?.sources||[]),...(shared?.models||[]).map(model=>model.sharedSource).filter(Boolean)]) {
    if(typeof source.hostId!=='string'||!local.has(source.providerId))continue;
    if(source.hostId===ownerId&&statuses[source.providerId])continue;
    const key=JSON.stringify([source.hostId,source.providerId]);
    if(!sources.has(key))sources.set(key,source);
  }
  for(const [key,source] of sources)choices.push({id:'inference:'+encodeURIComponent(key),provider:'shared-llm',sourceHost:source.hostId,sourceProvider:source.providerId,label:(names[source.providerId]||source.providerId)+' · '+(source.hostLabel||'Paired computer'),available:source.available!==false});
  if(!choices.some(choice=>choice.id==='rehearsal'))choices.push({id:'rehearsal',provider:'rehearsal',label:names.rehearsal,available:true});
  if(selected&&!choices.some(choice=>choice.id===selected)) {
    let source;
    if(selected.startsWith('inference:'))try{const [host,provider]=JSON.parse(decodeURIComponent(selected.slice(10)));if(typeof host==='string'&&local.has(provider))source={sourceHost:host,sourceProvider:provider};}catch{}
    const sharedChoice=selected==='shared-llm'||!!source;
    choices.push({id:selected,provider:sharedChoice?'shared-llm':selected,...source,label:sharedChoice?'Saved inference source · unavailable':selected+' · unavailable',available:false});
  }
  const visible=choices.filter(choice=>choice.id===selected || (selected==='shared-llm' && choice.provider===selected) || providerPickerShows(choice.provider,statuses[choice.provider],preferences));
  return inPickerOrder(visible,choice=>choice.provider,preferences);
}
export function modelsForInferenceChoice(models=[],choice={}) {
  return choice.sourceHost?models.filter(model=>model.sharedSource?.hostId===choice.sourceHost&&model.sharedSource?.providerId===choice.sourceProvider):models;
}
