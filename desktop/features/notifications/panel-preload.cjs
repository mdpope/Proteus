const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('notificationPanel',{
 state: callback => ipcRenderer.on('proteus:notification-panel-state',(_event,value)=>callback(value)),
 action: value => ipcRenderer.send('proteus:notification-panel-action',value)
});
