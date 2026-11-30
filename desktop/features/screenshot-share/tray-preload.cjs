const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('screenshotTray',{
  onState:callback=>ipcRenderer.on('proteus:screenshot-tray-state',(_event,state)=>callback(state)),
  act:value=>ipcRenderer.send('proteus:screenshot-tray-command',value),
});
