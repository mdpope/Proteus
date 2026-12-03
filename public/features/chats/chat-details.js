import {openRouterCostText} from './openrouter-models.js';
import {deepSeekCostText} from './deepseek-pricing.js';
import {renderCopilotFusion} from './copilot-fusion.js';
import {bindActiveTimePreference} from './allowance-controls.js';
import {activeTimeContinuationAvailable} from './chat-recovery-state.js';
import {sourceKindIcon} from '../../shared/ui/source-icons.js';
import {proteusOrientation} from '../../shared/ui/proteus-orientation.js';
import {previewApprovalDetails} from '../../shared/navigation/preview-permissions.js';
import {allowancePreference} from './allowance-controls.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const permissionNames={ask:'Ask each time',custom:'Saved rules only',trusted:'Trusted workspace',autopilot:'Auto-approve tools'};
export const explanation=html=>`<details class="explanation"><summary>Explanation</summary>${html}</details>`;
export function chatPath(file,label,{remote=false}={}){return `<div class="path-control"><label>${esc(label)}</label><div class="filepath">${esc(file||'Not available yet')}</div>${file?`<div class="actions"><button type="button" data-copy-path="${esc(file)}">Copy path</button><button type="button" data-open-path="${esc(file)}" ${remote?'disabled':''}>Open ↗</button></div>`:''}</div>`;}
export function approvalDetails(context,{remote=false,prefix='',desktopPreview=false,workspaceName}={}){
 if(desktopPreview)return previewApprovalDetails(context,{prefix,workspaceName});
 if(!context)return '';
 const mode=context.workspaceMode||context.mode,effective=context.mode||mode;
 const id=name=>prefix?`id="${prefix}-${name}"`:'';
 return `<div class="permission-control" data-context-id="${esc(context.id)}"><label>Workspace tool approvals</label><div class="actions"><select ${id('permission-mode')} data-permission-mode aria-label="Tool approval mode">${Object.entries(permissionNames).map(([value,label])=>`<option value="${value}" ${value===mode?'selected':''}>${label}</option>`).join('')}</select><button type="button" ${id('permission-save')} data-save-permissions>Apply permissions</button></div><p class="note">Effective: <strong>${esc(permissionNames[effective]||effective)}</strong> from ${context.source==='chat'?'this chat':'the workspace'}. Workspace setting: ${esc(permissionNames[mode]||mode)}.</p>${explanation(`<p class="note">Saved on the executing computer for this and future chats and scheduled runs with the same provider and workspace configuration, until changed or revoked. Workspace changes also affect other chats and schedules with this context.</p><p class="note">Trusted workspace allows file reads/writes in its folders, read-only MCP calls, and browser reading/navigation. Auto-approve tools also allows terminal commands and configured tools; commands can access beyond these folders. Questions and enterprise-required approvals still pause.</p>`)}<details><summary>Authorized folders and saved rules</summary><ul>${(context.folders||[]).map(folder=>`<li><code>${esc(folder.path)}</code> · ${esc(folder.access)}</li>`).join('')||'<li>No folders trusted yet.</li>'}</ul><pre>${esc(JSON.stringify(context.rules||[],null,2))}</pre></details><div class="chat-permission-scope"><h3>This chat only</h3>${context.scopedCommands?`<p class="note">This run uses the schedule’s scoped command approvals.</p>${context.chatMode&&context.chatMode!=='inherit'?`<button type="button" ${id('chat-inherit')} data-chat-inherit>Use schedule permissions</button>`:''}`:`<p class="note">${context.chatMode==='autopilot'?'Auto-approve this chat and future continuations is on.':'This chat inherits its workspace setting.'}</p><div class="actions"><button type="button" ${id('chat-autoapprove')} data-chat-autoapprove ${context.chatMode==='autopilot'?'disabled':''}>Auto-approve this chat and future continuations</button><button type="button" ${id('chat-inherit')} data-chat-inherit ${context.chatMode==='autopilot'?'':'disabled'}>Use workspace setting</button></div>`}<details class="chat-folder-trust"><summary>Trusted folders for this chat</summary><p class="note">Read or read/write access applies recursively to this chat and its future continuations on the executing computer.</p><ul>${(context.chatFolders||[]).map(folder=>`<li><span class="filepath">${esc(folder.path)}</span> ${esc(folder.access)} <button type="button" data-revoke-chat-folder="${esc(folder.path)}">Revoke</button></li>`).join('')||'<li>No chat-only folder grants.</li>'}</ul><label>Folder on the executing computer<input data-chat-folder-path placeholder="Absolute folder path" aria-label="Chat trusted folder path"></label><div class="actions"><select data-chat-folder-access aria-label="Folder access"><option value="read">Read only</option><option value="read-write">Read and write</option></select><button type="button" data-grant-chat-folder>Trust folder for this chat</button></div></details>${explanation('<p class="note">Chat-only approval survives restart and applies to this chat and its future continuations until revoked or its context changes. It stays within existing granted resources; it does not grant new filesystem access. Mandatory approvals and sandbox rules still apply.</p>')}</div></div>`;
}
function runContextStatus(usage){
 const limit=usage?.modelContextWindow, used=usage?.last?.totalTokens;
 if(!Number.isFinite(limit)||limit<=0)return {label:'',fill:null};
 return Number.isFinite(used)&&used>=0
  ? {label:`${used.toLocaleString()} / ${limit.toLocaleString()} tokens in the latest request`,fill:Math.min(1,used/limit)}
  : {label:`${limit.toLocaleString()} token window`,fill:null};
}
export function updateRunContext(root,usage){
 const card=root?.querySelector('[data-run-context-meter]');if(!card)return;
 const {label,fill}=runContextStatus(usage), text=card.querySelector('[data-context-tokens]'), meter=card.querySelector('meter');
 card.hidden=!label;
 if(text.textContent!==label)text.textContent=label;
 meter.hidden=fill===null;
 if(fill!==null&&meter.value!==fill)meter.value=fill;
}
function deepSeekTurnCostRows(turns = []) {
 return turns.map((turn,index) => turn.deepSeekCost?.requests
  ? `<li>Turn ${index+1} · ${esc(deepSeekCostText(turn.deepSeekCost,turn.activeSince?'running':turn.status))}</li>` : '').join('');
}
export function updateDeepSeekCosts(root,run) {
 const total=root?.querySelector('[data-deepseek-cost]');
 if(!total)return;
 const cost=deepSeekCostText(run.deepSeekCost,run.status);
 if(total.textContent!==cost)total.textContent=cost;
 const turns=root.querySelector('[data-deepseek-turn-costs]');
 const rows=deepSeekTurnCostRows(run.turns);
 if(turns.innerHTML!==rows)turns.innerHTML=rows;
 turns.parentElement.hidden=!rows;
}
export function renderRunDetails(run,{remote=false,desktopPreview=false,permissionHTML,mcp=false,mcpID='mcp-connections',contextID='refresh-run-context'}={}){
 const contextDisabled=remote||['queued','running','awaiting_input'].includes(run.status)?'disabled':'';
 const usage=run.usage||{},schedule=run.schedule||{},workspace=schedule.workspace||{},context=schedule.context||run.context||{};
 const count=value=>usage.observed&&Number.isFinite(value)?value.toLocaleString():'—';
 const opts={remote};
 const entries=context.entries||[];
 const groups=new Map();
 const sourceTypes={instruction:'Instructions',skill:'Skills',mcp:'Tool connections',agent:'Agents'};
 for(const entry of entries){
  const label=Object.hasOwn(sourceTypes,entry.kind)?sourceTypes[entry.kind]:'Other sources';
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(entry);
 }
 const inherited=context.sourceWorkspaces?.length?`<details class="chat-detail-list"><summary>Inherited workspace settings</summary><ul>${context.sourceWorkspaces.map(source=>`<li>${esc(source.workspaceName||source.workspaceId)} · ${esc(source.categories?.join(', '))}<small>Captured revision ${esc(source.configurationRevision)}</small></li>`).join('')}</ul></details>`:'';
 const sources=[...groups].map(([label,items])=>`<details class="chat-detail-list"><summary>${label} <small>${items.length}</small></summary><ul class="loaded-context">${items.map(entry=>`<li><details><summary>${esc(entry.name)}</summary>${chatPath(entry.path,'Source file',opts)}<small>Version ${esc(entry.hash?.slice(0,12)||'Not recorded')}</small></details></li>`).join('')}</ul></details>`).join('');
 const section=(id,title,html,summary='')=>`<details class="chat-detail-section" data-chat-detail="${id}"><summary><span>${title}</span>${summary?`<small>${esc(summary)}</small>`:''}</summary><div class="chat-detail-body">${html}</div></details>`;
 const permissionControls=permissionHTML??approvalDetails(run.permissionContext,{remote,desktopPreview,workspaceName:run.schedule?.context?.workspaceName});
 const permissions=`${desktopPreview&&permissionControls?'':'<h2>Permissions</h2>'}${permissionControls}<p class="note"><span data-auto-approvals>${esc(run.automaticApprovals||0)}</span> tool requests approved automatically.</p>`;
 const continuations=`${activeTimeContinuationAvailable(run)?`<label class="checkbox-row"><input type="checkbox" data-active-time-auto ${run.activeTimeContinuation?.enabled?'checked':''}>Continue automatically after the two-hour execution safeguard</label><p class="note">Uses the same provider session, up to three consecutive continuations. Human waiting does not count. Stop, pending questions and other errors stop automatic continuation.</p>`:''}${allowancePreference(run,{available:!remote||run.chatControls?.allowanceContinuation===true})}`;
 const files=`${chatPath(run.storage?.run||run.runPath,'Proteus run record',opts)}${chatPath(run.storage?.nativeSession||run.nativeSessionPath,'Provider session folder',opts)}${[workspace.cwd,...(workspace.additionalDirectories||[])].filter(Boolean).map((file,i)=>chatPath(file,i?'Additional folder':'Starting folder',opts)).join('')}<div class="actions"><button type="button" data-export="markdown" ${remote?'disabled':''}>Export Markdown</button><button type="button" data-export="json" ${remote?'disabled':''}>Export JSON</button></div>`;
 const model=`<p class="note">Reasoning: ${esc(schedule.reasoningMode||'Provider default')}<br>Thinking effort: ${esc(schedule.reasoningEffort||'Provider default')}<br>Speed: ${esc(schedule.serviceTier||'Provider default')}<br>Context tier: ${esc(schedule.contextTier||'default')}</p><p class="note">Run ID: ${esc(run.id)}<br>Provider session: ${esc(run.providerSessionId||'Not created yet')}</p>${run.modelHistory?.length?`<details><summary>Model history</summary><pre>${esc(JSON.stringify(run.modelHistory,null,2))}</pre></details>`:''}${run.explicitProviderContext?`<details><summary>Explicit provider configuration</summary><pre>${esc(JSON.stringify(run.explicitProviderContext,null,2))}</pre></details>`:''}`;
 const contextControls=`<button type="button" data-refresh-current-sources ${contextDisabled}>Refresh current sources</button>${context.entries&&!schedule.integration?`<label ${remote?'hidden':''} data-auto-source-refresh-control><input type="checkbox" data-auto-source-refresh ${schedule.autoRefreshSources?'checked':''} ${contextDisabled}> Refresh instruction and skill edits automatically</label>`:''}${explanation(`<p class="note">${context.suppliedAt?'Supplied to provider '+esc(context.suppliedAt):context.entries?'Selected context captured; provider delivery not yet confirmed.':'This older session did not record individual context sources.'}</p><p class="note">Updates apply to the next turn. They do not erase earlier conversation context.</p>`)}`;
 const {label:contextLabel,fill}=runContextStatus(run.contextUsage);
 const fusion=renderCopilotFusion(run,esc);
 const fusionUsed=schedule.model==='copilot-fusion'||run.fusionTurns?.length||run.fusion;
 const turnCosts=schedule.provider==='deepseek'?deepSeekTurnCostRows(run.turns):'';
 const inferenceCost=schedule.provider==='openrouter'? `<div class="runtime-stat"><span>OpenRouter cost · this run</span><strong data-openrouter-cost>${esc(openRouterCostText(run.openRouterCost,run.status))}</strong></div>` :
  schedule.provider==='deepseek'? `<div class="runtime-stat"><span>DeepSeek cost · this run</span><strong data-deepseek-cost>${esc(deepSeekCostText(run.deepSeekCost,run.status))}</strong><details data-chat-detail="deepseek-turn-costs" ${turnCosts?'':'hidden'}><summary>Costs by turn</summary><ul data-deepseek-turn-costs>${turnCosts}</ul></details></div>` : '';
 const diagnostics=`<details data-proteus-core><summary>Proteus core guidance · Required · v${run.appCapabilities?.core?.version||proteusOrientation.version}</summary><p class="note">${run.appCapabilities?'Loaded independently of workspace instructions.':'Applies on the next model turn, independently of workspace source selections.'}</p><pre>${esc(run.appCapabilities?.core?.text||proteusOrientation.text)}</pre></details>${run.appCapabilities?`<details><summary>App tools · ${run.appCapabilities.tools.length} registered</summary><p class="note">${esc(run.appCapabilities.permissionNote)}</p><ul>${run.appCapabilities.tools.map(tool=>`<li><strong>${esc(tool.name)}</strong> · ${tool.enabledBySelection?tool.loading:'Excluded by selected agent scope'}<p class="note">${esc(tool.description)}</p></li>`).join('')}</ul><p class="note">Captured ${esc(run.appCapabilities.capturedAt)}</p></details>`:''}<details><summary>Schedule snapshot</summary><pre>${esc(JSON.stringify(schedule,null,2))}</pre></details><p class="note">A finished turn records the end of the model response. Check the workflow result for completion.</p>`;
 return `<section class="card chat-detail-summary"><h2>Run details</h2><div class="chat-detail-metrics">${inferenceCost}<div class="runtime-stat"><span>Total AI runtime</span><strong data-runtime-total>Unavailable</strong></div><div class="token-stats"><div><span>Input tokens${schedule.provider==='claude'&&usage.observed&&usage.inputComplete!==true?' (partial)':''}</span><strong data-usage-input>${count(usage.inputTokens)}</strong></div><div><span>Output tokens</span><strong data-usage-output>${count(usage.outputTokens)}</strong></div><small><span data-usage-note>${usage.observed?(schedule.provider==='claude'&&usage.inputComplete!==true?'Observed usage; historical input may exclude cached tokens.':'Observed provider usage.'):'Provider usage unavailable.'}</span>${usage.inputAccounting==='claude-total-v1'?`<details data-chat-detail="input-breakdown"><summary>Input breakdown</summary><span>Uncached: ${count(usage.uncachedInputTokens)} · Cache read: ${count(usage.cacheReadInputTokens)} · Cache creation: ${count(usage.cacheCreationInputTokens)}</span></details>`:''}</small></div></div></section><section class="card chat-detail-sections" data-chat-detail="permissions">
  ${permissions}</section><section class="card chat-detail-sections">
  <h2>Context &amp; tools</h2>
  <div class="chat-context-meter" data-run-context-meter ${contextLabel?'':'hidden'}><span>Context window</span><meter aria-label="Latest request as a share of the context window" min="0" max="1" value="${fill??0}" ${fill===null?'hidden':''}></meter><small data-context-tokens>${esc(contextLabel)}</small></div>
  <div class="actions chat-detail-quick-actions"><button type="button" id="${contextID}" ${contextDisabled}>Choose context</button>${mcp?`<button type="button" id="${mcpID}">Manage connections</button>`:''}</div>
  ${section('context','Loaded sources',`<p class="note">${esc(context.workspaceName||'Saved workspace')}</p>${contextControls}${inherited}${sources}`,entries.length?String(entries.length):'')}
  ${section('model','Model &amp; session',model+(fusionUsed?'':fusion),schedule.model)}
 </section>${fusionUsed?fusion:''}<section class="card chat-detail-sections"><h2>Run tools</h2>
  ${continuations?section('continuation','Automatic continuation',continuations,run.activeTimeContinuation?.enabled||run.allowanceContinuation?.enabled?'On':'Off'):''}
  ${section('files','Files &amp; exports',files)}
  ${section('diagnostics','Diagnostics',diagnostics)}
 </section>`;
}
export function mcpConnectionRows(servers,{canLogin=true,waiting,formatTime=value=>new Date(value).toLocaleString()}={}){
 const statusLabels={connected:'Connected',pending:'Connecting','needs-auth':'Needs sign-in',failed:'Connection failed','not-connected':'Disconnected',disabled:'Disabled'};
 return (servers||[]).map(server=>{
  const historical=server.selected===false;
  const canSignIn=canLogin&&(server.canLogin??server.remote)&&server.status!=='connected'&&!historical;
  const status=statusLabels[server.status]||'Status unavailable';
  return `<section class="tool-connection-row"><div><strong>${esc(server.name)}</strong> <small>${esc(historical?'Previously reported: '+status:status)}</small></div>
   ${historical?`<p class="note">This tool is missing from the current selection. Check ${server.scope==='previous-turn'?'the chat or schedule’s selected tools and sources':'its source configuration'} before trying to sign in.</p>`:''}
   ${!historical&&server.error?`<p class="note">${esc(server.error)}</p>`:''}
   ${canSignIn?`<button type="button" data-connect-mcp="${esc(server.name)}">${waiting===server.name?'Restart sign-in':'Sign in'}</button>`:''}
   <details><summary>Connection details</summary><p class="note">${esc(historical?'Earlier provider observation':server.scope||'Provider runtime')} · <span data-mcp-observed="${esc(server.name)}">${esc(server.observedAt?formatTime(server.observedAt):'Check time unavailable')}</span>. Account and resource access are unverified.</p></details>
  </section>`;
 }).join('')||'<p>No tool connections are selected for this chat.</p>';
}
export function bindRemotePaths(root,{copy,notify=()=>{}}={}){root.querySelectorAll('[data-copy-path]').forEach(button=>button.onclick=async()=>{try{await(copy?copy(button.dataset.copyPath):navigator.clipboard.writeText(button.dataset.copyPath));notify('Path copied.');}catch(error){notify(error.message);}});}
export function bindAutoSourceRefresh(root,run,save,reload,notify){
 const input=root.querySelector('[data-auto-source-refresh]');
 if(!input)return;
 input.disabled=['queued','running','awaiting_input'].includes(run.status);
 input.onchange=async()=>{
  const enabled=input.checked;
  input.disabled=true;
  try{await save({action:'set-auto-refresh',enabled,expectedUpdatedAt:run.updatedAt});await reload();}
  catch(error){input.checked=run.schedule?.autoRefreshSources===true;notify(error.message);}
  finally{if(input.isConnected)input.disabled=false;}
 };
}
export function bindRemoteDetails(root,{run,request,mutate=request,refresh,notify=()=>{},context={},autoRefreshSupported=false}){
 if(!root)return;
 bindActiveTimePreference(root,{run,command:values=>mutate('chat.recover',{id:run.id,...values}),reload:refresh,notify});
 const act=async work=>{try{await work();}catch(error){notify(error.message);}};
 const dialog=html=>{const view=document.createElement('dialog');view.innerHTML=html+'<div class="actions"><button type="button" data-close>Done</button></div>';view.querySelector('[data-close]').onclick=()=>view.close();view.onclose=()=>view.remove();document.body.append(view);view.showModal();return view;};
 const permission=run.permissionContext;
 bindChatFolderTrust(root,{run,request:payload=>mutate('chat.permissions',{...payload,id:run.id}),refresh,notify});
 root.querySelector('[data-save-permissions]')?.addEventListener('click',()=>act(async()=>{await mutate('chat.permissions',{id:run.id,scope:'workspace',mode:root.querySelector('[data-permission-mode]').value,expectedContextId:permission.id,expectedRevision:run.permissionRevision});await refresh();}));
 root.querySelectorAll('[data-export]').forEach(button=>{button.disabled=false;button.onclick=()=>act(async()=>{const file=await request('chat.export',{id:run.id,format:button.dataset.export});const url=URL.createObjectURL(new Blob([file.content],{type:file.mediaType})),link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});});
 const contextBusy=['queued','running','awaiting_input'].includes(run.status);
 const autoRefresh=root.querySelector('[data-auto-source-refresh]');
 if(autoRefresh&&autoRefreshSupported){
  autoRefresh.closest('label').hidden=false;
  bindAutoSourceRefresh(root,run,values=>mutate('chat.context',{id:run.id,...values}),refresh,notify);
 }
 const refreshSources=root.querySelector('[data-refresh-current-sources]');
 if(refreshSources){
  refreshSources.disabled=contextBusy;
  refreshSources.onclick=()=>act(async()=>{
   refreshSources.disabled=true;
   try {
    await mutate('chat.context',{id:run.id});
    notify('Sources refreshed for the next turn.');
    await refresh();
   } finally { refreshSources.disabled=false; }
  });
 }
 const contextButton=root.querySelector('[id$="refresh-context"]');
 if(contextButton){contextButton.disabled=contextBusy;contextButton.onclick=()=>{
  const selected=new Set(run.context?.selectedIds||run.schedule?.context?.selectedIds||[]);
  const view=dialog(`<h2>Refresh chat context</h2><label><input type="checkbox" data-defaults ${run.context?.includeDefaults!==false?'checked':''}> Include workspace defaults</label>${(context.entries||[]).filter(entry=>!entry.missing&&entry.mode!=='disabled').map(entry=>`<label class="source-refresh-option"><input type="checkbox" data-source="${esc(entry.id)}" ${selected.has(entry.id)?'checked':''}>${sourceKindIcon(entry.kind)}<span>${esc(entry.name)}<span class="filepath">${esc(entry.path)}</span></span></label>`).join('')}<button type="button" data-apply>Apply context</button>`);
  view.querySelector('[data-apply]').onclick=()=>act(async()=>{await mutate('chat.context',{id:run.id,selectedIds:[...view.querySelectorAll('[data-source]:checked')].map(input=>input.dataset.source),agentId:run.context?.agentId||run.schedule?.context?.agentId||'',includeDefaults:view.querySelector('[data-defaults]').checked});view.close();await refresh();});
 };}
 const mcpButton=root.querySelector('[id$="mcp-connections"]');
 if(mcpButton)mcpButton.onclick=()=>{
  const view=dialog('<h2>Tool connections</h2><p data-connections-status role="status"></p><div data-connection-list></div><button type="button" data-refresh-connections>Refresh connections</button>');
  const status=view.querySelector('[data-connections-status]'),list=view.querySelector('[data-connection-list]'),reload=view.querySelector('[data-refresh-connections]');
  const load=async()=>{
   reload.disabled=true;status.textContent='Checking connections…';
   try{const result=await request('mcp.status',{id:run.id});if(!view.open)return;list.innerHTML=mcpConnectionRows(result.servers);status.textContent='';}
   catch(error){status.textContent=error.message;}
   finally{reload.disabled=false;}
  };
  const login=async button=>{
   button.disabled=true;reload.disabled=true;status.textContent='Opening sign-in on the owning computer…';
   try{const result=await mutate('mcp.login',{id:run.id,server:button.dataset.connectMcp});
    if(result.status==='connected')await load();
    else status.textContent='Finish sign-in on the owning computer, then refresh connections.';
   }catch(error){status.textContent=error.message;}
   finally{button.disabled=false;reload.disabled=false;}
  };
  list.onclick=event=>{const button=event.target.closest('[data-connect-mcp]');if(button&&!reload.disabled)void login(button);};
  reload.onclick=load;void load();
 };
}

export function bindChatFolderTrust(root,{run,request,pick,refresh,notify=()=>{}}={}) {
 if(!root||!run?.permissionContext)return;
 const permission=run.permissionContext;
 const change=async(action,folder,access)=>{try{await request({action,runId:run.id,folder,access,expectedContextId:permission.id,expectedChatRevision:permission.chatRevision||null});await refresh?.();}catch(error){notify(error.message);}};
 root.querySelectorAll('[data-revoke-chat-folder]').forEach(button=>button.onclick=()=>change('revoke-chat-folder',button.dataset.revokeChatFolder));
 const input=root.querySelector('[data-chat-folder-path]');
 root.querySelector('[data-grant-chat-folder]')?.addEventListener('click',async()=>{let folder=input?.value.trim();if(!folder&&pick){try{const chosen=await pick();folder=typeof chosen==='string'?chosen:chosen?.[0];}catch(error){notify(error.message);return;}}if(!folder){input?.focus();notify('Enter a folder path on the executing computer.');return;}await change('grant-chat-folder',folder,root.querySelector('[data-chat-folder-access]').value);});
}
