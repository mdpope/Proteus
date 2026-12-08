export function mountScheduleAccessReview(container,{schedule,api,escape,time,onSaved,onError}){
 const openReview=async(action,button)=>{
  button.disabled=true;
  const binding={scheduleId:schedule.id,expectedRevision:schedule.revision};
  try{
   const review=await api('/api/schedule-access/future',{...binding,action:'view'});
   if(!container.isConnected)return;
   const dialog=document.createElement('dialog');dialog.className='schedule-access-dialog';
   const reset=action==='reset',labels={eligible:'Eligible to keep','awaiting-comparison':'Awaiting comparison with a command','fresh-consent':'Requires fresh consent',unavailable:'Unavailable'};
   dialog.innerHTML=`<h2>${reset?'Reset saved permissions':'Review schedule permissions'}</h2><p class="note">Future runs use ${escape(review.configured.mode)} with ${review.configured.folders} configured folder grants and ${review.configured.rules} configured rules, together with any saved access you keep.</p>${review.resourceChanged?'<p class="banner">The schedule’s resources have changed since approval.</p>':''}<div class="schedule-access-rows">${review.rows.map(row=>`<label>${!reset&&['eligible','awaiting-comparison'].includes(row.state)?`<input type="checkbox" value="${escape(row.id)}">`:''}<span>${escape(row.label)}<small>${escape(labels[row.state])}</small>${(row.changedSources||[]).map(source=>`<small>${escape(source)} · changed</small>`).join("")}</span></label>`).join('')}${review.connections.map(row=>`<p>${escape(row.name)} · ${escape(labels[row.state])}</p>`).join('')}</div><p>${reset?'This clears every saved permission for this schedule.':'Choose the saved permissions to keep. Unselected permissions clear. Changed operations can request fresh approval during a future run.'}</p><p role="alert"></p><div class="actions"><button data-close>Cancel</button><button class="primary" data-confirm>${reset?'Reset saved permissions':'Apply choices'}</button></div>`;
   const confirm=dialog.querySelector('[data-confirm]'),close=dialog.querySelector('[data-close]');
   close.onclick=()=>dialog.close();
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   dialog.addEventListener('cancel',event=>{if(confirm.disabled)event.preventDefault();});
   confirm.onclick=async()=>{
    confirm.disabled=true;close.disabled=true;
    try{
     const keep=[...dialog.querySelectorAll('input:checked')].map(input=>input.value);
     const saved=await api('/api/schedule-access/future',{...binding,action,reviewDigest:review.digest,keep});
     dialog.close();schedule=saved;onSaved(saved);render();
    }catch(error){dialog.querySelector('[role=alert]').textContent=error.message;confirm.disabled=false;close.disabled=false;}
   };
   container.append(dialog);dialog.showModal();
  }catch(error){onError(error);}
  finally{button.disabled=false;}
 };
 const render=()=>{
  const grants=schedule.accessOverlay?.grants||[],active=grants.filter(grant=>!grant.revokedAt),describe=grant=>grant.folder?`${grant.folder.access} · ${grant.folder.path}`:grant.command?`Exact command · ${(grant.command.executable+(grant.command.input==='json-stdin'?' · JSON input':''))} · ${grant.command.cwd}`:grant.commandScope?'Command variations inside the approved sandbox folders':grant.commandEntrypoint?(grant.commandEntrypoint.contract==='fixed-argv-data-v1'?'Reviewed data arguments · '+grant.commandEntrypoint.executable:'Read approved data files with cat'):`${grant.rule?.server?grant.rule.server+' / ':''}${grant.rule?.tool||grant.rule?.origin||'Operation'}${grant.rule?.action?' / '+grant.rule.action:''}`;
  const reviewedArguments=grant=>{
   const entry=grant.commandEntrypoint;
   if(entry?.contract!=='fixed-argv-data-v1')return '';
   return `<details><summary>Reviewed arguments and sources</summary><p class="filepath">${escape(entry.cwd)}</p><ul>${entry.variableArgs.map(argument=>`<li>Argument ${escape(argument.index)} · ${escape(argument.type)}</li>`).join('')}</ul><p>${entry.inputs.length} pinned source files</p></details>`;
  };
  container.innerHTML=`<h2>Saved workflow access</h2><p class="note">Explicit schedule approvals are saved here. Revoking a grant stops active commands that depend on it and applies to subsequent operations.</p>${active.map(grant=>`<article class="resource-row" data-schedule-grant="${escape(grant.id)}"><div><strong>${escape(describe(grant))}</strong><small>Approved ${escape(time(grant.approvedAt))}</small>${grant.command?`<details><summary>Source identity · ${grant.command.inputs.length} files</summary><p class="filepath">${escape(grant.command.digest)}</p></details>`:reviewedArguments(grant)}</div><button data-revoke-schedule-grant="${escape(grant.id)}">Revoke</button></article>`).join('')||'<p>No additional workflow grants have been saved.</p>'}${grants.some(grant=>grant.revokedAt)?`<details><summary>Revoked access</summary>${grants.filter(grant=>grant.revokedAt).map(grant=>`<p>${escape(describe(grant))} · revoked ${escape(time(grant.revokedAt))}</p>`).join('')}</details>`:''}${schedule.ownerSelectionOverride?'<p class="note">The owner provider/model selection overrides the canonical source selection during reconciliation.</p><button data-clear-provider-override>Use canonical provider/model</button>':''}`;
  const clear=container.querySelector('[data-clear-provider-override]');if(clear)clear.onclick=async()=>{clear.disabled=true;try{const saved=await api('/api/schedule-selection',{scheduleId:schedule.id,action:'clear-owner-override',expectedRevision:schedule.revision});schedule=saved;onSaved(saved);render();}catch(error){onError(error);clear.disabled=false;}};
  if(active.length||schedule.accessOverlay?.managedBindings?.length){
   const actions=document.createElement('div');actions.className='actions';
   for(const [action,label] of [['keep','Review schedule permissions'],['reset','Reset saved permissions']]){
    const button=document.createElement('button');button.type='button';button.textContent=label;
    button.onclick=()=>void openReview(action,button);actions.append(button);
   }
   container.querySelector('h2').after(actions);
  }
  for(const button of container.querySelectorAll('[data-revoke-schedule-grant]'))button.onclick=async()=>{button.disabled=true;try{const saved=await api('/api/schedule-access/revoke',{scheduleId:schedule.id,grantId:button.dataset.revokeScheduleGrant,expectedRevision:schedule.revision});schedule=saved;onSaved(saved);render();}catch(error){onError(error);button.disabled=false;}};
 };
 render();
}
