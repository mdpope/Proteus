const {BrowserWindow,ipcMain}=require('electron');
const path=require('node:path');

const channel='proteus:notification-panel';
const paletteKeys=['menu','menuText','menuMuted','menuBorder','menuHover','menuAccent'];
const paletteColor=/^(?:#[\da-f]{3,8}|rgba?\([\d.,% /]+\))$/i;

// The child sits over the native page without hiding, resizing or reloading it.
function showNotificationPanel(parent,{top,rows,palette},onAction){
 const popup=new BrowserWindow({parent,title:'Notifications',show:false,frame:false,resizable:false,
  minimizable:false,maximizable:false,fullscreenable:false,skipTaskbar:true,autoHideMenuBar:true,
  webPreferences:{preload:path.join(__dirname,'panel-preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
 const owner=parent.webContents;
 let shown=false,closed=false,snapshot,ready=false;
 const move=()=>{
  const bounds=parent.getContentBounds(),width=Math.min(420,bounds.width-24),inset=Math.min(Math.max(top,32),160)+6;
  popup.setBounds({x:Math.round(bounds.x+bounds.width-width-12),y:Math.round(bounds.y+inset),width,height:Math.min(580,Math.floor(bounds.height-inset-12))});
 };
 const send=focus=>popup.webContents.send(channel+'-state',{...snapshot,focus});
 const update=({rows,palette,status})=>{
  snapshot={rows,palette:Object.fromEntries(paletteKeys.filter(key=>paletteColor.test(palette?.[key]||'')).map(key=>[key,palette[key]])),status};
  if(ready&&!closed)send(false);
 };
 const close=(reason='outside')=>{
  if(closed)return;
  closed=true;
  ipcMain.off(channel+'-action',receive);
  for(const [event,handler] of parentEvents)parent.off(event,handler);
  if(!owner.isDestroyed())owner.off('did-start-navigation',navigation);
  if(!popup.isDestroyed())popup.destroy();
  if(reason==='escape'&&!parent.isDestroyed()){parent.focus();owner.focus();}
  onAction({action:'closed',restoreFocus:reason==='escape'});
 };
 function receive(event,value){
  if(event.sender!==popup.webContents||event.senderFrame!==event.sender.mainFrame)return;
  if(value?.action==='escape')return close('escape');
  if(value?.action==='history')return onAction({action:'history'});
  const row=snapshot.rows.find(item=>item.key===value?.key);
  if(!row)return;
  if(value.action==='clear'||value.action==='choose'&&Number.isInteger(value.index)&&row.actions[value.index])onAction(value);
 }
 const navigation=details=>{if(details.isMainFrame&&!details.isSameDocument)close();};
 const parentEvents=[['move',move],['resize',move],['hide',close],['minimize',close],['closed',close]];
 for(const [event,handler] of parentEvents)parent.on(event,handler);
 owner.on('did-start-navigation',navigation);
 popup.on('blur',()=>{if(shown)close();});
 popup.on('closed',close);
 popup.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 popup.webContents.on('will-navigate',event=>event.preventDefault());
 ipcMain.on(channel+'-action',receive);
 update({rows,palette});
 const opening=popup.loadFile(path.join(__dirname,'panel.html')).then(()=>{
  if(closed)return;
  if(!parent.isFocused())return close();
  move();
  ready=true;
  send(true);
  shown=true;
  popup.show();
  popup.focus();
 }).catch(error=>{if(!closed){close();throw error;}});
 return {update,close,opening,focused:()=>!closed&&popup.isFocused()};
}
module.exports={showNotificationPanel};
