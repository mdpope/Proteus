const {randomUUID}=require('node:crypto');
const electron=require('electron');

// OAuth callbacks can briefly carry a code in the location. Keep this window
// outside the ordinary tab, history, logging, and renderer state surfaces.
function openPrivateSignIn(value,parent,{BrowserWindow,session}=electron) {
  const authorization = new URL(value);
  const callback = new URL(authorization.searchParams.get('redirect_uri'));
  const storage = session.fromPartition('proteus-sign-in-'+randomUUID(),{cache:false});
  storage.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  storage.setPermissionCheckHandler(()=>false);
  storage.on('will-download',event=>event.preventDefault());
  const webPreferences = {session:storage, sandbox:true, nodeIntegration:false, contextIsolation:true, webSecurity:true};
  const windows = new Set();
  const allowed = value => {
    try {
      const url = new URL(value);
      return !url.username && !url.password && (
        url.protocol === 'https:' ||
        url.origin === callback.origin && url.pathname === callback.pathname
      );
    } catch { return false; }
  };
  const protect = window => {
    windows.add(window);
    window.once('closed',()=>windows.delete(window));
    const contents = window.webContents;
    const verify = (event,value) => { if (!allowed(event.url || value)) event.preventDefault(); };
    contents.on('will-frame-navigate',verify);
    contents.on('will-redirect',verify);
    contents.on('did-create-window',protect);
    contents.setWindowOpenHandler(({url})=>url==='about:blank'||allowed(url)
      ? {action:'allow',outlivesOpener:false,overrideBrowserWindowOptions:{webPreferences}}
      : {action:'deny'});
  };
  const window = new BrowserWindow({
    parent, title:'Claude sign-in', width:780, height:820, autoHideMenuBar:true, webPreferences,
  });
  protect(window);
  const disposed = new Promise(resolve=>{
    window.once('closed',()=>{
      for (const popup of windows) if (!popup.isDestroyed()) popup.destroy();
      void storage.clearStorageData().then(resolve,resolve);
    });
  });
  void window.loadURL(authorization.href).catch(()=>{ if (!window.isDestroyed()) window.destroy(); });
  return {
    focus() {
      if (window.isDestroyed()) return false;
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
      return true;
    },
    close() {
      if (!window.isDestroyed()) window.destroy();
      return disposed;
    },
  };
}

module.exports={openPrivateSignIn};
