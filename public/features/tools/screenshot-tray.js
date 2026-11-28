import {markScreenshotDrag} from '../../shared/ui/screenshot-drop.js';
import {attachScreenshotToVisibleChat,openStoredAttachments} from '../chats/chat-attachments.js';
import {chatIconPaths} from '../../shared/navigation/add-tab-menu.js';
import {fileIcon} from '../workspaces/file-icons.js';

export function mountScreenshotTray({desktop=window.desktop}={}) {
  if(desktop?.platform!=='darwin'||!desktop.onScreenshotShare)return;
  const root=document.createElement('div'),toggle=document.createElement('button'),panel=document.createElement('section');
  root.className='screenshot-tray';
  toggle.type='button';
  toggle.className='screenshot-tray-toggle';
  toggle.setAttribute('aria-controls','screenshot-tray-panel');
  panel.id='screenshot-tray-panel';
  panel.className='screenshot-tray-panel';
  panel.setAttribute('aria-label','Screenshots');
  panel.innerHTML='<header><strong>Screenshots</strong><button type="button" aria-label="Hide screenshot tray" title="Hide tray and keep screenshots">−</button></header><p>Attach here or drag to a chat, folder, or Markdown editor.</p><p role="status" class="screenshot-tray-status" hidden></p><div class="screenshot-tray-items"></div>';
  const items=panel.querySelector('.screenshot-tray-items');
  const feedback=panel.querySelector('[role="status"]'),processing=new Set();
  const report=message=>{feedback.textContent=message;feedback.hidden=!message;};
  let expanded=false, latest=[];
  const setExpanded=value=>{
    expanded=value;
    panel.hidden=!expanded;
    toggle.setAttribute('aria-expanded',String(expanded));
    document.body.toggleAttribute('data-screenshot-tray-open',expanded);
  };
  const button=(label,title,action,id)=>{
    const item=document.createElement('button');
    item.type='button';item.textContent=label;item.title=title;item.setAttribute('aria-label',title);
    if(action==='copy'){
      item.className='screenshot-tray-copy';
      item.innerHTML=fileIcon('copy');
    }
    if(action==='attach'){
      item.className='screenshot-tray-attach';
      item.innerHTML=`<svg viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${chatIconPaths}<path d="M27 4h5m-2.5-2.5v5"/></svg>`;
    }
    item.onclick=async()=>{
      if(processing.has(id))return;
      processing.add(id);item.disabled=true;report('');
      try{
        if(action==='attach'){
          await attachScreenshotToVisibleChat(document.querySelector('#main')||document.body,()=>desktop.screenshotShare({action:'read',id}));
          await desktop.screenshotShare({action:'remove',id});
        }else await desktop.screenshotShare({action,id});
        if(action==='copy')report('Screenshot copied.');
      }catch(error){report(error.message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/,''));}
      finally{processing.delete(id);item.disabled=false;}
    };
    return item;
  };
  const render=(next,received=false)=>{
    latest=next;
    root.hidden=!next.length;
    document.body.toggleAttribute('data-screenshot-tray-items',next.length>0);
    toggle.textContent='Screenshots '+next.length;
    const cards=next.map((item,index)=>{
      const card=document.createElement('div'),image=document.createElement('img'),actions=document.createElement('div'),preview=document.createElement('button');
      card.className='screenshot-tray-item';card.draggable=true;card.dataset.screenshotId=item.id;
      card.ondragstart=event=>markScreenshotDrag(event,item.id);
      image.src=item.preview;image.alt='Screenshot '+(next.length-index);image.draggable=false;
      preview.type='button';preview.className='screenshot-tray-preview';preview.title='Preview '+image.alt.toLowerCase();preview.setAttribute('aria-label',preview.title);preview.append(image);
      preview.onclick=()=>void openStoredAttachments(next.map((entry,offset)=>({id:entry.id,name:entry.name||'Screenshot '+(next.length-offset)})),index,async entry=>{
        const file=await desktop.screenshotShare({action:'read',id:entry.id});
        return {name:file.name,mediaType:file.type,bytes:file.bytes,size:file.bytes.byteLength};
      });
      actions.append(button('','Copy '+image.alt.toLowerCase()+' to clipboard','copy',item.id),button('+','Attach '+image.alt.toLowerCase()+' to this chat','attach',item.id),button('×','Remove '+image.alt.toLowerCase(),'remove',item.id));
      card.append(preview,actions);
      return card;
    });
    items.replaceChildren(...cards);
    if(!next.length)setExpanded(false);
    else if(received)setExpanded(true);
  };
  panel.querySelector('header button').onclick=()=>{setExpanded(false);toggle.focus();};
  toggle.onclick=()=>setExpanded(!expanded);
  root.append(panel,toggle);
  root.hidden=true;
  setExpanded(false);
  document.body.append(root);
  let updated=false;
  desktop.onScreenshotShare(({items,received})=>{updated=true;render(items,received);});
  void desktop.screenshotShare({action:'list'}).then(items=>{if(!updated)render(items,items.length>0);}).catch(()=>{});
  root.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&expanded){event.stopPropagation();setExpanded(false);if(latest.length)toggle.focus();}
  });
}
