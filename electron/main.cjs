const path = require('node:path');
const {app, BrowserWindow, shell} = require('electron');
const icon = path.join(__dirname, '..', 'dist', 'icon.png');
app.setName('ScratchDrom');

function createWindow() {
  const window = new BrowserWindow({
    icon,
    width: 1500,
    height: 960,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: '#f6f8fb',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  window.webContents.setWindowOpenHandler(({url}) => {
    if (url === 'about:blank') {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          icon,
          width: 1200,
          height: 760,
          autoHideMenuBar: true,
          webPreferences: {contextIsolation: true, nodeIntegration: false, sandbox: true}
        }
      };
    }
    if (url.startsWith('https://')) shell.openExternal(url);
    return {action: 'deny'};
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
