'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const exe=path.resolve(process.argv[2]);
const fixture=path.resolve(process.argv[3]);
const portable=process.argv[4]==='--portable';
(async()=>{
 const cwd=await fs.mkdtemp(path.join(os.tmpdir(),'스크래치 드롬 '));
 try{
  await fs.copyFile(fixture,path.join(cwd,'시험 입력.fsdb'));
  let count=0;
  async function call(args,expected=0){
   const name='응답-'+(++count)+'.json';
   const transport=portable?['--cwd',cwd,'--result',name]:[];
   const proc=spawnSync(exe,['--cli',...args,...transport],{cwd,encoding:'utf8',windowsHide:true,timeout:180000});
   if(proc.error)throw proc.error;
   const raw=portable?await fs.readFile(path.join(cwd,name),'utf8').catch(e=>String(e)):proc.stdout;
   assert.equal(proc.status,expected,raw+'\n'+proc.stderr);
   const value=JSON.parse(raw);
   assert.equal(value.ok,expected===0);
   return value;
  }
  const listing=await call(['fsdb-signals','--fsdb','시험 입력.fsdb','--filter','system.clock']);
  assert.equal(listing.data.timescale,'10ps');
  assert.equal(listing.data.signals[0].name,'system.clock');
  const args=['fsdb-import','--fsdb','시험 입력.fsdb','--start','0ns','--clock','50ns','--cycles','2',
   '--signals','system.clock,system.reset','--out','출력 구간.json'];
  const result=await call(args);
  assert.equal(result.end,2);assert.equal(result.rows,2);
  assert.equal(result.sourceTime.endTickExclusive,'10000');
  assert.equal((await call(['inspect','--project','출력 구간.json'])).rows,2);
  assert.equal((await call(['export','--project','출력 구간.json','--out','도형.svg'])).format,'svg');
  assert.match(await fs.readFile(path.join(cwd,'도형.svg'),'utf8'),/system\.clock/);
  await call(args,1);
  const wave={signal:[{name:'A',wave:'010.|0.',node:'.a..'},{name:'B',wave:'0.1.|1.',node:'..b.'}],edge:['a~>b payload']};
  await fs.writeFile(path.join(cwd,'WaveDrom.json'),JSON.stringify(wave));
  await call(['export','--project','WaveDrom.json','--out','wave.svg']);
  const svg=await fs.readFile(path.join(cwd,'wave.svg'),'utf8');
  assert.match(svg,/M46 15 C74 15 58 45 86 45/);assert.match(svg,/#0041c4/);assert.match(svg,/data-arrow-node/);assert.match(svg,/font-size:11px;fill:#000/);
  assert.doesNotMatch(svg, /href="#(?:0m0|1m1)"/);
  assert.match(svg,/href="#gap"/);
  assert.match(svg,/Times New Roman/);
  await fs.writeFile(path.join(cwd,'NoTicks.json'),JSON.stringify({format:'ScratchDrom',version:1,project:{
   name:'No ticks',cycles:4,display:{axis:'none'},arrows:[],lanes:[{id:'data',name:'DATA',blocks:[
    {id:'a',kind:'bus',color:4,start:0,len:2,phase:0,value:'AA'},
    {id:'b',kind:'bus',color:5,start:2,len:2,phase:0,value:'BB'},
    {id:'gap',kind:'special',value:'|',gapScope:'all',start:1.5,len:1,phase:0}
   ]}]
  }}));
  await call(['export','--project','NoTicks.json','--out','no-ticks.svg']);
  const noTicks=await fs.readFile(path.join(cwd,'no-ticks.svg'),'utf8');
  const grid=noTicks.slice(noTicks.indexOf('id="gmarks_0"'),noTicks.indexOf('id="wavelane_0_0"'));
  assert.match(noTicks,/data-gap-scope="all"/);
  assert.match(grid,/<line /);assert.doesNotMatch(grid,/<text[ >]/);
  await call(['export','--project','NoTicks.json','--out','native-bus.vsdx']);
  const native=await fs.readFile(path.join(cwd,'native-bus.vsdx'),'utf8');
  assert.match(native,/NameU="Time break"/);
  assert.match(native,/<FaceName NameU="Times New Roman"/);
  for(const id of ['a','b']){
   const shape=native.match(new RegExp('NameU="bus '+id+'"[\\s\\S]*?</Shape>'))?.[0];
   assert.ok(shape);assert.match(shape,/<Text>.*(?:AA|BB)<\/Text>/);
   assert.match(shape,/<Cell N="X" V="0\.03125"\/>/);
  }
  await call(['export','--project','WaveDrom.json','--out','wave.vsdx']);
  assert.equal((await fs.readFile(path.join(cwd,'wave.vsdx'))).subarray(0,2).toString(),'PK');
  console.log('PASS: packaged FSDB → editable project → SVG, Unicode paths and no overwrite');
 }finally{await fs.rm(cwd,{recursive:true,force:true,maxRetries:3});}
})().catch(e=>{console.error(e);process.exitCode=1;});
