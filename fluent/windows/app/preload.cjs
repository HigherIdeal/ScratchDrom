'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('ScratchClipboard',{
 svg:data=>ipcRenderer.invoke('scratchdrom:preview-copy','svg',data),
 visio:data=>ipcRenderer.invoke('scratchdrom:preview-copy','visio',data)
});
