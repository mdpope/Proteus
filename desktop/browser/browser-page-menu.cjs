const {BrowserWindow,ipcMain,screen}=require('electron');
const path=require('node:path');

// A separate, sandboxed surface keeps the menu above the native website view.
// Its IPC can choose only the captured menu entries or adjust this page's scale.
async function openBrowserPageMenu({parent,items,x,y,scale,adjustScale,valid=()=>true,colors={},align='right',title='Browser page menu',onDismiss=()=>{},signal}){
 if(signal?.aborted)return null;
 colors=Object.fromEntries(Object.entries(colors&&typeof colors==='object'?colors:{}).filter(([key,value])=>['background','text','border','hover','accent'].includes(key)&&typeof value==='string'&&/^(?:#[a-f\d]{3,8}|rgba?\([\d.,% /]+\))$/i.test(value)));
 const area=screen.getDisplayMatching(parent.getBounds()).workArea,bounds=parent.getContentBounds();
 const left=Math.max(area.x,bounds.x)+4,right=Math.min(area.x+area.width,bounds.x+bounds.width)-4;
 const top=Math.max(area.y,bounds.y)+4,bottom=Math.min(area.y+area.height,bounds.y+bounds.height)-4;
 const preferredWidth=Math.max(284,...items.map(item=>72+Math.ceil(((item.label||'').length+(item.shortcut||'').length)*7.4)));
 const width=Math.max(1,Math.min(preferredWidth,right-left));
 const contentHeight=(Number.isFinite(scale)?76:18)+items.reduce((sum,item)=>sum+(item.type==='separator'?9:32),0);
 const height=Math.max(1,Math.min(contentHeight,bottom-top));
 const popup=new BrowserWindow({parent,title,show:false,frame:false,resizable:false,minimizable:false,maximizable:false,fullscreenable:false,skipTaskbar:true,autoHideMenuBar:true,width,height,
  x:Math.round(Math.max(left,Math.min(right-width,bounds.x+(Number(x)||0)-(align==='right'?width:0)))),y:Math.round(Math.max(top,Math.min(bottom-height,bounds.y+(Number(y)||0)))),backgroundColor:colors.background||'#223129',
  webPreferences:{preload:path.join(__dirname,'browser-page-menu-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,partition:'proteus-page-menu'}});
 let settled=false;const channel='proteus:browser-page-menu';
 return new Promise((resolve,reject)=>{
  const finish=(choice,error)=>{if(settled)return;settled=true;ipcMain.removeListener(channel,receive);parent.removeListener('closed',parentClosed);signal?.removeEventListener('abort',parentClosed);if(!popup.isDestroyed())popup.destroy();if(error)reject(error);else resolve(choice);};
  const receive=(event,value)=>{
   if(event.sender!==popup.webContents||event.senderFrame!==popup.webContents.mainFrame)return;
   if(!valid()){finish(null);return;}
   if(value?.action==='close'){finish(null);if(valid())onDismiss();return;}
   if(value?.action==='choose'){if(items.some(item=>item.id===value.id&&item.enabled!==false))finish(value.id);return;}
   if(value?.action==='scale'&&adjustScale&&['decrease','reset','increase'].includes(value.direction)){
    try{const percent=adjustScale(value.direction);popup.webContents.send(channel,{action:'scale',percent});}
    catch{finish(null);}
   }
  };
  function parentClosed(){finish(null);}
  ipcMain.on(channel,receive);popup.once('closed',()=>finish(null));popup.on('blur',()=>finish(null));parent.once('closed',parentClosed);signal?.addEventListener('abort',parentClosed,{once:true});
  popup.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  popup.webContents.on('will-navigate',event=>event.preventDefault());
  popup.webContents.on('will-attach-webview',event=>event.preventDefault());
  popup.webContents.on('context-menu',event=>event.preventDefault());
  popup.webContents.once('did-finish-load',()=>{if(settled)return;popup.webContents.send(channel,{action:'init',items,percent:scale,colors,title});popup.show();});
  popup.loadFile(path.join(__dirname,'browser-page-menu.html')).catch(error=>finish(null,error));
 });
}
async function openContentsContextMenu({parent,contents,frame,template,flags={},x,y,palette={},valid=()=>true,verify=async()=>true}){
 const command=process.platform==='darwin'?'⌘':'Ctrl+';
 const roles={undo:['Undo','Z'],redo:['Redo','Shift+Z'],cut:['Cut','X'],copy:['Copy','C'],paste:['Paste','V'],selectAll:['Select all','A']};
 const entries=[],actions=new Map();
 for(const item of template){
  if(item.type==='separator'){if(entries.length)entries.push({id:'separator-'+entries.length,type:'separator'});continue;}
  const role=roles[item.role],id='command-'+entries.length;
  const flag=role?'can'+item.role[0].toUpperCase()+item.role.slice(1):null;
  const enabled=item.enabled!==false&&(!flag||flags[flag]!==false);
  entries.push({id,label:(item.label||role?.[0]||'').replaceAll('&&','&'),enabled,
   ...(role?{shortcut:command+role[1]}:{}),...(item.icon?.toDataURL?{icon:item.icon.toDataURL(),tintIcon:item.icon.isTemplateImage?.()===true}:{})});
  if(enabled)actions.set(id,item.click||(()=>contents[item.role]?.()));
 }
 const usable=()=>!parent.isDestroyed()&&!contents.isDestroyed()&&!frame?.detached&&valid();
 if(!usable()||!actions.size)return;
 const choice=await openBrowserPageMenu({parent,items:entries,x,y,align:'left',title:'Proteus context menu',valid:usable,onDismiss:()=>setImmediate(()=>{if(usable()){parent.focus();contents.focus();}}),
  colors:{background:palette.menu||palette.panel,text:palette.menuText||palette.text,border:palette.menuBorder||palette.border,
   hover:palette.menuHover||palette.hover,accent:palette.menuAccent||palette.accent}});
 if(choice&&usable()&&actions.has(choice)&&await verify()&&usable()){contents.focus();await actions.get(choice)();}
}
async function openKeyboardEditContextMenu({parent,contents,palette,valid=()=>true,offset={x:0,y:0}}){
 const frame=contents.mainFrame;if(!frame||contents.isDestroyed())return;
 // Capture identity and capabilities, never the field contents; refuse a
 // detached/replaced editor or a page that navigated during review.
 const info=await frame.executeJavaScript(`(()=>{const el=document.activeElement,editable=el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement&&['text','search','email','url','tel','password'].includes(el.type)||el?.isContentEditable;if(!editable||el.disabled)return null;window.__proteusKeyboardEditTarget=el;const r=el.getBoundingClientRect(),password=el.type==='password',writable=!el.readOnly,selected=typeof el.selectionStart==='number'?el.selectionStart!==el.selectionEnd:!window.getSelection().isCollapsed;return {x:r.left,y:r.bottom,flags:{canUndo:writable,canRedo:writable,canCut:writable&&selected&&!password,canCopy:selected&&!password,canPaste:writable,canSelectAll:true}};})()`);
 if(!info||contents.isDestroyed()||parent.isDestroyed()||!valid())return;
 const {editContextItems}=require('../services/edit-context-menu.cjs'),zoom=contents.getZoomFactor();
 const verify=async()=>{try{return await frame.executeJavaScript('window.__proteusKeyboardEditTarget===document.activeElement && document.activeElement?.isConnected===true');}catch{return false;}};
 try{await openContentsContextMenu({parent,contents,frame,template:editContextItems(contents,{isEditable:true}),flags:info.flags,x:offset.x+info.x*zoom,y:offset.y+info.y*zoom,palette,verify,valid});}
 finally{if(!contents.isDestroyed())void frame.executeJavaScript('delete window.__proteusKeyboardEditTarget').catch(()=>{});}
}
module.exports={openBrowserPageMenu,openContentsContextMenu,openKeyboardEditContextMenu};
