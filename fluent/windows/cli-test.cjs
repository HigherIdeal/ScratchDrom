'use strict';
const assert=require('node:assert/strict');
const {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {example,VERSION}=require('./app/cli.cjs');
async function test(call){
 const out=mkdtempSync(path.join(tmpdir(),'ScratchDrom CLI '));
 const at=s=>path.join(out,s), make=(f,o)=>writeFileSync(at(f),JSON.stringify(o));
 const run=async (exit,...args)=>{
  const r=await call(args);assert.equal(r.status,exit,JSON.stringify(r));
  if(args.includes('--help'))return r.stdout;
  const v=JSON.parse(r.stdout);assert.equal(v.protocol,1);assert.equal(v.version,VERSION);assert.equal(v.ok,exit===0);return v;
 };
 try{
  assert.match(await run(0,'--help'),/scratchdrom-cli export/);
  assert.equal((await run(0,'schema')).data.example.ops.length,7);
  make('edits.json',example);await run(0,'apply','--request',at('edits.json'),'--dry-run');
  const result=await run(0,'apply','--request',at('edits.json'),'--out',at('clock demo.json'));
  assert.equal(result.path,at('clock demo.json'));
  const after=await run(0,'inspect','--project',result.path);
  assert.equal(after.end,4);
  assert.equal(after.project.project.lanes[2].blocks[1].start,1.125);
  make('style.json',{protocol:1,ops:[
    {op:'block.put',id:'clk8',differential:true,dash:'c'},
    {op:'display.set',fontPt:16,gapPt:10},
    {op:'arrow.put',id:'ar',a:{block:'x',anchor:'right'},b:{row:'fast',time:'READ+1/8T'},ink:'#107c41',label:'ΔT'},
    {op:'block.put',id:'data',end:3,fill:'#d8f3dc'},
    {op:'block.put',id:'data2',row:'dq',kind:'bus',start:3,end:4,value:'D1'},
    {op:'row.put',id:'holes',name:'Unplaced intervals'},
    {op:'block.put',id:'middle',row:'holes',kind:'bus',start:1,end:3,value:'MID'},
    {op:'row.put',id:'dq',index:1}
  ]});
  await run(0,'apply','--project',result.path,'--request',at('style.json'),'--out',at('styled.json'));
  const svg=await run(0,'export','--project',at('styled.json'),'--out',at('demo.svg'));
  assert.equal(svg.path,at('demo.svg'));assert.equal(svg.format,'svg');
  assert.match(readFileSync(svg.path,'utf8'),/data-clock-line="t"/);
  assert.match(readFileSync(svg.path,'utf8'),/#107c41/);
  assert.match(readFileSync(svg.path,'utf8'),/font-size:\s*16pt/);
  const visio=await run(0,'export','--project',at('styled.json'),'--out',at('demo.vsdx'));
  const bytes=readFileSync(visio.path);
  assert.equal(visio.format,'vsdx');assert.equal(visio.bytes,bytes.length);
  assert.equal(bytes.readUInt32LE(),0x04034b50);
  const drawing=bytes.toString('utf8');
  assert.match(drawing,/<FaceNames><FaceName NameU="Arial"\/><\/FaceNames>/);
  assert.match(drawing,/<StyleSheet ID="0" NameU="No Style"/);
  assert.match(drawing,/Type="http:\/\/schemas.microsoft.com\/visio\/2010\/relationships\/windows" Target="windows.xml"/);
  assert.match(drawing,/<Window ID="0" WindowType="Drawing"[^>]*Page="0"/);
  const firstBus=drawing.indexOf('NameU="bus data" Type="Group"'),secondBus=drawing.indexOf('NameU="bus data2" Type="Group"');
  assert(firstBus>=0&&secondBus>firstBus,'Adjacent bus blocks are independent Visio groups.');
  const first=drawing.slice(firstBus,secondBus);
  assert.match(first,/<Section N="Geometry"/);assert.match(first,/<Text>.*D0<\/Text>/);
  assert.match(first,/#d8f3dc/);
  assert.equal([...first.matchAll(/NameU="Path\./g)].length,1,'One native geometry shape, not WaveDrom tiles.');
  assert.equal([...first.matchAll(/NameU="Label\./g)].length,1,'The bus caption remains separately editable.');
  const sections=[...first.matchAll(/<Section N="Geometry" IX="\d+">[\s\S]*?<\/Section>/g)].map(m=>m[0]);
  assert.equal(sections.length,2,'Fill and outline are geometry sections of the same shape.');
  for(const part of sections){
   assert.equal([...part.matchAll(/T="MoveTo"/g)].length,1,'One contour, no extra full-X subpaths.');
   assert.equal([...part.matchAll(/T="LineTo"/g)].length,6,'Closed six-sided data block.');
  }
  assert.match(drawing.slice(secondBus),/<Text>.*D1<\/Text>/);
  assert.match(drawing,/NameU="clock clk8" Type="Group"/);
  assert.match(drawing,/NameU="Unknown holes at 0T" Type="Group"/);
  assert.match(drawing,/NameU="Unknown holes at 3T" Type="Group"/);
  assert.doesNotMatch(drawing,/NameU="Unplaced regions"/);
  const png=await run(0,'export','--project',at('styled.json'),'--out',at('demo.png'));
  assert.equal(readFileSync(png.path).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.bytes,readFileSync(png.path).length);
  await run(1,'export','--project',at('styled.json'),'--out',at('demo.png'));
  make('bad.json',{...example,ops:[...example.ops,{op:'block.put',id:'bad',row:'dq',kind:'signal',start:1,end:2}]});
  assert.match((await run(1,'apply','--request',at('bad.json'),'--out',at('bad-project.json'))).error.message,/dq.*overlaps/);
  assert.equal(existsSync(at('bad-project.json')),false);
  make('outside.json',{...example,ops:[...example.ops,{op:'block.put',id:'data',end:'END+1/8T'}]});
  assert.match((await run(1,'apply','--request',at('outside.json'),'--dry-run')).error.message,/outside 0\.\.4T/);
 }finally{rmSync(out,{force:true,recursive:true});}
}
if(require.main===module){
 const exe=path.resolve(process.argv[2]);
 const options={encoding:'utf8',timeout:70000,windowsHide:true,maxBuffer:20_000_000};
 const wrapper=path.join(path.dirname(exe),'scratchdrom-cli.cmd');
 test(args=>spawnSync(exe,['--cli',...args],options)).then(()=>{
  if(process.platform==='win32'&&existsSync(wrapper)){
   const r=spawnSync('cmd.exe',['/d','/c','scratchdrom-cli.cmd','schema'],{...options,cwd:path.dirname(exe)});
   assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).data.protocol,1);
   const invalid=spawnSync('cmd.exe',['/d','/c','scratchdrom-cli.cmd','bad-command'],{...options,cwd:path.dirname(exe)});
   assert.equal(invalid.status,1,invalid.stderr);assert.equal(JSON.parse(invalid.stdout).ok,false);
  }
  console.log('Packaged CLI: help, schema, apply/inspect, PNG/SVG/Visio, failure, no partial writes passed.');
 }).catch(e=>{console.error(e);process.exitCode=1;});
}
module.exports=test;
