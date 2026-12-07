'use strict';
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const icon = path.join(__dirname, 'icon.ico');
const webPreferences = { contextIsolation: true, nodeIntegration: false, sandbox: true };
function openEditor() {
  const win = new BrowserWindow({ title:'ScratchDrom', width:1440, height:900,
    minWidth:760, minHeight:530, icon, backgroundColor:'#f3f5f8',
    autoHideMenuBar:true, webPreferences });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(({url}) => url === 'about:blank' ?
    {action:'allow',overrideBrowserWindowOptions:{icon,autoHideMenuBar:true,webPreferences}} : {action:'deny'});
  win.loadFile(path.join(__dirname, 'index.html'));
}
app.whenReady().then(openEditor);
app.on('window-all-closed', () => app.quit());
