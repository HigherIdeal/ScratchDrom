const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
(async()=>{
 const saved=[],page=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
 const clock={id:'pair',kind:'clock',start:1,len:2,phase:.125,value:'',freq:1,duty:50,edge:false,negative:false,differential:true,clockShape:'slew',slew:20,dash:'c'};
 const unknown=(id,start,len)=>({id,kind:'special',start,len,phase:0,value:'x'});
 const lanes=[{id:'ck',name:'CK_t / CK_c',blocks:[unknown('before',0,1.125),clock,unknown('after',3.125,.875)]},
  {id:'dq',name:'긴 데이터 버스 이름',blocks:[{id:'data',kind:'bus',start:0,len:4,phase:0,color:5,value:'TEST'}]}];
 const arrows=[{id:'arrow',a:{lane:'ck',time:2,offset:0},b:{lane:'dq',time:2,offset:0},style:'straight',heads:'end',label:''}];
 const project={format:'ScratchDrom',version:1,project:{name:'Test',cycles:4,lanes,arrows}};
 const startState=doc=>page.replace('</title>',()=>'</title><script id="starter-project" type="application/json">'+JSON.stringify(doc)+'</script>');
 const open=doc=>new JSDOM(startState(doc),{runScripts:'dangerously',beforeParse(w){
  w.structuredClone=structuredClone;w.Blob=Blob;w.URL.createObjectURL=b=>{saved.push(b);return 'blob:qa'};
  w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
 }}).window;
 const w=open(project),q=s=>w.document.querySelector(s);
 const isolated=open({ ...project,project:{name:'Blank',cycles:4,lanes:[{id:'empty',name:'Empty',blocks:[]}],arrows:[]}});
 const mount=isolated.document.body.appendChild(isolated.document.createElement('div'));
 for(const clockShape of ['square','slew'])for(const negative of [false,true]){
  const cloned=structuredClone(project.project);
  Object.assign(cloned.lanes[0].blocks[1],{clockShape,negative});
  const svg=isolated.ScratchTiming.render(mount,cloned),lane=svg.querySelector('#wavelane_draw_0_0');
  const [t,c]=lane.querySelectorAll('[data-clock-line]');
  assert.ok(t.getAttribute('d').startsWith('M45 '+(negative?20:0)+' '));
  assert.ok(c.getAttribute('d').startsWith('M45 '+(negative?0:20)+' '));
  assert.ok([...lane.querySelectorAll('use')].filter(el=>el.getAttribute('xlink:href')==='#xxx').length>=2);
  assert.equal(lane.querySelector('[data-diff-x-boundary="before"]').getAttribute('d'),'M39 0L45 20M39 20L45 0');
  assert.equal(lane.querySelector('[data-diff-x-boundary="after"]').getAttribute('d'),'M125 0L131 20M125 20L131 0');
  assert.equal([...lane.querySelectorAll('use')].some(el=>/^#[01]mx$/.test(el.getAttribute('xlink:href'))),false);
 }
 const snug=structuredClone(project.project);
 snug.lanes[0].blocks=[{...clock,id:'one',start:0,len:1,phase:0},unknown('short',1,.125),
   {...clock,id:'two',start:1.125,len:1,phase:0}];
 const snugSVG=isolated.ScratchTiming.render(mount,snug);
 assert.deepEqual([...snugSVG.querySelectorAll('[data-diff-x-boundary]')].map(x=>x.getAttribute('d')),
   ['M40 0L42.5 20M40 20L42.5 0','M42.5 0L45 20M42.5 20L45 0','M85 0L91 20M85 20L91 0']);
 const points=d=>{
  const values=d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  return values.flatMap((x,i)=>i%2?[]:[[x,values[i+1]]]);
 };
 for(const negative of [false,true]){
  const candidate=structuredClone(project.project);
  candidate.lanes[0].blocks=[{...clock,start:0,phase:0,len:4,dash:undefined,negative}];
  const draw=()=>isolated.ScratchTiming.render(mount,candidate);
  let svg=draw();
  assert.equal(svg.querySelectorAll('[data-diff-edge]').length,0);
  assert.equal(svg.querySelector('[data-clock-line=t]').style.strokeDasharray,'');
  assert.equal(svg.querySelector('[data-clock-line=c]').style.strokeDasharray,'4 3');
  Object.assign(candidate.lanes[0].blocks[0],{edge:true,dash:'none'});
  svg=draw();
  assert.equal(svg.querySelector('[data-clock-line=c]').style.strokeDasharray,'');
  const trace=points(svg.querySelector('[data-clock-line=t]').getAttribute('d')),marks=[...svg.querySelectorAll('[data-diff-edge]')];
  assert.equal(marks.length,4);
  for(const marker of marks){
   assert.equal(marker.getAttribute('data-diff-edge'),negative?'fall':'rise');
   const [a,tip,c]=points(marker.getAttribute('d')),mid=[(a[0]+c[0])/2,(a[1]+c[1])/2];
   assert.ok(tip[0]>mid[0]);
   assert.equal(Math.sign(tip[1]-mid[1]),negative?1:-1);
   assert.ok(trace.slice(1).some(([x1,y1],i)=>{
    const [x0,y0]=trace[i];
    return tip[0]>=x0&&tip[0]<=x1&&[tip,mid].every(([x,y])=>Math.abs((x-x0)*(y1-y0)-(y-y0)*(x1-x0))<1e-4);
   }));
  }
 }
 isolated.close();
 const preview=()=>q('#WaveDrom_Display_0 svg'),oldHeight=+preview().getAttribute('height');
 const defaultPt=q('#wavelane_1_0 > text').style.fontSize;
 assert.equal(q('[data-diff-label="t"]').style.fontSize,defaultPt);
 assert.equal(q('[data-diff-label="c"]').style.fontSize,defaultPt);
 const oldGrid=+preview().querySelector('#gmarks_0 line').getAttribute('y2');
 const edit=(id,val)=>{const el=q('#'+id);el.value=val;el.dispatchEvent(new w.Event('change',{bubbles:true}));};
 edit('signal-font-pt','18');edit('signal-gap-pt','15');
 const svg=preview(),lane0=q('#wavelane_0_0'),lane1=q('#wavelane_1_0');
 const coord=lane=>Number(lane.getAttribute('transform').match(/,([\d.]+)/)[1]);
 assert.equal(svg.getAttribute('data-reference-step'),'40');
 assert.equal(q('#wavelane_1_0 > text').style.fontSize,'18pt');
 assert.equal(q('[data-diff-label="t"]').style.fontSize,'18pt');
 assert.equal(q('[data-diff-label="c"]').style.fontSize,'18pt');
 const pitch=coord(lane1)-coord(lane0);
 assert.equal(pitch,57.5); // half of 51px differential row + 20px gap + half of 24px single-label row
 const newGrid=+svg.querySelector('#gmarks_0 line').getAttribute('y2');
 assert.equal(newGrid,115);
 assert.ok(Math.abs(+svg.getAttribute('height')-(oldHeight+newGrid-oldGrid))<.001);
 assert.match(q('#WaveDrom_Display_0 [data-annotations="front"] path').getAttribute('d'),new RegExp(String(coord(lane1)+10)));
 q('[data-export="svg"]').click();assert.match(await saved.at(-1).text(),/font-size:\s*18pt/);
 q('#save').click(); const p=JSON.parse(await saved.at(-1).text());
 assert.deepEqual(p.project.display,{fontPt:18,gapPt:15});
 const re=open(p);assert.equal(re.document.querySelector('#signal-font-pt').value,'18');
 assert.equal(re.document.querySelector('#signal-gap-pt').value,'15');
 re.close();
 if(process.env.QA_SVG)fs.writeFileSync(process.env.QA_SVG,
   new w.XMLSerializer().serializeToString(svg));
 q('#reset-display').click();assert.equal(+preview().getAttribute('height'),oldHeight);
 w.close();console.log('Differential X boundaries, adjustable label/spacing, arrow alignment, SVG and project round trip pass.');
})().catch(e=>{console.error(e);process.exitCode=1});
