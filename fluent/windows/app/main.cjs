'use strict';
const { app, BrowserWindow,ipcMain } = require('electron');
const path = require('node:path');
const {writeClipboard}=require('./clipboard.cjs');
const icon = path.join(__dirname, 'icon.ico');
const webPreferences = { contextIsolation: true, nodeIntegration: false, sandbox: true };
function openEditor() {
  const win = new BrowserWindow({ title:'ScratchDrom', width:1440, height:900,
    minWidth:760, minHeight:530, icon, backgroundColor:'#f3f5f8',
    autoHideMenuBar:true, webPreferences:{...webPreferences,preload:path.join(__dirname,'preload.cjs')} });
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.setWindowOpenHandler(({url}) => url === 'about:blank' ?
    {action:'allow',overrideBrowserWindowOptions:{icon,autoHideMenuBar:true,webPreferences}} : {action:'deny'});
  ipcMain.handle('scratchdrom:preview-copy',(e,kind,data)=>{
    if(e.sender!==win.webContents || e.senderFrame!==win.webContents.mainFrame)throw Error('Invalid clipboard sender');
    return writeClipboard(kind,data);
  });
  win.on('closed',()=>ipcMain.removeHandler('scratchdrom:preview-copy'));
  win.loadFile(path.join(__dirname, 'index.html'));
}
const args=process.argv.slice(process.defaultApp?2:1);
if(args[0]==='--cli'){
  if(process.platform==='linux')app.disableHardwareAcceleration();
  const {VERSION,run}=require('./cli.cjs');
  let win, ready, watchdog;
  async function render(command,payload,format){
    if(!ready)ready=(async()=>{
      await app.whenReady();
      win=new BrowserWindow({show:false,backgroundColor:'#fff',webPreferences:{...webPreferences,backgroundThrottling:false}});
      win.webContents.on('will-navigate',event=>event.preventDefault());
      win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      await win.loadFile(path.join(__dirname,'index.html'),{query:{cli:'1'}});
    })();
    await ready;
    const input=[command,payload,format].map(v=>JSON.stringify(v??null)).join(',');
    return win.webContents.executeJavaScript('ScratchCLI('+input+')');
  }
  let done=false;
  function finish(message,code){
    if(done)return;done=true;clearTimeout(watchdog);
    process.stdout.on('error',()=>app.exit(1));
    process.stdout.write(message+'\n',()=>app.exit(code));
  }
  const failed=(e,code='COMMAND_FAILED')=>finish(JSON.stringify({protocol:1,version:VERSION,ok:false,error:{code,message:e.message}}),1);
  // Large conversions manage their own temp lifecycle; do not force-exit mid-cleanup.
  if(!['fsdb-import','fsdb-signals'].includes(args[1]))
    watchdog=setTimeout(()=>failed(Error('CLI timed out after 60 seconds.'),'TIMEOUT'),60000);
  const engine=path.join(app.isPackaged?process.resourcesPath:__dirname,'converter',process.platform==='win32'?'fsdb2vcd.exe':'fsdb2vcd');
  run(args.slice(1),render,engine).then(r=>finish(r.help??JSON.stringify({protocol:1,version:VERSION,ok:true,...r}),0),failed);
}else{
  app.whenReady().then(openEditor);
  app.on('window-all-closed',()=>app.quit());
}

