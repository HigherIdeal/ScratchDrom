'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const project={name:'Axis',cycles:8,arrows:[],lanes:['a','b'].map(id=>({id,name:id,gapAfterPt:10,
 blocks:[{id:id+'s',kind:'signal',value:'1',phase:0,start:0,len:8}]}))};
const html=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const seed={format:'ScratchDrom',version:1,project};
const files=[];
const w=new JSDOM(html.replace('</title>','</title><script type="application/json" id="starter-project">'+JSON.stringify(seed)+'</script>'),{
 url:'https://example.test',runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.Blob=Blob;
  w.URL.createObjectURL=b=>{files.push(b);return 'blob:ok';};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};}
}).window;
const d=w.document,q=s=>d.querySelector(s), board=q('#board'), px=parseFloat(board.style.getPropertyValue('--major'));
const input=(k,v)=>{
 const node=q('[data-opt='+k+']');
 node.value=v;node.dispatchEvent(new w.Event('input',{bubbles:true}));
};
const pointer=(type,x,y,altKey=false)=>q('[data-row-track="0"]').dispatchEvent(new w.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,altKey}));
const pathOf=node=>node.querySelector('path[stroke]:not([stroke=transparent])').getAttribute('d');
const shape=()=>[...d.querySelectorAll('#WaveDrom_Display_0 [data-kind=arrow]')].at(-1);
const send=(target,type,x,y,altKey=false)=>target.dispatchEvent(new w.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,altKey}));
function draw(style,{x,y,alt=false,free=false}){
 q('[data-tool=arrow]').click();input('style',style);input('magnet',free?'free':'snap');
 q('#place-mode').click();pointer('pointerdown',1.5*px,40);pointer('pointermove',x,y,alt);
 const ghost=q('#notes [data-kind=arrow]:not([data-item])');
 assert.ok(ghost);
 pointer('pointerdown',x,y,alt);
 return pathOf(shape()).match(/[+-]?\d+(?:\.\d+)?/g).map(Number);
}
(async()=>{try{
 const slight=draw('straight',{x:3.25*px,y:48});
 assert.equal(slight[1],slight[3]);
 const diagonal=draw('straight',{x:3.25*px,y:71});assert.notEqual(diagonal[1],diagonal[3]);
 const horizontal=draw('measure',{x:3.25*px,y:76});
 assert.equal(horizontal[1],horizontal[3]);
 assert.equal(shape().querySelectorAll('[data-arrowhead]').length,2);
 const vertical=draw('measure',{x:1.56*px,y:82});
 assert.equal(vertical[0],vertical[2]);
 assert.equal(shape().querySelector('[data-arrow-caption]'),null);
 // Select a measured arrow, then drag the white label without moving the line.
 const measured=[...d.querySelectorAll('#notes [data-kind=arrow]')][2];
 const rect=measured.querySelector('[data-measure-label-bg]');
 assert.equal(rect.getAttribute('fill'),'#ffffff');
 const center=n=>[+n.getAttribute('x')+(+n.getAttribute('width'))/2,+n.getAttribute('y')+(+n.getAttribute('height'))/2];
 const [cx,cy]=center(rect),coords=pathOf(measured).match(/[+-]?\d+(?:\.\d+)?/g).map(Number);
 assert.deepEqual([cx,cy],[(coords[0]+coords[2])/2,(coords[1]+coords[3])/2]);
 const id=measured.dataset.item, byId=()=>q('#notes [data-kind=arrow][data-item="'+id+'"]');
 send(rect,'pointerdown',cx,cy);send(board,'pointermove',cx+px/2,cy-12);send(board,'pointerup',cx+px/2,cy-12);
 let box=byId().querySelector('[data-measure-label-bg]');
 assert.ok(Math.abs(center(box)[0]-cx-px/2)<.01);
 assert.ok(Math.abs(center(box)[1]-cy+12)<.01);
 assert.equal(pathOf(byId()),pathOf(measured));
 q('#save').click();const saved=await files.at(-1).text();
 const restored=new JSDOM(html.replace('</title>','</title><script type="application/json" id="starter-project">'+saved+'</script>'),{url:'https://test.invalid',runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;}}).window;
 try{assert.deepEqual(center(restored.document.querySelector('#notes [data-item="'+id+'"] [data-measure-label-bg]')),center(box));}finally{restored.close();}
 // Pull only the end grip; use Alt to drop freely, leaving the start untouched.
 let grip=q('[data-arrow-end=b]');assert.ok(grip);
 send(grip,'pointerdown',+grip.getAttribute('cx'),+grip.getAttribute('cy'));send(board,'pointermove',4*px,64,true);send(board,'pointerup',4*px,64,true);
 const resized=pathOf(byId()).match(/[+-]?\d+(?:\.\d+)?/g).map(Number);
 assert.deepEqual(resized.slice(0,2),coords.slice(0,2));
 assert.equal(resized[2],4*px);assert.notEqual(resized[3],coords[3]);
 q('#undo').click();assert.equal(pathOf(byId()),pathOf(measured));
 q('#redo').click();assert.equal(pathOf(byId()).match(/[+-]?\d+(?:\.\d+)?/g).map(Number)[2],4*px);
 // Reattach a regular arrow tip to an actual block anchor.
 const regular=q('#notes [data-kind=arrow]');
 send(regular.querySelector('path'), 'pointerdown',2*px,40);send(board,'pointerup',2*px,40);
 grip=q('[data-arrow-end=b]');
 send(grip,'pointerdown',+grip.getAttribute('cx'),+grip.getAttribute('cy'));
 const r=+q('#notes [data-arrow-end=a]').getAttribute('cy');
 send(board,'pointermove',0,r);send(board,'pointerup',0,r);
 assert.equal(q('[data-arrow-end=b]').getAttribute('data-attached'),'true');
 const alt=draw('measure',{x:3.25*px,y:73,alt:true});
 assert.notEqual(alt[0],alt[2]);assert.notEqual(alt[1],alt[3]);
 const free=draw('straight',{x:3.25*px,y:48,free:true});assert.notEqual(free[1],free[3]);

 // DOM-only transport check: substitute identity geometry, as all generated marks
 // are in a common coordinate frame for this fixture. Windows CI uses Electron's real SVG DOM.
 const proto=w.SVGElement.prototype,I={inverse(){return this;},multiply(){return this;}};
 proto.getScreenCTM=()=>I;proto.getBBox=function(){return {x:+this.getAttribute('x')-6,y:+this.getAttribute('y')-6,width:12,height:12}};
 w.DOMPoint=class {constructor(x,y){Object.assign(this,{x,y});}matrixTransform(){return this;}};
 const css=(v,fallback)=>v?.startsWith('#')?'rgb('+v.slice(1).match(/../g).map(v=>parseInt(v,16)).join(', ')+')':v||fallback;
 w.getComputedStyle=n=>({fill:css(n.getAttribute('fill'),'none'),stroke:css(n.getAttribute('stroke'),'none'),
  strokeWidth:n.getAttribute('stroke-width')||1,strokeDasharray:n.getAttribute('stroke-dasharray')||'none',fontSize:'11',fontWeight:'400'});
 const ns='http://www.w3.org/2000/svg',svg=d.createElementNS(ns,'svg');
 svg.setAttribute('width',400);svg.setAttribute('height',400);
 const styles=['straight','curve','curveEnd','curveStart','freeCurve','elbow','elbowStart','step','measure'];
 const heads=['start','end','both','none'];
 const state={lanes:[],arrows:styles.flatMap((style,i)=>heads.map((head,j)=>({id:style+'-'+head,
   style,heads:head,lineStyle:i%2?'dotted':'dashed',a:{lane:0,time:j%2?3:1},b:{lane:style==='measure'&&j%2?0:1,time:j%2?1:3},
   startLabel:'S',endLabel:'E',label:'Caption',bend:-.3})))};
 w.ScratchNotes.draw(svg,state,{x:t=>t*40,y:l=>30+l*50,rowHeight:30},{preview:true,visio:true});
 assert.equal(svg.querySelectorAll('[data-visio-arrow]').length,36);
 assert.equal(svg.querySelectorAll('[data-arrowhead]').length,0);
 const bytes=w.ScratchVisio.export(svg,state), matches=[...Buffer.from(bytes).toString('utf8').matchAll(/<\?xml[^<]+<PageContents[\s\S]+?<\/PageContents>/g)];
 assert.equal(matches.length,1);
 const page=new w.DOMParser().parseFromString(matches[0][0],'application/xml');
 const cell=(n,key)=>n.querySelector(':scope > Cell[N="'+key+'"]');
 for(const style of styles)for(const head of heads){
  const group=page.querySelector('[NameU="Arrow '+style+'-'+head+'"]');
  const shaft=group.querySelector('[NameU="Arrow shaft"]');
  assert.equal(cell(shaft,'BeginArrow').getAttribute('V'),['start','both'].includes(head)?'13':'0');
  assert.equal(cell(shaft,'EndArrow').getAttribute('V'),['end','both'].includes(head)?'13':'0');
  assert.equal(cell(shaft,'EndArrowSize').getAttribute('V'),'0');
  assert.equal(cell(shaft,'FillPattern').getAttribute('V'),'0');
  assert.ok(cell(shaft,'BeginX')&&cell(shaft,'EndY'));
  // The native 1-D endpoints must follow the containing group when resized.
  const parent='Sheet.'+group.getAttribute('ID')+'!';
  for(const key of ['BeginX','BeginY','EndX','EndY']){
   const c=cell(shaft,key);
   if(+c.getAttribute('V'))assert.ok(c.getAttribute('F')?.startsWith(parent+(key.endsWith('X')?'Width':'Height')+'*'));
  }
  assert.deepEqual([...group.querySelectorAll('Text')].map(n=>n.textContent).sort(),['Caption','E','S']);
  if(style==='measure')assert.equal(cell(group.querySelector('[NameU="Measure label"]'),'FillForegnd').getAttribute('V'),'#ffffff');
  assert.equal(group.querySelectorAll('[NameU="Measure tick"]').length,style==='measure'?2:0);
  for(const tick of group.querySelectorAll('[NameU="Measure tick"]')){
   assert.equal(cell(tick,'LinePattern').getAttribute('V'),'1');
   assert.equal(cell(tick,'EndArrow').getAttribute('V'),'0');
  }
 }
 // Real exporter path: a leaf bus with its own caption and a multi-paint
 // clock group. Test the ShapeSheet equations at 2x width and 3x height.
 const fixture=d.createElementNS(ns,'svg');
 fixture.setAttribute('width',400);fixture.setAttribute('height',400);
 fixture.innerHTML='<g data-item="bus"><rect x="20" y="20" width="80" height="20" fill="#ffffb4" stroke="#000000"/><text x="60" y="30" fill="#000000">BUS</text></g>'+
 '<g data-item="clk"><path d="M20 80V60H60V80H100" stroke="#000000" fill="none"/><path d="M20 60V80H60V60H100" stroke="#000000" stroke-dasharray="2" fill="none"/></g>';
 const fixtureState={lanes:[{blocks:[{id:'bus',kind:'bus',color:3},{id:'clk',kind:'clock'}]}],arrows:[]};
 const output=Buffer.from(w.ScratchVisio.export(fixture,fixtureState)).toString('utf8').match(/<PageContents[\s\S]+?<\/PageContents>/)[0];
 const doc=new w.DOMParser().parseFromString(output,'application/xml');
 const bus=doc.querySelector('[NameU="bus bus"]'),clock=doc.querySelector('[NameU="clock clk"]');
 assert.equal(bus.getAttribute('Type'),'Shape');assert.equal(clock.getAttribute('Type'),'Group');
 const val=(shape,name)=>+cell(shape,name).getAttribute('V');
 const scaled=(c,base,factor)=>{
  const formula=c.getAttribute('F'),value=+c.getAttribute('V');
  if(!value)return;
  assert.ok(formula, c.outerHTML);
  const [ref,k]=formula.split('*');
  assert.ok(ref,formula);
  assert.ok(Math.abs(base*Number(k)-value)<0.00001,formula);
  assert.ok(Math.abs(base*factor*Number(k)-value*factor)<0.00003,formula);
 };
 for(const parent of [bus,clock]){
  for(const axis of ['X','Y']){
   const dim=axis==='X'?'Width':'Height',factor=axis==='X'?2:3;
   scaled(cell(parent,'LocPin'+axis),val(parent,dim),factor);
   for(const child of [parent,...parent.querySelectorAll('Shape')]){
    if(child!==parent){
     for(const key of ['Pin'+axis,dim]){
      const c=cell(child,key);if(+c.getAttribute('V'))assert.ok(c.getAttribute('F').startsWith('Sheet.'+parent.getAttribute('ID')+'!'+dim+'*'));
      scaled(c,val(parent,dim),factor);
     }
    }
    for(const c of child.querySelectorAll(':scope > Section[N="Geometry"] > Row > Cell[N="'+axis+'"]')){
     if(+c.getAttribute('V'))assert.ok(c.getAttribute('F').startsWith(dim+'*'));
     scaled(c,val(child,dim),factor);
    }
   }
   if(parent===bus){
    scaled(cell(bus,'TxtPin'+axis),val(bus,dim),factor);
    scaled(cell(bus,'Txt'+dim),val(bus,dim),factor);
   }
  }
 }
 console.log('PASS: native bus and grouped clock resize coordinates, pins and caption proportions.');
 console.log('PASS: label drag/reopen, tip resize/relink/undo, pointer axis snap and Alt/free bypass; nine styles × four native end choices, editable labels, and solid measure ticks.');
}finally{w.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
