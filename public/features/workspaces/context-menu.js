import {appendMenuLabel} from '../../shared/ui/menu-icons.js';
import {capturedLookup,lookupItems,showLookup} from '../../shared/ui/lookup-popover.js';
let openMenu;
export function dismissContextMenu(){openMenu?.();}
export function positionContextMenu(menu,event,anchor,margin=4){
  const keyboard=event.type==='keydown'||(event.type==='click'&&event.detail===0);
  const bounds=keyboard&&anchor?anchor.getBoundingClientRect():null;
  const x=bounds?bounds.left:event.clientX;
  const y=bounds?bounds.bottom:event.clientY;
  menu.style.left=Math.max(margin,Math.min(innerWidth-menu.offsetWidth-margin,x))+'px';
  menu.style.top=Math.max(margin,Math.min(innerHeight-menu.offsetHeight-margin,y))+'px';
}
export async function showContextMenu(event,items,toast,{renderer=false,anchor}={}){
  const capture=capturedLookup(event);
  items=lookupItems(event,items);
  if(!items.length)return null;
  const priorFocus=document.activeElement,priorStart=priorFocus?.selectionStart,priorEnd=priorFocus?.selectionEnd,priorRange=window.getSelection()?.rangeCount?window.getSelection().getRangeAt(0).cloneRange():null;
  event.preventDefault();event.stopPropagation();openMenu?.();openMenu=null;
  const choice=!renderer&&window.desktop?.browser ? await window.desktop.browser({action:'popup-menu',items:items.map(item=>({id:item.id,label:item.label,enabled:item.enabled!==false,icon:item.icon})),x:event.clientX,y:event.clientY}) : await new Promise(resolve=>{
    const menu=document.createElement('div');menu.className='proteus-context-menu';menu.setAttribute('role','menu');
    menu.innerHTML=items.map(item=>item.separator?'<div role="separator" class="menu-separator"></div>':`<button role="menuitem" data-menu-choice="${item.id}" ${item.enabled===false?'disabled':''}></button>`).join('');
    [...menu.children].forEach((button,index)=>{
      if(items[index].separator)return;
      if(items[index].danger)button.classList.add('danger');
      appendMenuLabel(button,items[index]);
    });
    document.body.append(menu);positionContextMenu(menu,event,anchor);
    const done=(id,restore=true)=>{menu.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',keys,true);openMenu=null;if(restore&&priorFocus?.isConnected){priorFocus.focus?.({preventScroll:true});if(Number.isInteger(priorStart))priorFocus.setSelectionRange?.(priorStart,priorEnd);else if(priorRange){const selection=window.getSelection();selection.removeAllRanges();selection.addRange(priorRange);}}resolve(id);};openMenu=()=>done(null);
    const outside=e=>{if(!menu.contains(e.target))done(null,false);};
    const keys=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(null);}else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();const available=[...menu.querySelectorAll('button:not(:disabled)')];if(!available.length)return;const index=available.indexOf(document.activeElement);const next=e.key==='Home'?0:e.key==='End'?available.length-1:(index+(e.key==='ArrowDown'?1:available.length-1))%available.length;available[next]?.focus();}};
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',keys,true);
    menu.querySelectorAll('button').forEach(button=>button.onclick=()=>done(button.dataset.menuChoice));menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }).catch(error=>{toast(error.message);return null;});
  if(choice==='lookup-text'){showLookup(capture);return null;}
  return choice;
}
export async function copyContextText(value){if(window.desktop?.copyText)return window.desktop.copyText(value);await navigator.clipboard.writeText(value);}
