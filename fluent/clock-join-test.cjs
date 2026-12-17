const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const w=new JSDOM(fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8'),{
 url:'http://localhost/?cli=1',runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;}
}).window;
const mount=w.document.body.appendChild(w.document.createElement('div'));
const block=(id,kind,value,start,len,props)=>({id,kind,value,start,len,phase:0,...props});
const rows=[];
try {
 for(const visio of [false,true])for(const clockShape of ['square','slew'])for(const negative of [false,true])
 for(const differential of [false,true])for(const value of ['0','1','x']){
  const kind=value==='x'?'special':'signal';
  const blocks=[block('left',kind,value,0,1),block('ck','clock','',1,1,{clockShape,negative,differential,freq:1,edge:true}),block('right',kind,value,2,1)];
  const row={id:'row',name:'Sample',blocks};
  if(!visio)rows.push({...row,id:'row'+rows.length,name:`${clockShape} ${negative?'N':'P'} ${differential?'diff':'single'} ${value}`});
  const svg=w.ScratchTiming.render(mount,{cycles:3,lanes:[row],arrows:[]},visio);
  const wave=svg.querySelector('#wavelane_draw_0_0');
  const startY=negative?20:0,endY=20-startY,levelY=value==='1'?0:20;
  const styled=clockShape==='slew'||differential;
  if(styled){
   const trace=wave.querySelector('[data-clock-line="t"]').getAttribute('d');
   assert.ok(trace.startsWith(`M40 ${value==='x'?startY:levelY} `),trace);
   assert.ok(trace.endsWith(`L80 ${endY}`),trace);
   if(value!=='x'&&levelY!==startY)assert.ok(trace.startsWith(`M40 ${levelY} L${clockShape==='slew'?43:40} ${startY} `),trace);
  }else{
   assert.equal(wave.querySelector('[data-clock-edge="1"]')?.getAttribute('d'),
    value!=='x'&&levelY!==startY?`M40 ${levelY}V${startY}`:undefined);
   assert.ok([...wave.querySelectorAll('path')].some(p=>p.getAttribute('d')===`M40 ${startY}h20`));
   assert.equal(wave.querySelector('[data-clock-edge="1.5"]')?.getAttribute('d'),`M60 ${startY}V${endY}`);
  }
  if(value==='x'){
   const attr=differential?'data-diff-x-boundary':'data-clock-x-boundary';
   assert.equal(wave.querySelector(`[${attr}="before"]`)?.getAttribute('d'),
    `M34 0L40 ${differential?20:startY}M34 20L40 ${differential?0:startY}`);
   assert.equal(wave.querySelector(`[${attr}="after"]`)?.getAttribute('d'),
    `M80 ${differential?0:endY}L86 20M80 ${differential?20:endY}L86 0`);
  }else assert.equal(wave.querySelector('[data-clock-level-join]')?.getAttribute('d'),
   levelY===endY?undefined:`M80 ${endY}L${clockShape==='slew'?83:80} ${levelY}`);
 }
 if(process.env.QA_SVG)fs.writeFileSync(process.env.QA_SVG,new w.XMLSerializer().serializeToString(
  w.ScratchTiming.render(mount,{cycles:3,lanes:rows,arrows:[]})));
 console.log('PASS: 48 preview and Visio geometry cases, P/N square and sloped clocks with HIGH, LOW, X at both ends');
} finally {w.close();}
