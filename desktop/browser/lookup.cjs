const {BrowserWindow,ipcMain,screen}=require('electron');
const path=require('node:path');
const {errorColors}=require('./browser-error.cjs');

const lookup=import('../../public/shared/ui/text-lookup.js');
const popups=new WeakMap();

async function pointInFrame(contents, x, y, requestedFrame) {
  let frame=contents.mainFrame, world=contents;
  // Inspect only the frame under the point. The child index follows the
  // document's WindowProxy order, including when the child is cross-origin.
  for(let depth=0;depth<12;depth++) {
    const source=`(() => {
      const element=document.elementFromPoint(${x},${y});
      if (!element?.contentWindow) return null;
      const index=Array.from(window.frames).indexOf(element.contentWindow), bounds=element.getBoundingClientRect();
      return {index, x:(${x}-bounds.left)*element.offsetWidth/bounds.width-element.clientLeft,
        y:(${y}-bounds.top)*element.offsetHeight/bounds.height-element.clientTop};
    })()`;
    const child=world ? await world.executeJavaScriptInIsolatedWorld(502,[{code:source}]) : await frame.executeJavaScript(source);
    if (!child) break;
    const next=frame.frames[child.index];
    if (!next || !Number.isFinite(child.x) || !Number.isFinite(child.y)) return null;
    frame=next; world=null; x=child.x; y=child.y;
  }
  if (requestedFrame && requestedFrame!==frame && (requestedFrame.routingId!==frame.routingId || requestedFrame.processId!==frame.processId)) return null;
  return {frame,world,x,y};
}

async function captureBrowserText(contents, x, y, {frame, zoom = contents.getZoomFactor()} = {}) {
  if (!Number.isFinite(x)||!Number.isFinite(y)||contents.isDestroyed()) return null;
  const {captureTextAtPoint}=await lookup;
  try {
    const point=frame?.parent===null ? {world:contents,x:x/zoom,y:y/zoom} : await pointInFrame(contents,x/zoom,y/zoom,frame);
    if (!point) return null;
    const source=`(${String(captureTextAtPoint)})(document,${point.x},${point.y})`;
    const hit=point.world ? await point.world.executeJavaScriptInIsolatedWorld(502,[{code:source}]) : await point.frame.executeJavaScript(source);
    return typeof hit?.text==='string'&&hit.text.trim() ? {text:hit.text,x,y} : null;
  } catch { return null; }
}

function captureMenuText(contents, x, y, frame) {
  // Preserve the ordinary context menu if a slow or navigating guest cannot hit-test promptly.
  let timer;
  return Promise.race([captureBrowserText(contents,x,y,{frame}),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),250);})])
    .finally(()=>clearTimeout(timer));
}

function openLookup({parent,appOrigin,contents,hit,valid,search,palette,sourceBounds={x:0,y:0}}) {
  if (!valid()) return;
  popups.get(parent)?.();
  const color=errorColors(palette), area=screen.getDisplayMatching(parent.getBounds()).workArea, bounds=parent.getContentBounds();
  const width=Math.min(360,area.width-12), height=Math.min(200,area.height-12);
  const anchor={x:bounds.x+sourceBounds.x+hit.x,y:bounds.y+sourceBounds.y+hit.y+5};
  const place=h=>({x:Math.round(Math.max(area.x+6,Math.min(anchor.x,area.x+area.width-width-6))),
    y:Math.round(Math.max(area.y+6,Math.min(anchor.y,area.y+area.height-h-6))),width,height:h});
  const popup=new BrowserWindow({...place(height), parent, title:'Lookup', show:false, frame:false, resizable:false,
    minimizable:false,maximizable:false,fullscreenable:false,skipTaskbar:true,autoHideMenuBar:true,backgroundColor:color.background,
    webPreferences:{preload:path.join(__dirname,'lookup-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,session:parent.webContents.session}});
  const channel='proteus:text-lookup';
  let closed=false;
  function finish(restore=false) {
    if (closed) return;
    closed=true; popups.delete(parent);
    ipcMain.off(channel, receive); parent.off('closed', parentClosed);
    contents.off('destroyed', parentClosed); contents.off('did-start-navigation', navigation);
    if (!popup.isDestroyed()) popup.destroy();
    if (restore && !parent.isDestroyed() && !contents.isDestroyed()) {parent.focus();contents.focus();}
  }
  function parentClosed(){finish();}
  function navigation(details){if(details.isMainFrame)finish();}
  async function receive(event,message) {
    if (event.sender!==popup.webContents || event.senderFrame!==popup.webContents.mainFrame) return;
    if (!valid()) return finish();
    if (message?.action==='close') finish(true);
    if (message?.action==='measure' && Number.isFinite(message.height)) popup.setBounds(place(Math.max(95,Math.min(300,area.height-12,Math.ceil(message.height)))));
    if (message?.action==='search') {finish(); await search();}
  }
  const popupURL=new URL('/lookup.html',appOrigin).href;
  popups.set(parent,finish); ipcMain.on(channel,receive);
  parent.once('closed',parentClosed); contents.once('destroyed',parentClosed); contents.on('did-start-navigation',navigation);
  popup.on('closed',parentClosed); popup.on('blur',parentClosed);
  popup.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  popup.webContents.on('will-navigate',event=>event.preventDefault());
  popup.webContents.on('context-menu',event=>event.preventDefault());
  popup.webContents.once('did-finish-load',()=>{
    if (closed||!valid()) return finish();
    popup.webContents.send(channel,{text:hit.text,color}); popup.show();
  });
  void popup.loadURL(popupURL).catch(parentClosed);
}

module.exports={captureBrowserText,captureMenuText,openLookup,lookup,pointInFrame};
