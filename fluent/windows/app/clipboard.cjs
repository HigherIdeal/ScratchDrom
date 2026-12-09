'use strict';
const {clipboard}=require('electron');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const fs=require('node:fs/promises');
const {tmpdir}=require('node:os');
const path=require('node:path');
const run=promisify(execFile);
const max=16*1024*1024;
let busy=false;

// Use the native Visio copy operation, not a file-drop or an image clipboard type.
const visioScript=`
$ErrorActionPreference = 'Stop'
try { $app = [Runtime.InteropServices.Marshal]::GetActiveObject('Visio.Application') }
catch { [Console]::WriteLine('VISIO_NOT_RUNNING'); exit 0 }
$doc = $null
try {
  Add-Type -AssemblyName System.Windows.Forms
  # visOpenHidden + visOpenRO: do not edit or activate the user's own drawing.
  $doc = $app.Documents.OpenEx($env:SCRATCHDROM_CLIP_VSDX,66)
  $page = $doc.Pages.Item(1)
  # All top-level shapes, not independently selected members of each block group.
  $selection = $page.CreateSelection(1,1024)
  if ($selection.Count -lt 1) { throw 'Empty Visio drawing' }
  $selection.Copy(0)
} finally {
  if ($null -ne $doc) { $doc.Close() }
}
$formats = [Windows.Forms.Clipboard]::GetDataObject()
if ($null -ne $formats -and ($formats.GetFormats($false) -match '(?i)visio')) {
  [Console]::WriteLine('VISIO_COPIED')
} else { [Console]::WriteLine('VISIO_FORMAT_MISSING') }
`;
async function writeClipboard(kind,value){
 if(busy)throw Error('Visio 도형을 복사하는 중입니다. 잠시 뒤 다시 시도하세요.');
 if(kind==='svg'){
  if(typeof value!=='string'||value.length>max||!value.startsWith('<svg'))throw Error('SVG 복사 데이터가 올바르지 않습니다.');
  clipboard.writeBuffer('image/svg+xml',Buffer.from(value));
  return;
 }
 if(kind!=='visio'||!(value instanceof Uint8Array)||value.byteLength>max||value[0]!==80||value[1]!==75)throw Error('Visio 복사 데이터가 올바르지 않습니다.');
 if(process.platform!=='win32')throw Error('Visio 도형 복사는 Windows 앱에서만 지원합니다.');
 busy=true;
 let dir;
 try{
  dir=await fs.mkdtemp(path.join(tmpdir(),'ScratchDrom-Visio-'));
  const file=path.join(dir,'preview.vsdx');
  await fs.writeFile(file,value,{flag:'wx'});
  const exe=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const psArgs=['-NoLogo','-NoProfile','-NonInteractive','-Sta','-Command',visioScript];
  let result;
  try{
   result=await run(exe,psArgs,{windowsHide:true,timeout:25000,maxBuffer:256*1024,env:{...process.env,SCRATCHDROM_CLIP_VSDX:file}});
  }catch{throw Error('Visio에서 도형을 복사하지 못했습니다. .vsdx로 내보낸 뒤 Visio에서 복사하세요.');}
  const mark=result.stdout.trim();
  if(mark==='VISIO_NOT_RUNNING')throw Error('Visio 데스크톱을 먼저 열고 다시 복사하세요.');
  if(mark!=='VISIO_COPIED')throw Error('Visio 도형 클립보드를 확인하지 못했습니다. .vsdx로 내보낸 뒤 Visio에서 복사하세요.');
 }finally{
  if(dir)await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});
  busy=false;
 }
}
module.exports={writeClipboard};
