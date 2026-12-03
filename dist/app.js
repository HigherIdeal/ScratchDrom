const timing=globalThis.ScratchTiming;
const TYPES={
  high:{label:'High',wave:'1',symbol:'1',color:'#ef476f'},low:{label:'Low',wave:'0',symbol:'0',color:'#3b82f6'},
  pulse:{label:'P-Clock',wave:'p',symbol:'⌁',color:'#8b5cf6'},negclock:{label:'N-Clock',wave:'n',symbol:'⌄',color:'#7c3aed'},
  data:{label:'Data',wave:'=',symbol:'D',color:'#f59e0b',hasData:true},unknown:{label:'Unknown',wave:'x',symbol:'X',color:'#64748b'},
  highz:{label:'High-Z',wave:'z',symbol:'Z',color:'#10b981'},gap:{label:'Gap',wave:'|',symbol:'⋮',color:'#94a3b8'}
};
const initial=[
  {name:'clk',blocks:[['pulse',0,2,''],['pulse',2,2,''],['pulse',4,2,''],['pulse',6,2,''],['pulse',8,2,''],['pulse',10,2,'']]},
  {name:'data',blocks:[['unknown',0,1,''],['data',1,3,'A'],['data',4,3,'B'],['highz',7,2,''],['data',9,3,'C']]},
  {name:'enable',blocks:[['low',0,2,''],['high',2,7,''],['low',9,3,'']]}
];
const MIN_CYCLES=4;
// Fill values follow the bundled WaveDrom default skin; use darker ink for editor labels.
const DATA_COLORS={
  '=':['기본','#475569','#ffffff'],'2':['흰색','#475569','#ffffff'],'3':['노랑','#854d0e','#ffffb4'],
  '4':['주황','#9a3412','#ffe0b9'],'5':['파랑','#1e40af','#b9e0ff'],'6':['하늘','#155e75','#ccfdfe'],
  '7':['초록','#166534','#cdfdc5'],'8':['보라','#6b21a8','#f0c1fb'],'9':['분홍','#9f1239','#f5c2c0']
};
const EDGE_STYLES={
  straight:['직선','-','->','<->'],curve:['곡선','~','~>','<~>'],
  enter:['앞이 직선','-~','-~>','<-~>'],exit:['뒤가 직선','~-','~->',null],
  horizontal:['가로 → 세로','-|','-|>','<-|>'],vertical:['세로 → 가로','|-','|->',null],
  step:['가로 → 세로 → 가로','-|-','-|->','<-|->']
};
let snap=1,exampleNote='';
let dataColor='=',arrowStyle='curve',arrowHeads='end',selection=null,clipboard=null,gridCols=32,gridRows=16;
let signals=structuredClone(initial),arrows=[],cycleCount=12,selected='high',selectedBlock=null,selectedArrow=null,arrowMode=false,drawingArrow=null,zoom=1,dragged=null,json='',history=[],historyIndex=0,diagramWindow=null,outputFrame=0;
const $=s=>document.querySelector(s),rows=$('#rows'),palette=$('#palette'),timeline=$('#timeline'),wrap=$('.timeline-wrap');
$('#dataColor').innerHTML=['=','2','3','4','5','6','7','8','9'].map(key=>`<option value="${key}">${DATA_COLORS[key][0]} (${key})</option>`).join('');
$('#arrowStyle').innerHTML=Object.entries(EDGE_STYLES).map(([key,[name]])=>`<option value="${key}">${name}</option>`).join('');
function edgeToken(arrow){const shapes=EDGE_STYLES[arrow.style]||EDGE_STYLES.curve;return shapes[arrow.heads==='none'?1:arrow.heads==='both'?3:2]||shapes[2]}
function syncTools(){
  const style=selectedArrow?.style||arrowStyle,heads=selectedArrow?.heads||arrowHeads;
  $('#arrowStyle').value=style;
  $('#arrowHeads').querySelector('option[value="both"]').disabled=!EDGE_STYLES[style][3];
  $('#arrowHeads').value=heads;
  $('#timingBtn').disabled=!selectedBlock;
  $('#arrowOptions').hidden=!arrowMode&&!selectedArrow;
  const color=selectedBlock?.[0]==='data'?(selectedBlock[4]||'='):dataColor;
  $('#dataColor').value=color;
  $('#dataSwatch').style.backgroundColor=DATA_COLORS[color][2];
  const summary=$('#selectionSummary');
  summary.textContent=selectedBlock?`${selectedBlock[3]||TYPES[selectedBlock[0]].label} · ${selectedBlock[1]}–${selectedBlock[1]+selectedBlock[2]} T`:selectedArrow?'화살표 선택됨':selection?`${selection.left}–${selection.right} T 선택됨 · Ctrl+C / V · Delete`:arrowMode?'시작점에서 끝점으로 드래그':'블록을 선택해 타이밍 편집';
  summary.title=summary.textContent;
}
function changeArrowStyle(){
  arrowStyle=$('#arrowStyle').value;
  arrowHeads=$('#arrowHeads').value;
  if(arrowHeads==='both'&&!EDGE_STYLES[arrowStyle][3])arrowHeads='end';
  if(selectedArrow){Object.assign(selectedArrow,{style:arrowStyle,heads:arrowHeads});commit();render()}
  else syncTools();
}
$('#arrowStyle').onchange=$('#arrowHeads').onchange=changeArrowStyle;
$('#dataColor').onchange=e=>{dataColor=e.target.value;if(selectedBlock?.[0]==='data'){selectedBlock[4]=dataColor;commit();render()}else syncTools()};
history=[snapshot()];

const paletteShapes={high:'M1 4H23',low:'M1 11H23',pulse:'M1 11H5V3H13V11H18V3H23',negclock:'M1 3H5V11H13V3H18V11H23',data:'M1 7L5 3H19L23 7L19 11H5Z',highz:'M1 7H23',unknown:'M2 3L22 11M2 11L22 3',gap:'M8 13L11 1M13 13L16 1'};
Object.entries(TYPES).forEach(([key,t])=>{const b=document.createElement('button');b.className='palette-item'+(key===selected?' active':'');b.draggable=true;b.dataset.type=key;b.style.setProperty('--block',t.color);b.innerHTML=`<b><svg viewBox="0 0 24 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paletteShapes[key]}"></path></svg></b><span>${t.label}</span>`;b.onclick=()=>select(key);b.ondragstart=e=>e.dataTransfer.setData('type',key);palette.append(b)});
function select(type){selected=type;document.querySelectorAll('.palette-item').forEach(x=>x.classList.toggle('active',x.dataset.type===type))}
function contentCycles(){return Math.max(1,...signals.flatMap(s=>s.blocks.map(b=>b[1]+b[2])),...arrows.flatMap(a=>[Math.floor(a.from[1])+1,Math.floor(a.to[1])+1]))}
function cycles(){return Math.ceil(Math.max(MIN_CYCLES,cycleCount,contentCycles()))}
function quantize(n,step){return Math.round(n/step)*step}
function resizeBlock(start,duration,delta,edge,step=72*zoom,unit=1){const shift=quantize(delta/step,unit),minimum=Math.min(duration,unit);if(edge==='right')return[start,Math.max(minimum,duration+shift)];const clipped=Math.max(-start,Math.min(duration-minimum,shift));return[start+clipped,duration-clipped]}
function resizeDuration(base,delta,step=72*zoom){return resizeBlock(0,base,delta,'right',step)[1]}
function expandedCycleCount(count,cycle){return cycle>=count-1?cycle+2:count}
function placeBlock(blocks,block,start,duration=block[2]){start=Math.max(0,quantize(start,1/8));duration=Math.max(1/8,quantize(duration,1/8));const end=start+duration,next=[];for(const old of blocks){if(old===block)continue;const [type,oldStart,oldDuration]=old,oldEnd=oldStart+oldDuration;if(oldEnd<=start||oldStart>=end){next.push(old);continue}if(oldStart<start)next.push(cutBlock(old,oldStart,start));if(oldEnd>end){const tail=cutBlock(old,end,oldEnd);if(oldStart<start&&!TYPES[type].hasData)tail[3]='';next.push(tail)}}block[1]=start;block[2]=duration;next.push(block);next.sort((a,b)=>a[1]-b[1]);blocks.splice(0,blocks.length,...next);return block}
function snapshot(){return JSON.stringify({signals,arrows,cycleCount,snap,exampleNote})}
function commit(){cycleCount=cycles();const state=snapshot();if(history[historyIndex]===state)return;history=history.slice(0,historyIndex+1);history.push(state);historyIndex++;historyButtons()}
function historyButtons(){$('#undoBtn').disabled=historyIndex===0;$('#redoBtn').disabled=historyIndex===history.length-1}
function restore(index){historyIndex=index;({signals,arrows,cycleCount,snap,exampleNote}=JSON.parse(history[index]));selectedBlock=null;selectedArrow=null;selection=null;render()}
function undo(){if(historyIndex>0)restore(historyIndex-1)}
function redo(){if(historyIndex<history.length-1)restore(historyIndex+1)}
function clearAll(){exampleNote='';signals=[{name:'signal_1',blocks:[]}];arrows=[];cycleCount=MIN_CYCLES;selectedBlock=null;selectedArrow=null;selection=null;commit();render()}
function restoreExample(kind='basic'){
  const ddr=kind==='read'||kind==='write',write=kind==='write';
  signals=ddr?timing.ddrExample(write):structuredClone(initial);
  arrows=[];cycleCount=ddr?9:12;snap=ddr ? .25 : 1;
  exampleNote=ddr?(write?'DDR4 WRITE · DQS 상승·하강 에지가 각 DQ 구간 중앙 (¼ T 지연)':'DDR4 READ · DQS 상승·하강 에지가 각 DQ 구간 경계')+' · BL8 개념도 (명령 지연 및 프리/포스트앰블 길이 단순화)':'';
  selectedBlock=null;selectedArrow=null;selection=null;commit();render();
}
function addCycle(){cycleCount=cycles()+1;commit();render()}
function removeCycle(){cycleCount=Math.max(MIN_CYCLES,Math.ceil(contentCycles()),cycles()-1);commit();render()}
function emptyDiagram(){return!arrows.length&&!signals.some(s=>s.blocks.length)}
function removeBlock(block){for(const signal of signals){const i=signal.blocks.indexOf(block);if(i>=0){signal.blocks.splice(i,1);if(emptyDiagram())cycleCount=MIN_CYCLES;selectedBlock=null;commit();render();return true}}return false}
function removeArrow(arrow){const i=arrows.indexOf(arrow);if(i<0)return false;arrows.splice(i,1);if(emptyDiagram())cycleCount=MIN_CYCLES;selectedArrow=null;commit();render();return true}
function cellSize(){return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell'))||72}
function labelSize(){return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--label'))||160}
function layout(){
  gridCols=Math.max(gridCols,cycles()+8);gridRows=Math.max(gridRows,signals.length+8);
  rows.style.width=timeline.style.width=`calc(var(--label) + var(--cell)*${gridCols})`;
  wrap.style.setProperty('--grid-height',`calc(var(--tick) + var(--row)*${signals.length+1} + 8px)`);
  const blank=rows.querySelector('.blank-track');
  if(blank)blank.style.height=`calc(var(--row) * ${gridRows-signals.length})`;
  renderTicks();
}
function renderTicks(){
  const first=Math.max(0,Math.floor((wrap.scrollLeft||0)/cellSize())-1);
  const count=Math.min(gridCols-first,Math.ceil((wrap.clientWidth||900)/cellSize())+3);
  timeline.innerHTML='<span class="tick tick-corner">신호 / T</span>'+Array.from({length:count},(_,i)=>`<span class="tick cycle-tick ${(first+i)%5===0?'major':''}" style="--col:${first+i}">${first+i}</span>`).join('');
}
wrap.onscroll=()=>{
  let extended=false;
  if(wrap.scrollLeft+wrap.clientWidth>=wrap.scrollWidth-6*cellSize()){gridCols+=32;extended=true}
  if(wrap.scrollTop+wrap.clientHeight>=wrap.scrollHeight-250){gridRows+=16;extended=true}
  if(extended)layout();else renderTicks();
};
function gridPoint(e){
  const box=rows.getBoundingClientRect(),height=rows.querySelector('.signal-row')?.getBoundingClientRect().height||84;
  return [Math.max(0,Math.min(gridRows-1,Math.floor((e.clientY-box.top)/height))),Math.max(0,Math.min(gridCols-snap,Math.floor((e.clientX-box.left-labelSize())/cellSize()/snap)*snap))];
}
function rangeBetween(a,b){return {top:Math.min(a[0],b[0]),bottom:Math.max(a[0],b[0])+1,left:Math.min(a[1],b[1]),right:Math.max(a[1],b[1])+snap}}
function renderSelection(){
  rows.querySelector('.range-selection')?.remove();
  if(!selection)return;
  const {top,bottom,left,right}=selection,box=document.createElement('div');
  box.className='range-selection';
  box.style.cssText=`--top:${top};--bottom:${bottom};--left:${left};--right:${right}`;
  rows.append(box);
}
function startSelection(e){
  if(e.button!==0||e.target!==e.currentTarget)return;
  e.preventDefault();wrap.focus({preventScroll:true});selectedBlock=null;selectedArrow=null;
  const anchor=gridPoint(e),pointer=e.pointerId;
  const update=point=>{selection=rangeBetween(anchor,point);renderSelection();syncTools()};
  document.querySelectorAll('.wave-block.selected').forEach(el=>el.classList.remove('selected'));
  syncTools();renderArrows();update(anchor);
  let last=e;
  const move=ev=>{if(ev.pointerId===pointer){last=ev;update(gridPoint(ev))}};
  const scroll=setInterval(()=>{
    const box=wrap.getBoundingClientRect(),dx=last.clientX>box.right-22?24:last.clientX<box.left+labelSize()+12?-24:0,dy=last.clientY>box.bottom-22?22:last.clientY<box.top+45?-22:0;
    if(dx||dy){wrap.scrollBy(dx,dy);update(gridPoint(last))}
  },45);
  const end=ev=>{if(ev.pointerId!==pointer)return;clearInterval(scroll);window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end)};
  window.addEventListener('pointermove',move);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
}
function cutBlock(block,left,right){
  const lo=Math.max(left,block[1]),hi=Math.min(right,block[1]+block[2]);
  if(lo>=hi)return null;
  const result=[block[0],lo,hi-lo,...block.slice(3)];
  timing.rephase(result,lo-block[1]);
  return result;
}
function rangeContains({top,bottom,left,right},[row,col]){return row>=top&&row<bottom&&col>=left&&col<right}
function edgeInRange(arrow,range){return rangeContains(range,arrow.from)&&rangeContains(range,arrow.to)}
function copyRange(lanes,items,range){
  const {top,bottom,left,right}=range;
  const blockRows=[];
  for(let row=top;row<Math.min(bottom,lanes.length);row++){
    for(const block of lanes[row].blocks){const copy=cutBlock(block,left,right);if(copy){copy[1]-=left;blockRows.push([row-top,copy])}}
  }
  const relative=([row,col])=>[row-top,col-left];
  const edges=items.filter(a=>edgeInRange(a,range)).map(a=>({...a,from:relative(a.from),to:relative(a.to)}));
  return {blockRows,edges,width:right-left,height:bottom-top};
}
function deleteRange(lanes,items,range){
  const {top,bottom,left,right}=range;
  let changed=false;
  for(let row=top;row<Math.min(bottom,lanes.length);row++){
    lanes[row].blocks=lanes[row].blocks.flatMap(block=>{
      const [type,start,duration]=block,end=start+duration;
      if(end<=left||start>=right)return [block];
      changed=true;
      const before=cutBlock(block,start,left),after=cutBlock(block,right,end);
      if(before&&after&&!TYPES[type].hasData)after[3]='';
      return [before,after].filter(Boolean);
    });
  }
  for(let i=items.length-1;i>=0;i--){
    if(edgeInRange(items[i],range)){items.splice(i,1);changed=true}
  }
  return changed;
}
function deleteSelection(){
  if(!deleteRange(signals,arrows,selection))return;
  if(emptyDiagram())cycleCount=MIN_CYCLES;
  commit();render();
}
function ensureSignal(lanes,row){while(lanes.length<=row)lanes.push({name:`signal_${lanes.length+1}`,blocks:[]});return lanes[row]}
function pasteRange(lanes,items,clip,top,left){
  // Empty cells are transparent; paste only the waveform blocks and enclosed edges.
  for(const [row,block] of clip.blockRows){const copy=[...block];placeBlock(ensureSignal(lanes,top+row).blocks,copy,left+block[1])}
  for(const arrow of clip.edges){
    const from=[top+arrow.from[0],left+arrow.from[1]],to=[top+arrow.to[0],left+arrow.to[1]];
    if(items.some(a=>a.from[0]===from[0]&&a.from[1]===from[1]&&a.to[0]===to[0]&&a.to[1]===to[1]&&edgeToken(a)===edgeToken(arrow)&&a.label===arrow.label))continue;
    ensureSignal(lanes,Math.max(from[0],to[0]));items.push({...arrow,from,to});
  }
}
function copySelection(){
  let range=selection;
  if(selectedBlock){
    const row=signals.findIndex(s=>s.blocks.includes(selectedBlock));
    if(row>=0)range={top:row,bottom:row+1,left:selectedBlock[1],right:selectedBlock[1]+selectedBlock[2]};
  }
  if(!range)return false;
  const clip=copyRange(signals,arrows,range);
  if(!clip.blockRows.length&&!clip.edges.length){showToast('복사할 블록이나 연결선이 없습니다');return true}
  clipboard=clip;showToast('선택 영역 복사됨');return true;
}
function pasteSelection(){
  if(!clipboard)return false;
  const anchor=selection||(selectedBlock&&{top:signals.findIndex(s=>s.blocks.includes(selectedBlock)),left:selectedBlock[1]});
  if(!anchor||anchor.top<0)return false;
  const {top,left}=anchor;selectedBlock=null;selectedArrow=null;
  pasteRange(signals,arrows,clipboard,top,left);
  selection={top,left,bottom:top+clipboard.height,right:left+clipboard.width};
  gridRows=Math.max(gridRows,selection.bottom+2);gridCols=Math.max(gridCols,Math.ceil(selection.right+2));
  commit();render();showToast('선택 영역 붙여넣음');return true;
}
function blockLabel(block){const t=TYPES[block[0]],text=block[3];if(timing.isClock(block[0])&&block[5]&&!text){const c=timing.settings(block);return `${c.marker?t.wave.toUpperCase():t.wave} · ${frequencyLabel(1/c.divide)}×`}return text||`${t.label}${block[2]!==1?` · ${block[2]} T`:''}`}
function markSelected(el,block){selectedBlock=block;selectedArrow=null;selection=null;renderSelection();syncTools();renderArrows();document.querySelectorAll('.wave-block').forEach(x=>x.classList.remove('selected'));el.classList.add('selected')}
function beginEdit(el,block){if(el.querySelector('.block-edit'))return;markSelected(el,block);const label=el.querySelector('.block-label'),input=document.createElement('input');input.className='block-edit';input.value=block[3]||'';input.setAttribute('aria-label','블록 텍스트');label.replaceWith(input);el.draggable=false;let cancelled=false;input.onkeydown=e=>{if(e.key==='Enter')input.blur();if(e.key==='Escape'){cancelled=true;input.blur()}};input.onblur=()=>{el.draggable=true;if(!cancelled){block[3]=input.value.trim();commit()}render()};input.focus();input.select()}
function updateDiscard(e){if(!dragged||(!e.clientX&&!e.clientY))return;const area=$('.timeline-wrap').getBoundingClientRect(),box=dragged.el.getBoundingClientRect(),left=e.clientX-dragged.offsetX,top=e.clientY-dragged.offsetY;const outsideX=Math.max(0,area.left-left)+Math.max(0,left+box.width-area.right),outsideY=Math.max(0,area.top-top)+Math.max(0,top+box.height-area.bottom);dragged.discard=outsideX>box.width/2||outsideY>box.height/2;dragged.el.classList.toggle('discarding',dragged.discard)}
function arrowCoordinates([signal,cycle]){const row=rows.querySelector('.signal-row'),height=row?.getBoundingClientRect().height||84,label=labelSize();return[label+cycle*cellSize(),(signal+.5)*height]}
function arrowPoint(e){return gridPoint(e)}
function arrowPath(from,to,style){
  const [x1,y1]=arrowCoordinates(from),[x2,y2]=arrowCoordinates(to),dx=x2-x1,mid=x1+dx/2;
  const start=`M ${x1} ${y1}`,end=`L ${x2} ${y2}`;
  switch(style){
    case 'straight':return `${start} ${end}`;
    case 'horizontal':return `${start} H ${x2} ${end}`;
    case 'vertical':return `${start} V ${y2} ${end}`;
    case 'step':return `${start} H ${mid} V ${y2} ${end}`;
    case 'enter':return `${start} C ${x1+.7*dx} ${y1}, ${x2} ${y2}, ${x2} ${y2}`;
    case 'exit':return `${start} C ${x1} ${y1}, ${x1+.3*dx} ${y2}, ${x2} ${y2}`;
    default:return `${start} C ${x1+.7*dx} ${y1}, ${x1+.3*dx} ${y2}, ${x2} ${y2}`;
  }
}
function editArrow(arrow){const [x1,y1]=arrowCoordinates(arrow.from),[x2,y2]=arrowCoordinates(arrow.to),input=document.createElement('input');input.className='arrow-edit';input.value=arrow.label||'';input.setAttribute('aria-label','화살표 텍스트');input.style.left=`${(x1+x2)/2}px`;input.style.top=`${(y1+y2)/2}px`;input.onkeydown=e=>{if(e.key==='Enter')input.blur();if(e.key==='Escape'){input.value=arrow.label||'';input.blur()}};input.onblur=()=>{arrow.label=input.value.trim();commit();render()};rows.append(input);input.focus();input.select()}
function dragArrowEndpoint(arrow,edge,e){e.preventDefault();e.stopPropagation();selectedArrow=arrow;const move=ev=>{const point=arrowPoint(ev);if(point){arrow[edge]=point;renderArrows()}};const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);ensureSignal(signals,Math.max(arrow.from[0],arrow.to[0]));commit();render()};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up)}
function renderArrows(){rows.querySelectorAll('.arrow-layer,.arrow-edit').forEach(x=>x.remove());if(!arrows.length&&!drawingArrow)return;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),row=rows.querySelector('.signal-row'),height=(row?.getBoundingClientRect().height||84)*Math.max(signals.length,...(drawingArrow?[drawingArrow.from[0]+1,drawingArrow.to[0]+1]:[]),1),label=labelSize();svg.classList.add('arrow-layer');svg.setAttribute('width',label+cycles()*cellSize());svg.setAttribute('height',height);svg.setAttribute('viewBox',`0 0 ${label+cycles()*cellSize()} ${height}`);svg.innerHTML='<defs><marker id="arrowHead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 Z"></path></marker></defs>';[...arrows,...(drawingArrow?[drawingArrow]:[])].forEach(arrow=>{const path=document.createElementNS('http://www.w3.org/2000/svg','path'),selected=arrow===selectedArrow;path.setAttribute('d',arrowPath(arrow.from,arrow.to,arrow.style));path.setAttribute('class','diagram-arrow'+(selected?' selected':'')+(arrow===drawingArrow?' preview':''));if(arrow.heads!=='none')path.setAttribute('marker-end','url(#arrowHead)');if(arrow.heads==='both')path.setAttribute('marker-start','url(#arrowHead)');path.onclick=e=>{e.stopPropagation();selectedBlock=null;selectedArrow=arrow;selection=null;document.querySelectorAll('.wave-block.selected').forEach(el=>el.classList.remove('selected'));renderSelection();syncTools();renderArrows()};path.ondblclick=e=>{e.stopPropagation();editArrow(arrow)};svg.append(path);if(arrow.label){const [x1,y1]=arrowCoordinates(arrow.from),[x2,y2]=arrowCoordinates(arrow.to),text=document.createElementNS('http://www.w3.org/2000/svg','text');text.setAttribute('x',(x1+x2)/2);text.setAttribute('y',(y1+y2)/2-8);text.setAttribute('class','arrow-label');text.textContent=arrow.label;svg.append(text)}if(selected){for(const edge of ['from','to']){const [x,y]=arrowCoordinates(arrow[edge]),handle=document.createElementNS('http://www.w3.org/2000/svg','circle');handle.setAttribute('cx',x);handle.setAttribute('cy',y);handle.setAttribute('r',6);handle.setAttribute('class','arrow-handle');handle.onpointerdown=e=>dragArrowEndpoint(arrow,edge,e);svg.append(handle)}}});rows.append(svg)}
function startArrow(e){if(!arrowMode)return;if(e.button!==0)return;const from=gridPoint(e);e.preventDefault();selection=null;renderSelection();drawingArrow={from,to:[...from],label:'',style:$('#arrowStyle').value,heads:$('#arrowHeads').value};renderArrows();const move=ev=>{const point=arrowPoint(ev);if(point){drawingArrow.to=point;renderArrows()}},up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',cancel);const arrow=drawingArrow;drawingArrow=null;if(arrow&&(arrow.from[0]!==arrow.to[0]||arrow.from[1]!==arrow.to[1])){ensureSignal(signals,Math.max(arrow.from[0],arrow.to[0]));arrows.push(arrow);selectedArrow=arrow;commit()}render()},cancel=()=>{drawingArrow=null;up()};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',cancel)}
function toggleArrowMode(){arrowMode=!arrowMode;selectedBlock=null;$('#arrowBtn').classList.toggle('active',arrowMode);$('#arrowBtn').setAttribute('aria-pressed',arrowMode);rows.classList.toggle('arrow-mode',arrowMode);document.querySelectorAll('.wave-block.selected').forEach(el=>el.classList.remove('selected'));syncTools()}
function render(){
  wrap.style.setProperty('--snap',snap);
  wrap.classList.toggle('fine-grid',snap<1);
  $('#snap').value=String(snap);
  $('#exampleNote').textContent=exampleNote;
  $('#exampleNote').hidden=!exampleNote;
  rows.innerHTML='';
  signals.forEach((signal,si)=>{const row=document.createElement('div');row.className='signal-row';row.innerHTML=`<div class="signal-meta"><span class="row-number" aria-hidden="true">${String(si+1).padStart(2,'0')}</span><input class="signal-name" value="${escapeHtml(signal.name)}" aria-label="신호 이름"></div><div class="track"></div>`;
    const input=row.querySelector('input'),track=row.querySelector('.track');input.oninput=e=>{signals[si].name=e.target.value;scheduleOutput()};input.onchange=commit;
    signal.blocks.forEach(block=>{const [type,start,duration,,color]=block,t=TYPES[type],el=document.createElement('div');el.className='wave-block'+(selectedBlock===block?' selected':'');el.draggable=true;const dataSkin=type==='data'?(DATA_COLORS[color]||DATA_COLORS['=']):null;el.style.cssText=`--block:${dataSkin?.[1]||t.color};--start:${start};--duration:${duration}`;el.classList.toggle('micro',duration<=.5);el.title=`${blockLabel(block)} · ${start}–${start+duration} T`;if(dataSkin)el.style.setProperty('--data-fill',dataSkin[2]);el.innerHTML=`<i class="resize resize-left" role="button" aria-label="블록 왼쪽 길이 조절"></i><span class="block-label">${escapeHtml(blockLabel(block))}</span><i class="resize resize-right" role="button" aria-label="블록 오른쪽 길이 조절"></i>`;
      el.onclick=e=>{e.stopPropagation();markSelected(el,block)};el.ondblclick=e=>{e.stopPropagation();beginEdit(el,block)};
      el.ondragstart=e=>{markSelected(el,block);dragged={block,el,offsetX:e.offsetX,offsetY:e.offsetY,discard:false};el.classList.add('dragging');e.dataTransfer.effectAllowed='move'};el.ondrag=updateDiscard;el.ondragend=()=>{const current=dragged;dragged=null;if(current?.discard)removeBlock(current.block);else{el.classList.remove('dragging','discarding')}};
      el.querySelectorAll('.resize').forEach(handle=>handle.onpointerdown=e=>{e.preventDefault();e.stopPropagation();markSelected(el,block);const startX=e.clientX,baseStart=block[1],baseDuration=block[2],edge=handle.classList.contains('resize-left')?'left':'right',step=cellSize(),original=[...block];el.draggable=false;const move=ev=>{const [nextStart,nextDuration]=resizeBlock(baseStart,baseDuration,ev.clientX-startX,edge,step,snap);if(nextStart!==block[1]||nextDuration!==block[2]){block[1]=nextStart;block[2]=nextDuration;block.splice(3,block.length,...original.slice(3));timing.rephase(block,nextStart-baseStart);el.classList.toggle('micro',nextDuration<=.5);el.style.setProperty('--start',nextStart);el.style.setProperty('--duration',nextDuration);el.querySelector('.block-label').textContent=blockLabel(block);layout();scheduleOutput()}};const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);el.draggable=true;placeBlock(signal.blocks,block,block[1],block[2]);commit();render()};window.addEventListener('pointermove',move);window.addEventListener('pointerup',up)});track.append(el)});
    bindTrack(track);rows.append(row)});
  const blank=document.createElement('div');
  blank.className='track blank-track';bindTrack(blank);rows.append(blank);
  $('#signalCount').textContent=`${signals.length} 신호 · ${cycles()} T`;layout();historyButtons();$('#removeCycle').disabled=cycles()<=Math.max(MIN_CYCLES,Math.ceil(contentCycles()));$('#arrowBtn').classList.toggle('active',arrowMode);$('#arrowBtn').setAttribute('aria-pressed',arrowMode);rows.classList.toggle('arrow-mode',arrowMode);renderArrows();renderSelection();syncTools();output();
}
function bindTrack(track){
  track.onpointerdown=e=>{if(arrowMode)startArrow(e);else startSelection(e)};
  track.ondragover=e=>{
    e.preventDefault();track.classList.add('drag-over');
    if(dragged){dragged.discard=false;dragged.el.classList.remove('discarding')}
  };
  track.ondragleave=()=>track.classList.remove('drag-over');
  track.ondrop=e=>{
    e.preventDefault();track.classList.remove('drag-over');
    const type=e.dataTransfer.getData('type'),[row,start]=gridPoint(e);
    if(!Object.hasOwn(TYPES,type)&&!dragged)return;
    if(timing.isClock(type)){openTiming([type,start,1,''],row);return}
    const signal=ensureSignal(signals,row);selection=null;selectedArrow=null;
    if(Object.hasOwn(TYPES,type)){
      const block=[type,start,snap,''];if(type==='data')block.push(dataColor);
      placeBlock(signal.blocks,block,start);selectedBlock=block;
    }else{
      const moving=dragged.block,from=signals.find(s=>s.blocks.includes(moving));
      if(!from)return;
      from.blocks.splice(from.blocks.indexOf(moving),1);placeBlock(signal.blocks,moving,start,moving[2]);selectedBlock=moving;dragged=null;
    }
    commit();render();
  };
}
function buildSource(signalData,arrowData,count){
  const scale=timing.resolution(signalData,arrowData),length=count*scale;
  const nodeChars='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',nodes=signalData.map(()=>Array(length).fill('.')),pointIds=new Map(),edges=[];
  const idFor=([row,cycle])=>{
    const slot=Math.round(cycle*scale),key=`${row}:${slot}`;
    if(!nodes[row]||slot<0||slot>=length)return null;
    if(!pointIds.has(key)){const id=nodeChars[pointIds.size];if(!id)return null;pointIds.set(key,id);nodes[row][slot]=id}
    return pointIds.get(key);
  };
  for(const arrow of arrowData){
    const from=idFor(arrow.from),to=idFor(arrow.to);
    if(from&&to)edges.push(`${from}${edgeToken(arrow)}${to}${arrow.label?` ${arrow.label}`:''}`);
  }
  const signal=signalData.map((s,si)=>{
    const wave=Array(length).fill('z'),data=[];
    timing.compileLane(s.blocks,wave,data,scale,TYPES,DATA_COLORS);
    return{name:s.name,wave:wave.join(''),...(scale>1?{period:1/scale}:{}),...(data.length?{data}:{}),...(nodes[si].some(x=>x!=='.')?{node:nodes[si].join('')}:{})};
  });
  return{head:{tick:0},...(scale>1?{config:{hscale:scale}}:{}),signal,...(edges.length?{edge:edges}:{})};
}
function source(){return buildSource(signals,arrows,cycles())}
function output(){const value=source();json=JSON.stringify(value,null,2);renderDiagram(value);renderPopout()}
function scheduleOutput(){if(outputFrame)return;const raf=window.requestAnimationFrame||((fn)=>{fn();return 0});outputFrame=raf(()=>{outputFrame=0;output()})}
function prepareCompactSkin(scale){
  const skin=structuredClone(window.WaveSkin.default),defs=skin.find(node=>Array.isArray(node)&&node[0]==='defs');
  for(const glyph of defs.slice(1)){
    const id=glyph[1]?.id;
    for(const node of glyph.slice(2))if(node[0]==='path'){
      node[1]['vector-effect']='non-scaling-stroke';
    }
    if(id==='Pclk'||id==='Nclk')glyph[2][1].transform=`scale(${Math.sqrt(scale)} 1)`;
  }
  window.WaveSkin.scratchCompact=skin;
}
function renderDiagram(value){const target=$('#diagram');target.innerHTML='<div id="WaveDrom_Display_0"></div>';if(!window.WaveDrom){target.textContent='WaveDrom을 불러오지 못했습니다. 인터넷 연결을 확인하세요.';return}const scale=value.config?.hscale||1;
  if(scale>1&&window.WaveSkin){prepareCompactSkin(scale);value={...value,config:{...value.config,skin:'scratchCompact',scratchCompact:true}}}
  window.WaveDrom.RenderWaveForm(0,value,'WaveDrom_Display_');const svg=target.querySelector('svg');if(svg){svg.setAttribute('role','img');svg.setAttribute('aria-label','WaveDrom 타이밍 다이어그램')}}
const PREVIEW_ZOOM=1.35;
function popoutDocument(){
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ScratchDrom Preview</title><style>
*{box-sizing:border-box}body{margin:0;height:100vh;display:flex;flex-direction:column;background:#f5f6fb;color:#0f172a;font:14px system-ui}
header{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:12px 18px;background:#0f172a;color:#fff}
header small{display:block;color:#cbd5e1;margin-top:3px}header div:last-child{display:flex;gap:6px;align-items:center}
button{border:1px solid #475569;border-radius:7px;background:#253247;color:white;font:inherit;padding:5px 10px;cursor:pointer}
output{min-width:4.5em;text-align:center;font-variant-numeric:tabular-nums}
main{position:relative;flex:1;overflow:hidden;cursor:grab;touch-action:none;user-select:none;background-image:radial-gradient(#d8dbeb 1px,transparent 1px);background-size:18px 18px}
main.dragging{cursor:grabbing}#Popout_0{position:absolute;top:0;left:0;transform-origin:0 0;will-change:transform}
#Popout_0 > svg{display:block;background:white;border-radius:8px;box-shadow:0 3px 18px #0f172a1a}
#copyStatus{position:fixed;bottom:18px;right:18px;margin:0;background:#0f172a;color:#fff;padding:8px 12px;border-radius:8px}
#copyStatus:empty{display:none}</style></head><body>
<header><div><strong>ScratchDrom 미리보기</strong><small>Ctrl+휠 확대·축소 · 드래그 이동 · 우클릭 PNG 복사</small></div>
<div><button id="previewOut" aria-label="축소">−</button><output id="previewZoom" aria-label="확대 비율"></output><button id="previewIn" aria-label="확대">+</button><button id="previewReset">초기화</button></div></header>
<main aria-label="파형 미리보기"><div id="Popout_0"></div></main><p id="copyStatus" role="status" aria-live="polite"></p></body></html>`;
}
function bindPreview(win){
  const d=win.document,viewport=d.querySelector('main'),sheet=d.getElementById('Popout_0');
  const label=d.getElementById('previewZoom'),status=d.getElementById('copyStatus');
  let x=24,y=24,scale=PREVIEW_ZOOM,drag=null,feedback;
  const draw=()=>{
    sheet.style.transform=`translate(${x}px,${y}px) scale(${scale})`;
    label.textContent=`${Math.round(scale*100)}%`;
  };
  const zoomBy=(factor,px=viewport.clientWidth/2,py=viewport.clientHeight/2)=>{
    const next=Math.max(.25,Math.min(4,scale*factor)),ratio=next/scale;
    x=px-(px-x)*ratio;y=py-(py-y)*ratio;scale=next;draw();
  };
  d.getElementById('previewOut').onclick=()=>zoomBy(1/1.2);
  d.getElementById('previewIn').onclick=()=>zoomBy(1.2);
  d.getElementById('previewReset').onclick=()=>{x=y=24;scale=PREVIEW_ZOOM;draw()};
  viewport.addEventListener('wheel',e=>{
    if((!e.ctrlKey&&!e.metaKey)||!e.deltaY)return;
    e.preventDefault();
    const rect=viewport.getBoundingClientRect();
    zoomBy(e.deltaY<0?1.12:1/1.12,e.clientX-rect.left,e.clientY-rect.top);
  },{passive:false});
  viewport.onpointerdown=e=>{
    if(e.button!==0||drag)return;
    e.preventDefault();drag={id:e.pointerId,dx:e.clientX-x,dy:e.clientY-y};
    viewport.setPointerCapture(e.pointerId);viewport.classList.add('dragging');
  };
  viewport.onpointermove=e=>{if(drag?.id===e.pointerId){x=e.clientX-drag.dx;y=e.clientY-drag.dy;draw()}};
  viewport.onlostpointercapture=e=>{if(drag?.id===e.pointerId){drag=null;viewport.classList.remove('dragging')}};
  viewport.oncontextmenu=e=>{
    e.preventDefault();
    copyDiagramPng(win,message=>{
      win.clearTimeout(feedback);status.textContent=message;
      feedback=win.setTimeout(()=>status.textContent='',2200);
    });
  };
  draw();
}
function openPopout(){
  if(diagramWindow&&!diagramWindow.closed){diagramWindow.focus();return}
  diagramWindow=window.open('','scratchDromDiagram','popup=yes,width=1500,height=960');
  if(!diagramWindow){showToast('팝업 차단을 해제해주세요');return}
  const d=diagramWindow.document;d.open();d.write(popoutDocument());d.close();
  bindPreview(diagramWindow);renderPopout();
}
function renderPopout(){
  if(!diagramWindow||diagramWindow.closed){diagramWindow=null;return}
  const target=diagramWindow.document.getElementById('Popout_0'),svg=$('#diagram svg');
  if(target)target.replaceChildren(...(svg?[target.ownerDocument.importNode(svg,true)]:[]));
}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function showToast(text){const t=$('#toast');t.textContent=text;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1400)}
function download(name,blob){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function svgText(svg=$('#diagram svg')){
  if(!svg)return null;
  const copy=svg.cloneNode(true);
  copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(copy);
}
function exportJson(){download('scratchdrom.json',new Blob([json],{type:'application/json'}))}
function exportSvg(){const text=svgText();if(text)download('scratchdrom.svg',new Blob([text],{type:'image/svg+xml'}));else showToast('내보낼 SVG가 없습니다')}
async function diagramPng(svg){
  const width=parseFloat(svg.getAttribute('width'))||svg.getBoundingClientRect().width||800;
  const height=parseFloat(svg.getAttribute('height'))||svg.getBoundingClientRect().height||400;
  const scale=Math.min(2,8192/Math.max(width,height),Math.sqrt(32000000/(width*height)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  const url=URL.createObjectURL(new Blob([svgText(svg)],{type:'image/svg+xml'}));
  try{
    const image=new Image();image.src=url;await image.decode();
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG encoding failed')),'image/png'));
  }finally{URL.revokeObjectURL(url)}
}
async function exportPng(){
  const svg=$('#diagram svg');
  if(!svg){showToast('내보낼 파형이 없습니다');return}
  try{download('scratchdrom.png',await diagramPng(svg))}
  catch{showToast('PNG 생성에 실패했습니다')}
}
async function copyDiagramPng(activeWindow,notify){
  const svg=$('#diagram svg');
  if(!svg){notify('복사할 파형이 없습니다');return}
  try{
    const bridge=window.scratchDrom,clipboard=activeWindow.navigator.clipboard;
    if(bridge){await bridge.copyPng(await (await diagramPng(svg)).arrayBuffer())}
    else if(clipboard?.write&&activeWindow.ClipboardItem){
      await clipboard.write([new activeWindow.ClipboardItem({'image/png':diagramPng(svg)})]);
    }else{throw new Error('Clipboard unavailable')}
    notify('PNG가 클립보드에 복사되었습니다');
  }catch{notify('PNG를 복사하지 못했습니다. PNG 저장 버튼을 사용하세요.')}
}
$('.diagram-scroll').oncontextmenu=e=>{e.preventDefault();copyDiagramPng(window,showToast)};
$('#snap').onchange=e=>{snap=Number(e.target.value);selection=null;commit();render()};
$('#exampleSelect').onchange=e=>{restoreExample(e.target.value);e.target.value=''};
const timingDialog=$('#timingDialog'),timingForm=$('#timingForm');
const frequencyLabel = n=>({.125:'1/8',.25:'1/4',.5:'1/2'}[n]||String(n));
const frequency=$('#timingFrequency'),phaseField=$('#timingPhase'),firstField=$('#timingFirst');
frequency.innerHTML=timing.frequencies.map(n=>`<option value="${n}">${frequencyLabel(n)}×</option>`).join('');
let editingTiming=null,lastPeriod=1;
function openTiming(block,row=null){
  const c=timing.settings(block),clock=timing.isClock(block[0]);
  editingTiming={block,row};
  $('#timingTitle').textContent=row===null?'블록 타이밍 설정':'클럭 블록 배치';
  $('#clockSettings').disabled=!clock;$('#clockSettings').hidden=!clock;
  $('#firstLabel').textContent=block[0]==='negclock'?'Low 시간 (T)':'High 시간 (T)';
  $('#edgeMarkerLabel').textContent=block[0]==='negclock'?'하강 에지 화살표 (N)':'상승 에지 화살표 (P)';
  $('#edgeMarker').checked=Boolean(c.marker);
  $('#timingStart').value=block[1];$('#timingDuration').value=block[2];
  lastPeriod=c.divide;frequency.value=1/c.divide;phaseField.value=c.phase;firstField.value=c.first;
  firstField.setCustomValidity('');
  timingDialog.showModal();
}
$('#timingBtn').onclick=()=>{if(selectedBlock)openTiming(selectedBlock)};
frequency.onchange=()=>{
  const period=1/Number(frequency.value);
  const first=Math.min(period-1/64,Math.max(1/64,quantize(firstField.valueAsNumber*period/lastPeriod,1/64)));
  firstField.value=Number.isFinite(first)?first:period/2;
  lastPeriod=period;firstField.setCustomValidity('');
};
firstField.oninput=()=>firstField.setCustomValidity('');
timingForm.onsubmit=e=>{
  e.preventDefault();
  const {block,row}=editingTiming||{};
  if(!block)return;
  const start=$('#timingStart').valueAsNumber,duration=$('#timingDuration').valueAsNumber;
  if(timing.isClock(block[0])){
    const period=1/Number(frequency.value);
    firstField.setCustomValidity(firstField.valueAsNumber>=period?'High/Low 시간은 클럭 주기보다 작아야 합니다.':'');
    if(!timingForm.reportValidity())return;
    block[4]??=null;block[5]={divide:period,phase:phaseField.valueAsNumber,first:firstField.valueAsNumber,marker:$('#edgeMarker').checked};
  }
  const lane=row===null?signals.find(s=>s.blocks.includes(block)):ensureSignal(signals,row);
  if(!lane)return;
  placeBlock(lane.blocks,block,start,duration);
  selectedBlock=block;selectedArrow=null;selection=null;
  timingDialog.close();commit();render();
};
timingDialog.onclose=()=>{editingTiming=null};
$('#timingCancel').onclick=()=>timingDialog.close();
$('#helpBtn').onclick=()=>$('#helpDialog').showModal();
$('#addSignal').onclick=()=>{signals.push({name:`signal_${signals.length+1}`,blocks:[]});commit();render()};$('#arrowBtn').onclick=toggleArrowMode;$('#removeCycle').onclick=removeCycle;$('#addCycle').onclick=addCycle;$('#clearBtn').onclick=clearAll;$('#undoBtn').onclick=undo;$('#redoBtn').onclick=redo;$('#outBtn').onclick=openPopout;$('#jsonBtn').onclick=exportJson;$('#svgBtn').onclick=exportSvg;$('#pngBtn').onclick=exportPng;
document.addEventListener('keydown',e=>{
  if($('#helpDialog').open||timingDialog.open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.target.isContentEditable)return;
  if(e.ctrlKey||e.metaKey){
    const key=e.key.toLowerCase();
    if((key==='c'&&copySelection())||(key==='v'&&pasteSelection()))e.preventDefault();
    return;
  }
  if(e.key==='Escape'&&selection){selection=null;renderSelection();syncTools();return}
  if(e.key==='Delete'||e.key==='Backspace'){if(selection){e.preventDefault();deleteSelection()}else if(selectedArrow){e.preventDefault();removeArrow(selectedArrow)}else if(selectedBlock){e.preventDefault();removeBlock(selectedBlock)}}});
function setZoom(delta){zoom=Math.max(.75,Math.min(1.5,zoom+delta));document.documentElement.style.setProperty('--cell',`${72*zoom}px`);$('#zoomLabel').textContent=`${Math.round(zoom*100)}%`;layout();renderArrows()}
$('#zoomIn').onclick=()=>setZoom(.25);$('#zoomOut').onclick=()=>setZoom(-.25);window.WaveCanvas={cycles,contentCycles,source,buildSource,resizeBlock,resizeDuration,expandedCycleCount,placeBlock,addCycle,removeCycle,undo,redo,clearAll,restoreExample,popoutDocument,removeBlock,removeArrow,svgText,copyRange,pasteRange,deleteRange,edgeToken};render();
