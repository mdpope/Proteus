import {mountLookup} from './lookup-popover.js';

const bridge=window.lookupPopup;
bridge?.init(({text,color})=>{
  const popup=document.querySelector('.proteus-lookup'), controller=new AbortController();
  for (const name of ['background','text','muted','accent','border','accentText']) popup.style.setProperty('--lookup-'+name,color[name]);
  document.documentElement.style.colorScheme=color.scheme;
  window.addEventListener('pagehide',()=>controller.abort(),{once:true});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();bridge.close();}});
  const measure=()=>bridge.measure(popup.scrollHeight+2);
  mountLookup(popup,text,{signal:controller.signal, search:bridge.search,changed:measure});
  measure();
});
