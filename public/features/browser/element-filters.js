export function mountElementFilters(host,profileId,notify){
  const section=document.createElement('section');
  section.innerHTML='<h3>Blocked elements</h3><div data-element-rules></div><p role="status"></p>';
  const list=section.querySelector('[data-element-rules]'),status=section.querySelector('[role="status"]');
  host.append(section);
  async function refresh(input={action:'element-filters-list'}){
    try{
      const rules=await window.desktop.browser({...input,profileId});
      if(!section.isConnected)return;
      list.replaceChildren();status.textContent=rules.length?'':'No saved element rules on this device.';
      for(const rule of rules){
        const row=document.createElement('div');row.className='resource-row';
        const details=document.createElement('div'),site=document.createElement('strong'),selector=document.createElement('p');
        site.textContent=rule.site+(rule.frame!==rule.site?' · frame '+rule.frame:'');
        selector.textContent=rule.selector;details.append(site,selector);
        const actions=document.createElement('div');actions.className='actions';
        for(const [action,label] of [['enable',rule.enabled?'Disable':'Enable'],['remove','Remove']]){
          const button=document.createElement('button');button.type='button';button.textContent=label;
          button.onclick=()=>{button.disabled=true;void refresh({action:'element-filters-'+action,id:rule.id,enabled:!rule.enabled}).finally(()=>button.disabled=false);};
          actions.append(button);
        }
        row.append(details,actions);list.append(row);
      }
    }catch(error){if(section.isConnected)status.textContent=error.message;notify?.(error.message);}
  }
  void refresh();
}
