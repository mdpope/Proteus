const {BrowserWindow,screen}=require('electron');
const {loadURLWithTimeout}=require('../windows/navigation.cjs');

const hints=new WeakMap();
const color=(value,fallback)=>typeof value==='string'&&/^(?:#[a-f\d]{3,8}|rgba?\([\d.,% /]+\))$/i.test(value)?value:fallback;
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

function closeBrowserTabHint(parent,token){
 const hint=hints.get(parent);
 if(hint&&(token===undefined||token===hint.token))hint.close();
}

async function updateBrowserTabHint(parent,value,{view,valid}={}){
 if(typeof value.token!=='string'||value.token.length>100)return false;
 if(value.visible===false){closeBrowserTabHint(parent,value.token);return false;}
 closeBrowserTabHint(parent);
 const {x,y,width,height}=value.bounds||{};
 if(!view||!valid?.()||![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return false;
 const page=view.getBounds();
 if(x>=page.x+page.width||x+width<=page.x||y>=page.y+page.height||y+height<=page.y)return false;
 if(typeof value.title!=='string'||!value.title.trim())return false;
 const title=escape(value.title.slice(0,800)),detail=typeof value.detail==='string'?escape(value.detail.slice(0,1000)):'';
 const colors=value.colors||{},background=color(colors.background,'#19201e'),text=color(colors.text,'#edf2ec'),border=color(colors.border,'#303b36'),muted=color(colors.muted,'#8e9e95');
 const area=screen.getDisplayMatching(parent.getBounds()).workArea,bounds=parent.getContentBounds();
 const w=Math.round(Math.min(360,width,area.width-8)),h=Math.round(Math.min(220,height,area.height-8));
 const left=Math.round(Math.max(area.x+4,Math.min(bounds.x+x,area.x+area.width-w-4)));
 const top=Math.round(Math.max(area.y+4,Math.min(bounds.y+y,area.y+area.height-h-4)));
 // Like the browser menus, use a child above the page's native view. Tooltips
 // stay unfocused and pass clicks through to whatever the user is hovering.
 const popup=new BrowserWindow({parent,title:'Tab tooltip',show:false,focusable:false,frame:false,transparent:true,resizable:false,minimizable:false,maximizable:false,fullscreenable:false,skipTaskbar:true,
  x:left,y:top,width:w,height:h,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,partition:'proteus-tab-hint'}});
 popup.setIgnoreMouseEvents(true);
 const events=['blur','closed','move','resize','hide','minimize','enter-full-screen','leave-full-screen'];
 const hint={token:value.token,close:()=>{
  if(hints.get(parent)!==hint)return;
  hints.delete(parent);
  for(const event of events)parent.removeListener(event,hint.close);
  if(!popup.isDestroyed())popup.destroy();
 }};
 hints.set(parent,hint);
 for(const event of events)parent.on(event,hint.close);
 popup.once('closed',hint.close);
 popup.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 popup.webContents.on('will-navigate',event=>event.preventDefault());
 const html=`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Tab tooltip</title><style>body{box-sizing:border-box;margin:0;min-height:100vh;display:grid;align-content:start;gap:5px;padding:10px 12px;border:1px solid ${border};border-radius:8px;background:${background};color:${text};font:12px/1.5 system-ui;overflow-wrap:anywhere;overflow:hidden}span{font-size:11px;color:${muted}}</style><strong>${title}</strong>${detail?`<span>${detail}</span>`:''}`;
 try{
  await loadURLWithTimeout(popup.webContents,'data:text/html;charset=utf-8,'+encodeURIComponent(html),800);
  if(hints.get(parent)!==hint||popup.isDestroyed()||!valid()){hint.close();return false;}
  popup.showInactive();return true;
 }catch{hint.close();return false;}
}

module.exports={closeBrowserTabHint,updateBrowserTabHint};
