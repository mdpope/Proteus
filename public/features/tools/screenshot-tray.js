import {attachScreenshotToVisibleChat,openStoredAttachments} from '../chats/chat-attachments.js';
import {screenshotTrayView} from './screenshot-tray-view.js';

export function mountScreenshotTray({desktop=window.desktop}={}) {
  if(desktop?.platform!=='darwin'||!desktop.onScreenshotShare)return;
  const processing=new Set(), view=screenshotTrayView(act);
  let items=[],expanded=false,status='',layoutFrame=0,previousLayout='',generation=0;
  document.body.append(view.root);
  function layout() {
    if(layoutFrame)return;
    layoutFrame=requestAnimationFrame(()=>{
      layoutFrame=0;
      const box=(expanded?view.panel:view.toggle).getBoundingClientRect();
      const layout=items.length?{x:box.left,y:box.top,width:box.width,height:box.height,
        expanded,status,busy:[...processing],generation}:null;
      const key=JSON.stringify(layout);
      if(previousLayout===key)return;
      previousLayout=key;
      void desktop.screenshotShare({action:'tray-layout',layout}).catch(()=>{previousLayout='';});
    });
  }
  function update() {
    view.setState({expanded,status,busy:[...processing]});
    layout();
  }
  async function act(action,id) {
    if(action==='expand'||action==='collapse'){
      expanded=action==='expand'; update();
      (expanded?view.panel.querySelector('header button'):view.toggle).focus({preventScroll:true});return;
    }
    const index=items.findIndex(item=>item.id===id);
    if(index<0||processing.has(id))return;
    if(action==='preview'){
      await openStoredAttachments(items.map((item,i)=>({id:item.id,name:item.name||'Screenshot '+(items.length-i)})),index,async entry=>{
        const file=await desktop.screenshotShare({action:'read',id:entry.id});
        return {name:file.name,mediaType:file.type,bytes:file.bytes,size:file.bytes.byteLength};
      });return;
    }
    if(!['attach','copy','remove'].includes(action))return;
    processing.add(id);status='';update();
    try{
      if(action==='attach'){
        await attachScreenshotToVisibleChat(document.querySelector('#main')||document.body,()=>desktop.screenshotShare({action:'read',id}));
        await desktop.screenshotShare({action:'remove',id});
      }else await desktop.screenshotShare({action,id});
      if(action==='copy')status='Screenshot copied.';
    }catch(error){status=error.message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/,'');}
    finally{processing.delete(id);update();}
  }
  function render(next,received) {
    items=next; generation++;
    if(!items.length){expanded=false;status='';}
    else if(received)expanded=true;
    view.setItems(items);update();
  }
  const observer=new ResizeObserver(layout);observer.observe(view.root);
  window.addEventListener('resize',layout);
  desktop.onScreenshotTrayAction?.(({action,id,floating})=>{
    if(typeof floating==='boolean'){view.root.inert=floating;return;}
    void act(action,id);
  });
  let updated=false;
  desktop.onScreenshotShare(({items,received})=>{updated=true;render(items,received);});
  void desktop.screenshotShare({action:'list'}).then(items=>{if(!updated)render(items,items.length>0);}).catch(()=>{});
}
