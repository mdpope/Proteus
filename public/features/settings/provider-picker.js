import {pickerProviderName, providerPickerIDs, providerPickerShows} from '../chats/provider-choices.js';

const copyList = value => Array.isArray(value) ? [...value] : [];
const normalized = value => ({order:copyList(value?.order),hidden:copyList(value?.hidden),hideUnconfigured:value?.hideUnconfigured===true});
const same = (left,right) => JSON.stringify(left)===JSON.stringify(right);
const setupState = statuses => Object.entries(statuses).map(([id,catalog])=>[id,providerPickerShows(id,catalog,{hideUnconfigured:true})]);

export function mountProviderPicker(root,{api,escape,onSaved}) {
  let catalog={}, saved=normalized(), draft=normalized(), revision, waiting=false;
  let message='', reloadNeeded=false;
  function providerIds(){
    const direct=Object.keys(catalog).filter(id=>id!=='local-process'&&id!=='shared-llm');
    const ids=[...new Set([...direct,...(Object.hasOwn(catalog,'shared-llm')?['shared-llm']:[]),'rehearsal',...draft.order,...draft.hidden])];
    return providerPickerIDs(ids,catalog,{order:draft.order});
  }
  function draw(focus, fallback){
    const ids=providerIds();
    root.innerHTML=`<h2>Chat provider picker</h2><p class="note">Choose which providers appear in new chats on this computer, and in what order.</p>
      <label class="checkbox-row"><input type="checkbox" data-picker-unconfigured ${draft.hideUnconfigured?'checked':''} ${waiting?'disabled':''}> Hide providers that are not set up</label>
      <ul class="provider-picker-list">${ids.map((id,index)=>{
        const name=escape(pickerProviderName(id)), key=escape(id);
        const hiddenBySetup=!draft.hidden.includes(id)&&!providerPickerShows(id,catalog[id],draft);
        return `<li><label><input type="checkbox" data-picker-provider="${key}" ${draft.hidden.includes(id)?'':'checked'} ${waiting?'disabled':''}> ${name}</label>${hiddenBySetup?'<span class="note">Setup needed</span>':''}<div class="actions"><button type="button" data-picker-up="${key}" aria-label="Move ${name} up" ${waiting||index===0?'disabled':''}>↑</button><button type="button" data-picker-down="${key}" aria-label="Move ${name} down" ${waiting||index===ids.length-1?'disabled':''}>↓</button></div></li>`;
      }).join('')}</ul>
      <div class="actions"><button type="button" data-picker-reset ${waiting?'disabled':''}>Reset to defaults</button><button type="button" class="primary" data-picker-save ${waiting||reloadNeeded||same(draft,saved)?'disabled':''}>Save picker preferences</button>${reloadNeeded?'<button type="button" data-picker-reload>Reload saved preferences</button>':''}</div><p class="note" role="status">${escape(message)}</p>`;
    root.querySelector('[data-picker-unconfigured]').onchange=event=>{draft.hideUnconfigured=event.target.checked;message='';draw('[data-picker-unconfigured]');};
    for(const field of root.querySelectorAll('[data-picker-provider]'))field.onchange=()=>{
      const id=field.dataset.pickerProvider;
      draft.hidden=field.checked?draft.hidden.filter(item=>item!==id):[...draft.hidden,id];
      message='';draw(`[data-picker-provider="${id}"]`);
    };
    for(const button of root.querySelectorAll('[data-picker-up],[data-picker-down]'))button.onclick=()=>{
      const id=button.dataset.pickerUp||button.dataset.pickerDown;
      const index=ids.indexOf(id), next=index+(button.dataset.pickerUp?-1:1);
      if(next<0||next>=ids.length)return;
      [ids[index],ids[next]]=[ids[next],ids[index]];
      const direction=button.dataset.pickerUp?'up':'down';
      draft.order=ids;message='';draw(`[data-picker-${direction}="${id}"]:enabled`,`[data-picker-provider="${id}"]`);
    };
    root.querySelector('[data-picker-reset]').onclick=()=>{draft=normalized();message='';draw('[data-picker-reset]');};
    root.querySelector('[data-picker-reload]')?.addEventListener('click',async()=>{
      try{
        const next=await api('/api/provider-picker',{action:'get'});
        saved=normalized(next.preferences);draft=normalized(saved);revision=next.revision;
        reloadNeeded=false;message='Saved preferences reloaded.';onSaved(next);
      }catch(error){message=error.message;}
      draw('[data-picker-reset]');
    });
    root.querySelector('[data-picker-save]').onclick=async()=>{
      waiting=true;message='';draw();
      try{
        const next=await api('/api/provider-picker',{action:'set',preferences:draft,expectedRevision:revision});
        saved=normalized(next.preferences);draft=normalized(saved);revision=next.revision;
        message='Picker preferences saved.';
        onSaved(next);
      }catch(error){message=error.message;reloadNeeded=/changed outside/.test(message);}
      finally{waiting=false;draw();}
    };
    const control=(focus&&root.querySelector(focus))||(fallback&&root.querySelector(fallback));
    if(control)control.focus({preventScroll:true});
  }
  return (statuses, ownerSettings, focusedControl) => {
    const next=normalized(ownerSettings.preferences?.providerPicker);
    // Refresh unrelated revisions without replacing a picker draft in progress.
    const dirty=!same(draft,saved);
    if(!dirty||same(next,saved))revision=ownerSettings.revision;
    const update=!revision||!root.firstChild||!same(setupState(statuses),setupState(catalog))||!dirty&&!same(next,saved);
    catalog=statuses;
    if(!dirty){saved=next;draft=normalized(saved);}
    if(update&&!waiting){
      const key=focusedControl?.getAttributeNames().find(name=>name.startsWith('data-picker-'));
      draw(key?`[${key}="${CSS.escape(focusedControl.getAttribute(key))}"]`:undefined);
    }else if(focusedControl?.isConnected){
      focusedControl.focus({preventScroll:true});
    }
  };
}
