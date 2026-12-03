const {contextBridge, ipcRenderer} = require('electron');

contextBridge.exposeInMainWorld('scratchDrom', {
  copyPng: bytes => ipcRenderer.invoke('scratchdrom:copy-png', bytes)
});
