'use strict';
const assert=require('node:assert/strict');
const {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {example,VERSION}=require('./app/cli.cjs');
// ScratchDrom writes OPC XML entries without compression; inspect the page, not a flattened screenshot.
function visioXml(data){
 const parts=new Map();
 for(let i=0;i+30<=data.length&&data.readUInt32LE(i)===0x04034b50;){
  const bytes=data.readUInt32LE(i+18),n=data.readUInt16LE(i+26),extra=data.readUInt16LE(i+28);
  assert.equal(data.readUInt16LE(i+8),0,'Expected stored UTF-8 XML part');
  const name=data.toString('utf8',i+30,i+30+n),body=i+30+n+extra;
  parts.set(name,data.toString('utf8',body,body+bytes));i=body+bytes;
 }
 return parts;
}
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
  const firstBus=drawing.indexOf('NameU="bus data" Type="Shape"'),secondBus=drawing.indexOf('NameU="bus data2" Type="Shape"');
  assert(firstBus>=0&&secondBus>firstBus,'Adjacent bus blocks are independent Visio shapes.');
  const first=drawing.slice(firstBus,secondBus);
  assert.match(first,/<Section N="Geometry"/);assert.match(first,/<Text>.*D0<\/Text>/);
  assert.match(first,/#d8f3dc/);
  const nativeBus=first.slice(0,first.indexOf("</Shape>"));
  assert.match(nativeBus,/<Text>.*D0<\/Text>/);
  assert.doesNotMatch(nativeBus,/<Shapes>|NameU="(?:Path|Label)\./);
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
  const audit=path.join(__dirname,'../tests/visio-audit.project.json');
  const audited=await run(0,'export','--project',audit,'--out',at('visio-audit.vsdx'));
  const parts=visioXml(readFileSync(audited.path));
  assert.match(parts.get('visio/_rels/document.xml.rels'),/windows\.xml/);
  const page=parts.get('visio/pages/page1.xml');
  const fixture=JSON.parse(readFileSync(audit,'utf8')).project;
  const emitted=[...page.matchAll(/NameU="([^"]+)" Type="(?:Group|Shape)"/g)].map(m=>m[1]);
  for(const lane of fixture.lanes)for(const block of lane.blocks){
   const name=block.kind+' '+block.id;
   assert.equal(emitted.filter(x=>x===name).length,1,'One independently selectable object for '+name);
  }
  for(const arrow of fixture.arrows){
   const shape=page.split('NameU="Arrow '+arrow.id+'" Type="Shape"')[1]?.split('</Shape>')[0];
   assert(shape&&shape.includes('<Text>')&&shape.includes('<Section N="Geometry"')&&!shape.includes('<Shapes>'));
  }
  for(const lane of fixture.lanes)for(const block of lane.blocks.filter(b=>b.kind==='text')){
   const shape=page.split('NameU="text '+block.id+'" Type="Shape"')[1]?.split('</Shape>')[0];
   assert(shape&&shape.includes('<Text>')&&!shape.includes('<Shapes>'));
  }
  assert(emitted.indexOf('Arrow back')<emitted.indexOf('clock ck'),'Back arrows remain behind the clock');
  assert(emitted.indexOf('Arrow curve')>emitted.indexOf('pwl pw'),'Front arrows remain over the diagram');
  assert(emitted.includes('Unknown phase at 1.25T')&&emitted.includes('Unknown phase at 10.625T'));
  assert.match(page,/A &amp; B &lt; 9/);
  assert.match(page,/입력 설정 &amp; 홀드/);
  const bus=page.slice(page.indexOf('NameU="bus empty-bus"'),page.indexOf('NameU="special bus-z"'));
  assert.match(bus,/<Text><cp IX="0"\/><pp IX="0"\/><\/Text>/,'Empty bus has an editable label');
  assert.match(page,/2\.25 T/);
  // Extended layout and CR/LF-safe native text remain a lossless round trip.
  make('layout.json',{protocol:1,ops:[
    {op:'row.put',id:'ck',name:'Clock\nReference',gapAfterPt:28,group:{id:'inputs',name:'Timing inputs'}},
    {op:'row.put',id:'fast',gapAfterPt:11,group:{id:'inputs',name:'Timing inputs'},differentialNames:['CK_t','CK_c']},
    {op:'block.put',id:'clk8',differential:true,border:'#73309a'},
    {op:'block.put',id:'data',value:'D0\nREADY'},
    {op:'block.put',id:'note',row:'fast',kind:'text',start:1,end:3,offset:1.1,value:'Setup\nHold',border:'#107c41'},
    {op:'arrow.put',id:'bounds',a:{row:'ck',time:0,offset:-.9},b:{row:'dq',time:3,offset:1.1},label:'Above\nBelow'}
  ]});
  const layout=await run(0,'apply','--project',result.path,'--request',at('layout.json'),'--out',at('layout-project.json'));
  const checked=await run(0,'inspect','--project',layout.path);
  assert.equal(checked.rows,3);
  assert.equal(checked.project.project.lanes[0].gapAfterPt,28);
  assert.equal(checked.project.project.lanes[1].group.id,'inputs');
  const diff=checked.project.project.lanes[1].blocks.find(b=>b.id==='clk8');
  assert.equal(diff.dash,'c','A newly differential clock defaults CK_c to dashed.');
  assert.equal(diff.edge,false,'A newly differential clock defaults its arrow off.');
  assert.equal(checked.project.project.lanes[0].name,'Clock\nReference');
  assert.equal(checked.project.project.arrows[0].a.offset,-.9);
  assert.equal(checked.project.project.arrows[0].b.offset,1.1);
  assert.equal(checked.project.project.lanes[1].blocks.find(b=>b.id==='note').offset,1.1);
  const layoutWave=await run(0,'export','--project',layout.path,'--out',at('layout.wave.json'));
  const bundled=JSON.parse(readFileSync(layoutWave.path,'utf8'));
  assert.equal(bundled.signal[0][0],'Timing inputs');
  assert.equal(bundled.signal[0].length,3,'Two row lanes in one named group');
  const layoutVisio=await run(0,'export','--project',layout.path,'--out',at('layout.vsdx'));
  const layoutDrawing=visioXml(readFileSync(layoutVisio.path)).get('visio/pages/page1.xml');
  for(const [first,second] of [['D0','READY'],['Setup','Hold'],['Above','Below']]){
   assert(layoutDrawing.match(new RegExp('<Text[^>]*>(?:(?!</Text>)[\\s\\S])*?'+first+'(?:(?!</Text>)[\\s\\S])*?'+second+'(?:(?!</Text>)[\\s\\S])*?</Text>')),'Native multiline Visio label: '+first+'/'+second);
  }
  assert.match(layoutDrawing,/#73309a/i);
  assert.match(layoutDrawing,/#107c41/i);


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
