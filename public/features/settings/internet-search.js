import {computerName} from '../../services/remote/computer-identity.js';
import {mountAttachmentPicker,selectedAttachments,prepareLocalAttachments,clearAttachments} from '../chats/chat-attachments.js';
export const providerLabel=id=>({codex:'Codex',copilot:'Copilot',claude:'Claude'}[id]||id);
export function internetProviders(data){return Object.keys(data.providerStatuses||{}).filter(id=>id!=='rehearsal'&&id!=='local-process'&&id!=='mtplx'&&id!=='llama-cpp'&&id!=='shared-llm');}
export function searchDefaultsFields(id,catalog,value={},escape=String){
  const models=catalog?.models||[],model=models.find(m=>m.id===value.model),controls=model?.controls||{};
  const select=(key,label,choices,current)=>`<label>${label}<select data-search-option="${key}" data-provider="${escape(id)}">${choices.map(([v,t])=>`<option value="${escape(v)}" ${v===(current||'')?'selected':''}>${escape(t)}</option>`).join('')}</select></label>`;
  return select('model','Model',[['','Choose a model'],...models.map(m=>[m.id,m.name||m.id])],value.model)+select('reasoningEffort','Thinking effort',[['','Provider default'],...(controls.reasoningEfforts||[]).map(v=>[v,v])],value.reasoningEffort)+select('serviceTier','Speed',[['','Provider default'],...(controls.serviceTiers||[]).map(v=>[v.id,v.label||v.id])],value.serviceTier);
}
export function mountInternetSearch(ui){
  const {state,escape:e,api,toast,surface}=ui,data=state.data,context=data.context;
  const providers=internetProviders(data),key=surface.attachmentKey;let busy=false;
  const root=surface.mount(`<h2>Internet Search</h2><label>Workspace<select id="chat-workspace" ${ui.lockWorkspace?'disabled aria-label="Workspace fixed to this workspace"':''}>${context.workspaces.map(w=>`<option value="${e(w.id)}" ${w.id===(ui.workspaceId||context.defaultWorkspaceId)?'selected':''}>${e(w.name)}</option>`).join('')}</select></label><section class="composer internet-search-composer"><textarea id="chat-prompt" rows="8" placeholder="What would you like to search for?" aria-label="Search"></textarea><div class="composer-footer"><div data-search-attachments></div><div class="composer-actions">${providers.map(id=>`<button class="primary" data-search-provider="${e(id)}">Search with ${e(providerLabel(id))}</button>`).join('')}</div></div><p data-search-status class="note" role="status"></p></section><div class="actions"><button id="close-dialog">Cancel</button><button id="dialog-submit" hidden disabled>Search</button></div>`,()=>{});
  const prompt=root.querySelector('textarea'),workspace=root.querySelector('select');
  prompt.value=surface.initial.prompt||'';surface.restore();surface.ready();
  mountAttachmentPicker({key,host:root.querySelector('[data-search-attachments]'),textarea:prompt,provider:()=> 'search',mediaTypes:{search:[...new Set(Object.values(data.attachmentMediaTypes||{}).flat())]},notify:toast});
  root.querySelectorAll('[data-search-provider]').forEach(button=>button.onclick=async()=>{
    if(busy)return;const selected=button.dataset.searchProvider;
    if(!prompt.value.trim()&&!selectedAttachments(key).length){prompt.focus();return;}
    if(!data.settings.internetSearches?.[selected]?.model){root.querySelector('[data-search-status]').textContent='Choose defaults for '+providerLabel(selected)+' in Engine Room → Internet Searches first.';return;}
    busy=true;root.querySelectorAll('[data-search-provider]').forEach(b=>b.disabled=true);
    try{
      await ui.beforeStart?.();
      const delivery=await prepareLocalAttachments({key,providerId:selected,destination:computerName(data.hostName)+' · Internet Search',draftId:crypto.randomUUID(),messageId:crypto.randomUUID(),mediaTypes:data.attachmentMediaTypes||{},post:api});
      await ui.beforeStart?.();
      const run=await api('/api/chat',{...(surface?.tab?ui.sharedSetupArgs?.(surface.tab):{}),chatType:'internet',provider:selected,workspaceId:workspace.value,...(ui.projectId?{projectId:ui.projectId}:{}),prompt:prompt.value,...(delivery||{})});
      clearAttachments(key);await ui.refresh();ui.open(run);
    }catch(error){toast(error.message);}finally{busy=false;root.querySelectorAll('[data-search-provider]').forEach(b=>b.disabled=false);}
  });if(surface.active())prompt.focus();
}
export async function renderInternetDefaults(ui,container,active=()=>true){
  const settings=ui.state.data.settings,values=structuredClone(settings.internetSearches||{}),providers=internetProviders(ui.state.data),catalogs={},edited=new Set();
  let expectedRevision=settings.revision;
  const draw=()=>{if(!active())return;container.innerHTML=`<section class="card"><h2>Internet Search defaults</h2><p>Each search starts with these provider settings and the selected workspace’s defaults. You can change models after starting a chat.</p>${providers.map(id=>`<fieldset data-search-provider="${ui.escape(id)}"><legend>${ui.escape(providerLabel(id))}</legend><div class="row">${searchDefaultsFields(id,catalogs[id],values[id],ui.escape)}</div>${catalogs[id]?.error?`<p class="note">${ui.escape(catalogs[id].error)}</p>`:''}</fieldset>`).join('')}<div class="actions"><button id="refresh-search-models">Refresh models</button><button id="save-search-defaults" class="primary">Save defaults</button></div><p id="search-default-status" role="status"></p></section>`;
    container.querySelectorAll('[data-search-option]').forEach(select=>select.onchange=()=>{const id=select.dataset.provider,key=select.dataset.searchOption;edited.add(id);values[id]??={};values[id][key]=select.value;if(key==='model'){values[id]={model:select.value};draw();}});
    container.querySelector('#refresh-search-models').onclick=()=>void load(true);
    container.querySelector('#save-search-defaults').onclick=async()=>{
      const status=container.querySelector('#search-default-status');
      const latest=ui.state.data.settings;
      const internetSearches={...latest.internetSearches};
      for(const id of edited){
        const options=values[id];
        if(!options?.model){
          status.textContent='Choose a model for '+providerLabel(id)+'.';
          container.querySelector('[data-provider="'+id+'"][data-search-option="model"]').focus();
          return;
        }
        internetSearches[id]=options;
      }
      if(!edited.size){status.textContent='No changes to save.';return;}
      try {
        const saved=await ui.api('/api/settings',{settings:{...latest,internetSearches},expectedRevision});
        ui.state.data.settings=saved;
        expectedRevision=saved.revision;
        for(const id of edited){
          if(JSON.stringify(values[id])===JSON.stringify(saved.internetSearches[id]))edited.delete(id);
        }
        status.textContent='Saved.';
      } catch(error){status.textContent=error.message;}
    };
  };
  let loading=false;
  const load=async(force=false)=>{if(loading)return;loading=true;try{await Promise.all(providers.map(async id=>{try{catalogs[id]=await ui.api('/api/provider',{provider:id,force});}catch(error){catalogs[id]={...catalogs[id],error:error.message};}if(active())draw();}));}finally{loading=false;}};
  draw();await load();
}
