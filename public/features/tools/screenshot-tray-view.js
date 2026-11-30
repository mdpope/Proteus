import {markScreenshotDrag} from '../../shared/ui/screenshot-drop.js';
import {chatIconPaths} from '../../shared/navigation/add-tab-menu.js';
import {fileIcon} from '../workspaces/file-icons.js';

export function screenshotTrayView(onAction) {
  const root=document.createElement('div'), panel=document.createElement('section'), toggle=document.createElement('button');
  root.className='screenshot-tray'; root.hidden=true;
  panel.id='screenshot-tray-panel'; panel.className='screenshot-tray-panel'; panel.setAttribute('aria-label','Screenshots');
  panel.innerHTML='<header><strong>Screenshots</strong><button type="button" data-action="collapse" aria-label="Hide screenshot tray" title="Hide tray and keep screenshots">−</button></header><p>Attach here or drag to a chat, folder, or Markdown editor.</p><p role="status" class="screenshot-tray-status" hidden></p><div class="screenshot-tray-items"></div>';
  toggle.type='button'; toggle.className='screenshot-tray-toggle'; toggle.dataset.action='expand';
  toggle.setAttribute('aria-controls',panel.id);
  const feedback=panel.querySelector('[role="status"]'), cards=panel.querySelector('.screenshot-tray-items');
  root.append(panel,toggle);
  root.onclick=event=>{
    const button=event.target.closest('button[data-action]');
    if(button)onAction(button.dataset.action,button.closest('[data-screenshot-id]')?.dataset.screenshotId);
  };
  root.onkeydown=event=>{
    if(event.key==='Escape'&&!panel.hidden){event.stopPropagation();onAction('collapse');}
  };
  function actionButton(action,title,icon) {
    const button=document.createElement('button');
    button.type='button'; button.className='screenshot-tray-'+action; button.dataset.action=action;
    button.title=title; button.setAttribute('aria-label',title); button.innerHTML=icon;
    return button;
  }
  function setItems(items) {
    root.hidden=!items.length; toggle.textContent='Screenshots '+items.length;
    cards.replaceChildren(...items.map((item,index)=>{
      const card=document.createElement('div'),image=document.createElement('img'),actions=document.createElement('div');
      const label='screenshot '+(items.length-index);
      card.className='screenshot-tray-item'; card.draggable=true; card.dataset.screenshotId=item.id;
      card.ondragstart=event=>markScreenshotDrag(event,item.id);
      image.src=item.preview; image.alt='Screenshot '+(items.length-index); image.draggable=false;
      const preview=actionButton('preview','Preview '+label,''); preview.append(image);
      actions.append(actionButton('copy','Copy '+label+' to clipboard',fileIcon('copy')),
        actionButton('attach','Attach '+label+' to this chat','<svg viewBox="0 0 32 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">'+chatIconPaths+'<path d="M27 4h5m-2.5-2.5v5"/></svg>'),
        actionButton('remove','Remove '+label,'×'));
      card.append(preview,actions); return card;
    }));
  }
  function setState({expanded,status,busy=[]}) {
    panel.hidden=!expanded; toggle.hidden=expanded; toggle.setAttribute('aria-expanded',String(expanded));
    feedback.textContent=status; feedback.hidden=!status;
    for(const card of cards.children)for(const button of card.querySelectorAll('button'))button.disabled=busy.includes(card.dataset.screenshotId);
  }
  return {root,panel,toggle,setItems,setState};
}
