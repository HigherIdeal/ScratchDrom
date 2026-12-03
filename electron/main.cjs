const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {app, BrowserWindow, clipboard, ipcMain, nativeImage, screen, shell} = require('electron');
const icon = path.join(__dirname, '..', 'dist', 'icon.png');
const editor = path.join(__dirname, '..', 'dist', 'index.html');
const editorUrl = pathToFileURL(editor).href;
const pngSignature = Buffer.from([137,80,78,71,13,10,26,10]);
app.setName('ScratchDrom');

ipcMain.handle('scratchdrom:copy-png', (event, bytes) => {
  if (event.senderFrame?.url !== editorUrl || event.senderFrame.parent !== null ||
      !(bytes instanceof ArrayBuffer) || bytes.byteLength > 64 * 1024 * 1024) {
    throw new Error('Invalid clipboard request');
  }
  const png = Buffer.from(bytes);
  if (!png.subarray(0, 8).equals(pngSignature)) throw new Error('Expected PNG');
  const image = nativeImage.createFromBuffer(png);
  if (image.isEmpty()) throw new Error('Invalid PNG');
  clipboard.writeImage(image);
});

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
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.loadFile(editor);
  window.webContents.setWindowOpenHandler(({url}) => {
    if (url === 'about:blank') {
      const {width, height} = screen.getDisplayMatching(window.getBounds()).workAreaSize;
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          icon,
          width: Math.min(1500, Math.floor(width * 0.94)),
          height: Math.min(960, Math.floor(height * 0.94)),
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
