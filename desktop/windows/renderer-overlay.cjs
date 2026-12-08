const frameName='proteus-renderer-overlay';

// The owner renderer supplies the UI. A transparent child stays above the
// website's native view, and keeps that live page visible behind the controls.
function installRendererOverlay(parent){
 let overlay;
 const close=()=>{if(overlay&&!overlay.isDestroyed())overlay.destroy();};
 parent.webContents.setWindowOpenHandler(({url,frameName:name})=>{
  if(url!=='about:blank'||name!==frameName||overlay&&!overlay.isDestroyed())return {action:'deny'};
  return {action:'allow',outlivesOpener:false,overrideBrowserWindowOptions:{
   ...parent.getContentBounds(),parent,frame:false,transparent:true,backgroundColor:'#00000000',
   title:'Proteus overlay',hasShadow:false,skipTaskbar:true,resizable:false,minimizable:false,maximizable:false,
   fullscreenable:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true},
  }};
 });
 parent.webContents.on('did-create-window',(child,{frameName:name})=>{
  if(name!==frameName)return;
  overlay=child;
  child.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  child.webContents.on('will-frame-navigate',event=>event.preventDefault());
  child.webContents.setZoomFactor(parent.webContents.getZoomFactor());
  const align=()=>{if(!child.isDestroyed()&&!parent.isDestroyed())child.setBounds(parent.getContentBounds());};
  parent.on('move',align);parent.on('resize',align);
  parent.on('hide',close);parent.on('minimize',close);
  child.on('closed',()=>{
   parent.off('move',align);parent.off('resize',align);parent.off('hide',close);parent.off('minimize',close);
   if(overlay===child)overlay=undefined;
  });
 });
 return close;
}

module.exports={installRendererOverlay};
