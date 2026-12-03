const {contextBridge,ipcRenderer}=require('electron');
const channel='proteus:text-lookup';
contextBridge.exposeInMainWorld('lookupPopup',{
  init:callback=>ipcRenderer.once(channel,(_event,value)=>callback(value)),
  search:()=>ipcRenderer.send(channel,{action:'search'}),
  close:()=>ipcRenderer.send(channel,{action:'close'}),
  measure:height=>ipcRenderer.send(channel,{action:'measure',height})
});
