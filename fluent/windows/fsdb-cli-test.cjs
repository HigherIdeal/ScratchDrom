'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const exe=path.resolve(process.argv[2]);
const fixture=path.resolve(process.argv[3]);
(async()=>{
 const cwd=await fs.mkdtemp(path.join(os.tmpdir(),'스크래치 드롬 '));
 try{
  await fs.copyFile(fixture,path.join(cwd,'시험 입력.fsdb'));
  function call(args,expected=0){
   const proc=spawnSync(exe,['--cli',...args],{cwd,encoding:'utf8',windowsHide:true,timeout:180000});
   if(proc.error)throw proc.error;
   assert.equal(proc.status,expected,proc.stdout+'\n'+proc.stderr);
   const value=JSON.parse(proc.stdout);
   assert.equal(value.ok,expected===0);
   return value;
  }
  const listing=call(['fsdb-signals','--fsdb','시험 입력.fsdb','--filter','system.clock']);
  assert.equal(listing.data.timescale,'10ps');
  assert.equal(listing.data.signals[0].name,'system.clock');
  const args=['fsdb-import','--fsdb','시험 입력.fsdb','--start','0ns','--clock','50ns','--cycles','2',
   '--signals','system.clock,system.reset','--out','출력 구간.json'];
  const result=call(args);
  assert.equal(result.end,2);assert.equal(result.rows,2);
  assert.equal(result.sourceTime.endTickExclusive,'10000');
  assert.equal(call(['inspect','--project','출력 구간.json']).rows,2);
  assert.equal(call(['export','--project','출력 구간.json','--out','도형.svg']).format,'svg');
  assert.match(await fs.readFile(path.join(cwd,'도형.svg'),'utf8'),/system\.clock/);
  call(args,1);
  console.log('PASS: packaged FSDB → editable project → SVG, Unicode paths and no overwrite');
 }finally{await fs.rm(cwd,{recursive:true,force:true,maxRetries:3});}
})().catch(e=>{console.error(e);process.exitCode=1;});
