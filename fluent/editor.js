(() => {
'use strict';
const $ = s => document.querySelector(s), NS='http://www.w3.org/2000/svg';
const board=$('#board'), scroller=$('#scroller'), pop=$('#popover'), rail=$('#rail'), trash=$('#drop-trash'), tile=$('#drag-tile'), format=$('#format-popover'), lanePanel=$('#lane-panel');
const theme=$('#theme'),root=document.documentElement;
theme.value=root.dataset.theme==='dark'?'dark':'light';
theme.onchange=()=>{
 root.dataset.theme=theme.value;
 try{localStorage.setItem('scratchdrom.theme',theme.value)}catch{}
};
const copy=x=>structuredClone(x), esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const limit=(v,a,b)=>Math.max(a,Math.min(b,v)), valid=(x,a,b,f)=>Number.isFinite(+x)?limit(+x,a,b):f, R=54;
const kinds={clock:['클럭','M2 17H5V6H11V17H17V6H22'],signal:['신호','M2 17H7V7H15V17H22'],bus:['데이터 버스','M1 12L5 6H18L23 12L18 18H5Z M8 12H16'],special:['특수 신호','M3 6L14 17M14 6L3 17M17 15H22'],pwl:["PWL 신호",'M2 17H6L11 6H16L22 15'],text:['텍스트 상자','M2 4H22V20H2Z M7 8H17M12 8V17M10 17H14'],arrow:['화살표','M3 18H10Q16 18 16 11V5M12 9L16 5L20 9']};
const busColors=[[2,'흰색','#ffffff'],[3,'노랑','#ffffb4'],[4,'주황','#ffe0b9'],[5,'파랑','#b9e0ff'],[6,'청록','#ccfdfe'],[7,'초록','#cdfdc5'],[8,'자홍','#f0c1fb'],[9,'빨강','#f5c2c0']];
const hexColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const inkColors=['#000000','#344b66','#0041c4','#107c41','#8a5600','#b02a37','#743db8','#ffffff'];
const busPaint=b=>b.fill||busColor(b.color);
const busColor=v=>busColors.find(c=>c[0]===v)?.[2]||'#b9e0ff';
const freqs=[8,4,2,1,.5,.25,.125], rateLabels=['8×','4×','2×','1×','½×','¼×','⅛×'];
const rate=x=>rateLabels[freqs.indexOf(x)]||x+'×';
const headLabel=x=>x>=1?rate(x):'÷'+1/x;
const sim=(d)=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
let serial=0; const id=()=>Date.now().toString(36)+'-'+(++serial).toString(36);
// Canvas capacity follows scrolling; the project only stores rows actually used.
const MAX_T=100000, MAX_ROWS=2000, MAX_PHASE=32, MAX_PROJECT_BYTES=8_000_000;
let cols=32, hover=null, previewProject=null;
let popoutView=null;
let st, history=[], future=[], tool=null, options=null, repeat=false, selected=null, range=null, gesture=null, arrowStart=null, clipboard=null, previewSVG=null;
const snap=()=>+$('#snap').value, zoom=()=>+$('#zoom').value;
const arrowTip='가까운 연결점과 수평선에 붙습니다. 측정선은 수평·수직으로 놓이며, Alt를 누르면 방향 고정을 잠시 풉니다. Esc로 취소합니다.';
const arrowFields=['style','heads','label','ink','lineStyle','order','magnet','bend','startLabel','endLabel'];
const arrowOptions=o=>Object.fromEntries(arrowFields.map(k=>[k,o[k]]));
const anchorKeys=['left','right','center','top','bottom'];
let arrowHover=null;
function status(s){$('#status').textContent=s}
const toolDefaults={};
function defaults(kind){return {kind,border:null,len:kind==='clock'?4:1,phase:0,freq:1,duty:50,negative:false,edge:true,...(kind==='clock'?{clockShape:'square',slew:ScratchTiming.DEFAULT_SLEW,differential:false,dash:'none',diffMode:'clock'}:kind==='signal'?{slew:0}:null),value:({bus:'A6',signal:'1',special:'x',text:"text"})[kind]||'',color:5,...(kind==='bus'?{fill:null,eye:false,subEye:null}:kind==='text'?{ink:'#000000',fill:null}:kind==='pwl'?{ink:'#634caa'}:null),from:0,to:1,style:kind==='arrow'?'curve':'straight',heads:'end',label:'',...(kind==='arrow'?{ink:'#0041c4',lineStyle:'solid',order:'front',magnet:'snap',bend:-.45}:null),...(kind==='special'?{zStyle:'slope',gapScope:undefined}:null)}}
function rememberTool(kind,item){
 const keys=kind==='arrow'?arrowFields:Object.keys(defaults(kind));
 toolDefaults[kind]=Object.fromEntries(keys.map(k=>[k,item[k]]));
}
function add(kind,start,len,props={}){return {...defaults(kind),id:id(),start,len,...props}}
function lane(name,blocks=[]){return {id:id(),name,blocks}}
function blank(){return {name:'제목 없는 타이밍도',cycles:12,lanes:[],arrows:[]}}
function reset(v){clearRowDrag();for(const k of Object.keys(toolDefaults))delete toolDefaults[k];st=v;syncAnchors();cols=Math.max(32,v.cycles+16);scroller.scrollLeft=scroller.scrollTop=0;history=[];future=[];selected=range=gesture=arrowStart=null;close();render()}
function row(i){return st.lanes[i]}
function remember(){history.push(copy(st));if(history.length>50)history.shift();future=[]}
function change(fn){remember();fn();syncAnchors();render()}
function undo(forward=false){clearRowDrag();const src=forward?future:history,dst=forward?history:future;if(!src.length)return;dst.push(copy(st));st=src.pop();selected=range=arrowStart=null;close();render()}
const pos=b=>b.start+(b.phase||0);
const end=b=>pos(b)+b.len;
function getItem(key){if(!key)return null;return st.arrows.find(a=>a.id===key)||st.lanes.flatMap(l=>l.blocks).find(b=>b.id===key)||null}
const gapOverlay=ScratchTiming.isGapOverlay;
const isOverlay=b=>['text','pwl'].includes(b.kind)||gapOverlay(b);
function title(b){
 if(b.kind==='clock')return (b.negative?"Negedge":"Posedge")+' · '+headLabel(b.freq)+(b.differential?' · 차동':'')+(b.edge?' ↟':'');
 if(b.kind==='signal')return b.value==='1'?'HIGH':'LOW';
 if(b.kind==='bus')return '◇ '+b.value;
 if(b.kind==='special')return ({x:'UNKNOWN',z:'HIGH-Z',u:'UNINIT',d:'DONT CARE','|':'GAP'})[b.value]||b.value;
 return b.value||kinds[b.kind][0];
}
function blockFace(b){
 if(b.a)return '<span class="block-face">'+sim(kinds.arrow[1])+'</span>';
 if(b.kind==='bus'||b.kind==='text')return '<span class="block-face value" data-inline="value">'+(b.value?esc(b.value):'<span class="empty-caption" aria-label="값 입력">Aa</span>')+'</span>';
 if(b.kind==='clock')return '<span class="block-face">'+sim((b.negative?'M2 7H5V17H11V7H17V17H22':'M2 17H5V7H11V17H17V7H22')+(b.edge?(b.negative?' M2 12L5 15L8 12':' M2 12L5 9L8 12'):''))+(b.freq===1?'':'<small>'+headLabel(b.freq)+'</small>')+'</span>';
 if(b.kind==='signal')return '<span class="block-face">'+sim(b.value==='1'?'M2 17H6V7H22':'M2 7H6V17H22')+'</span>';
 const symbols={x:'M5 6L19 18M19 6L5 18',z:'M5 6H19L5 18H19',u:'M5 6V13Q5 18 12 18T19 13V6',d:'M4 12H7M10 12H14M17 12H20','|':'M6 17L10 7M14 17L18 7'};
 return '<span class="block-face">'+sim(b.kind==='special'?(symbols[b.value]||kinds.special[1]):kinds[b.kind][1])+'</span>';
}
function blockHTML(b,px){
 const width=b.len*px, name=title(b)+' · '+pos(b)+' T';
 return '<button class="block'+(width<30?' short':'')+'" aria-pressed="'+(selected===b.id)+'" data-item="'+b.id+'" data-kind="'+b.kind+'" style="left:'+(pos(b)*px)+'px;width:'+width+'px'+(b.kind==='bus'?';--bus:'+busPaint(b):'')+(hexColor(b.border)?';border-color:'+b.border:'')+'" title="'+esc(name)+'" aria-label="'+esc(name)+'">'+blockFace(b)+'<span class="grip" data-edge="left" aria-hidden="true"></span><span class="grip" data-edge="right" aria-hidden="true"></span></button>';
}
function close(redraw=true){closeAddMenu();closeLanePanel();format.hidden=true;repeat=false;tool=null;options=null;arrowStart=arrowHover=hover=null;pop.hidden=true;drawPlacement();document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed','false'));if(redraw)drawOverlay()}
const inp=(k,v,t='text',more='')=>'<input data-opt="'+k+'" type="'+t+'" '+(t==='checkbox'?(v?'checked':''):'value="'+esc(v)+'"')+' '+more+'>';
const optText=(k,v,placeholder='')=>'<textarea data-opt="'+k+'" rows="2" maxlength="120" placeholder="'+esc(placeholder)+'">'+ '\n'+esc(v??'')+'</textarea>';
const opts=(k,v,items)=>'<select data-opt="'+k+'">'+items.map(([x,n])=>'<option value="'+esc(x)+'" '+(String(x)===String(v)?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>';
const brush=()=>sim('M14 12L20 6Q22 4 20 2Q18 1 16 3L10 10M14 12Q14 16 10 19Q7 21 3 20Q6 18 6 15Q6 11 10 10Z');
function palette(name,key,o){
 const bus=o.kind==='bus'&&key==='fill',ink=key!=='fill';
 const base=bus?busColor(o.color):ink?(o.kind==='arrow'?'#0041c4':o.kind==='pwl'?'#634caa':'#000000'):'#fffbeb';
 const native=bus?busColors.map(([value,label,hex])=>({key:'color',value,label,hex,checked:!o.fill&&o.color===value})):
  (ink?inkColors:busColors.map(x=>x[2])).map((hex,i)=>({key,value:hex,label:(ink?['먹색','남색','파랑','초록','갈색','빨강','보라','흰색'][i]:busColors[i][1]),hex,checked:o[key]===hex}));
 const empty=!bus&&!ink?'<button type="button" class="clear-swatch" data-clear-fill>배경 없음</button>':'';
 return '<details class="color-palette"><summary>'+name+'<span class="color-current" style="--swatch:'+(o[key]||base)+'"></span></summary><div class="palette-swatches">'+native.map(c=>'<label class="swatch" style="--swatch:'+c.hex+'" title="'+c.label+'"><input type="radio" name="swatch-'+key+'" data-opt="'+c.key+'" aria-label="'+c.label+'" value="'+c.value+'" '+(c.checked?'checked':'')+'><span aria-hidden="true"></span></label>').join('')+'</div><div class="palette-tools">'+empty+'<button type="button" class="brush-button" data-brush aria-label="사용자 지정 RGB 색상" title="사용자 지정 RGB 색상">'+brush()+'</button><input type="color" class="native-picker" data-custom="'+key+'" value="'+(o[key]||base)+'" tabindex="-1" aria-label="RGB 색상"></div></details>';
}
function chooseColor(key,value){
 if(!options)return;
 const kind=tool,patch=key==='color'?{color:+value,fill:null}:{[key]:value};
 if(key!=='color'&&value!==null&&!hexColor(value))return;
 Object.assign(options,patch);
 const item=getItem(options.id);
 if(item&&Object.keys(patch).some(k=>patch[k]!==item[k]))change(()=>Object.assign(item,patch));
 toolDefaults[kind]={...toolDefaults[kind],...patch};
 paintOptions();pop.querySelector('summary')?.focus({preventScroll:true});
}
function closeFormat(restore=false){
 format.hidden=true;
 if(restore)board.focus({preventScroll:true});
}
board.oncontextmenu=e=>{
 const rowName=e.target.closest('[data-lane-index]'),gap=e.target.closest('.row-gap')?.querySelector('[data-gap-edit]');
 if(rowName||gap){e.preventDefault();showLaneMenu(+(rowName?.dataset.laneIndex??gap.dataset.gapEdit));return}
 const item=getItem(e.target.closest('[data-item]')?.dataset.item);
 if(!item)return;
 e.preventDefault();inlineInput?.blur();close();selected=range=null;board.querySelectorAll('.block[aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'));drawOverlay();
 const key=item.a?'ink':'border';
 const title=item.a?'화살표 선 색상':item.kind==='pwl'?'PWL 선 색상':'테두리 색상';
 const base=item.a?'#0041c4':item.kind==='pwl'?(item.ink||'#634caa'):({clock:'#8d7759',bus:'#567691',signal:'#6a5575',special:'#696f7e',text:'#263141',pwl:'#634caa'})[item.kind];
 format.dataset.item=item.id;format.dataset.key=key;
 format.innerHTML='<strong>서식</strong><div class="controls">'+palette(title,key,{...item,kind:item.a?'arrow':item.kind,[key]:item[key]||base})+'</div><button type="button" data-reset-color>기본 색상</button>';
 format.querySelector('details').open=true;
 format.hidden=false;
 format.style.left=Math.max(4,Math.min(e.clientX,window.innerWidth-format.offsetWidth-4))+'px';
 format.style.top=Math.max(4,Math.min(e.clientY,window.innerHeight-format.offsetHeight-4))+'px';
 format.querySelector('summary').focus({preventScroll:true});
};
function formatColor(value){
 const item=getItem(format.dataset.item),key=format.dataset.key;
 if(!item||(value!==null&&!hexColor(value)))return;
 if((item[key]??null)!==value)change(()=>{if(value===null)delete item[key];else item[key]=value});
 closeFormat(true);status(value===null?'기본 색상으로 복원했습니다.':'서식 색상을 변경했습니다.');
}
function openRGB(button){
 const input=button.parentElement.querySelector('[data-custom]');
 try{if(input.showPicker){input.showPicker();return;}}catch{}
 input.click();
}
format.onclick=e=>{
 const brush=e.target.closest('[data-brush]');
 if(brush)openRGB(brush);
 if(e.target.closest('[data-reset-color]'))formatColor(null);
};
format.onchange=e=>{if(e.target.dataset.custom||e.target.dataset.opt)formatColor(e.target.value)};
window.addEventListener('pointerdown',e=>{if(!format.hidden&&!format.contains(e.target))closeFormat()},true);
const fld=(name,control)=>'<label><span>'+name+'</span>'+control+'</label>';
function showTool(kind,item=null){
 if(!item&&!st.lanes.length){status('＋를 눌러 신호 행을 먼저 추가하세요.');return}
 if(tool===kind&&!item&&!options?.id){if(pop.hidden)pop.hidden=false;else close();return;}
 repeat=false;tool=kind;arrowStart=null;options=item?{...defaults(kind),...item,kind}:{...defaults(kind),...toolDefaults[kind]};
 if(!item&&kind==='special'&&options.value==='|')options.gapScope??='row';
 if(item?.style==='dashed'){options.style='straight';if(!item.lineStyle)options.lineStyle='dashed';}
 document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===kind));
 pop.hidden=false;
 paintOptions();drawOverlay();
}
function paintOptions(){
 const o=options,k=tool,edit=!!o.id;
 let body='';
 if(k==='clock'){
  body=fld("Edge Type",opts('negative',o.negative,[['false',"Posedge"],['true',"Negedge"]]))
  +'<div class="muted" style="margin-top:4px">분주비</div><div class="rates">'+freqs.map((v,i)=>'<button data-rate="'+v+'" aria-pressed="'+(v===o.freq)+'">'+rateLabels[i]+'</button>').join('')+'</div>'
  +fld("Duty (%)",inp('duty',o.duty,'number','min="1" max="99" step="1"'))
  +fld('클럭 출력',opts('differential',!!o.differential,[['false','단일'],['true','차동 · CK_t / CK_c']]))
  +(o.differential?fld('차동 구간',opts('diffMode',o.diffMode||'clock',[['clock','클럭 토글'],['high','둘 다 High'],['low','둘 다 Low'],['mesh','Unknown 격자']])):'')
  +fld('파형',opts('clockShape',o.clockShape,[['square','직각'],['slew','완만한 상승·하강']]))
  +(o.clockShape==='slew'?fld('전이 폭 (기준 1T의 %)',inp('slew',o.slew,'number','min="1" max="45" step="1"')):'')
  +fld('선 스타일',opts('dash',o.dash,o.differential?[['none','둘 다 실선'],['t','CK_t만 점선'],['c','CK_c만 점선'],['both','둘 다 점선']]:[['none','실선'],['t','점선']]))
  +fld("Edge 화살표",inp('edge',o.edge,'checkbox'));
 }
 if(k==='signal')body=fld('신호 레벨',opts('value',o.value,[['0','낮음 (0)'],['1','높음 (1)']]))
  +fld('전이 폭 (기준 1T의 %)',inp('slew',o.slew??0,'number','min="0" max="100" step="1"'));
 if(k==='bus')body=fld('데이터 값',optText('value',o.value))
  +fld('데이터 Eye',inp('eye',!!o.eye,'checkbox'))
  +(o.eye?fld('하위 Eye 강조',inp('subEyeEnabled',!!o.subEye,'checkbox')):'')
  +(o.eye&&o.subEye?fld('하위 Eye 시작 (0–1)',inp('subStart',o.subEye.start,'number','min="0" max="1" step=".01"'))
   +fld('하위 Eye 끝 (0–1)',inp('subEnd',o.subEye.end,'number','min="0" max="1" step=".01"'))
   +fld('하위 Eye 라벨',optText('subLabel',o.subEye.label||'')):'')
  +palette('채우기 색상','fill',o);
 if(k==='special')body=fld('종류',opts('value',o.value,[['x',"Unknown (X)"],['z',"High-Impedence (Z)"],['u',"Undefined (U)"],['d',"Don't Care (D)"],['|','생략 구간']]))+(o.value==='z'?fld('High‑Z 전환',opts('zStyle',o.zStyle||'slope',[['slope','데이터 버스 X자 각도'],['step','즉시 중앙선']])):'')
  +(o.value==='|'?fld('적용 범위',opts('gapScope',o.gapScope??(edit?'legacy':'row'),[...(edit&&!o.gapScope?[['legacy','기존 생략 블록']]:[]),['row','이 행만'],['all','모든 행에 적용']]))+'<p class=tip>블록 중앙의 시간에 표시만 얹습니다. 아래 파형은 그대로 이어집니다.</p>':'');
 if(k==='text')body=fld('텍스트',optText('value',o.value))+palette('글자 색상','ink',o)+palette('배경 색상','fill',o);
 if(k==='pwl')body=fld('시작 레벨 (0–1)',inp('from',o.from,'number','min="0" max="1" step=".05"'))+fld('끝 레벨 (0–1)',inp('to',o.to,'number','min="0" max="1" step=".05"'));
 if(k==='arrow')body=fld('모양',opts('style',o.style==='dashed'?'straight':o.style,[['straight','직선'],['curve','S자 곡선'],['curveEnd','끝 쪽 곡선'],['curveStart','시작 쪽 곡선'],['freeCurve','자유 곡선'],['elbow','가로 먼저 꺾기'],['elbowStart','세로 먼저 꺾기'],['step','계단형'],['measure','측정선']]))
  +fld('선 종류',opts('lineStyle',o.lineStyle,[['solid','실선'],['dashed','파선'],['dotted','점선']]))
  +palette('선·라벨 색상','ink',o)
  +fld('배치 순서',opts('order',o.order,[['front','가장 앞에'],['back','가장 뒤에']]))
  +fld('연결 방식',opts('magnet',o.magnet,[['snap','자석 스냅'],['free','자유 배치']]))
  +fld('화살촉',opts('heads',o.heads,[['end','끝'],['start','시작'],['both','양쪽'],['none','없음']]))
  +fld('라벨',optText('label',o.label,'측정선은 비워 두면 시간 간격 표시'))
  +fld('시작점 이름',inp('startLabel',o.startLabel||'','text','maxlength="24"'))
  +fld('끝점 이름',inp('endLabel',o.endLabel||'','text','maxlength="24"'));
 if(k==='arrow'&&edit){
  const rows=st.lanes.map(l=>[l.id,ScratchTiming.differentialNames(l)?.join(' / ')||l.name]);
  for(const [key,label] of [['a','시작'],['b','끝']])body+=fld(label+' 신호',opts(key+'Lane',o[key].lane,rows))+fld(label+' 시점 (T)',inp(key+'Time',o[key].time,'number','min="0" max="'+st.cycles+'" step=".0625"'));
 }
 if(k!=='arrow'){
  body+=palette(k==='pwl'?'선 색상':'테두리 색상','border',o);
  if(edit)body+=fld('시작 (T)',inp('start',o.start,'number','min="0" max="'+(MAX_T-1/16)+'" step=".0625"'));
  body+=fld('길이 (T)',inp('len',o.len,'number','min=".0625" max="'+MAX_T+'" step=".0625"'))+fld('위상 지연 (T)',inp('phase',o.phase,'number','min="0" max="'+MAX_PHASE+'" step="any" aria-describedby="phase-tip"'))
   +'<p class="tip" id="phase-tip">블록을 오른쪽으로 미루는 시간입니다. 1× 클럭에서 90°는 0.25 T입니다.</p>';
 }
 pop.innerHTML='<header><h2>'+kinds[k][0]+(edit?' · 편집':'')+'</h2>'+(edit?'':'<button type="button" id="repeat-placement" aria-pressed="'+repeat+'" title="같은 설정으로 여러 번 배치">'+sim('M7 10V7A5 5 0 0 1 17 7V10M5 10H19V21H5Z M12 14V17')+'<span>반복 잠금</span></button>')+'<button id="close-pop" aria-label="옵션 닫기">×</button></header><div class="controls">'+body+'</div>'+(edit?'<button class="apply primary" id="apply-item">적용</button>':'<button class="apply primary" id="place-mode">격자에 배치</button><p class="tip">'+(k==='arrow'?arrowTip:'클릭하면 설정한 길이로 놓이고, 드래그하면 길이를 직접 지정합니다.')+'</p>');
}
pop.onclick=e=>{
 const brushButton=e.target.closest('[data-brush]');
 if(brushButton){openRGB(brushButton);return}
 if(e.target.closest('[data-clear-fill]')){chooseColor('fill',null);return}

 const lock=e.target.closest('#repeat-placement');
 if(lock){repeat=!repeat;lock.setAttribute('aria-pressed',String(repeat));status(repeat?'반복 배치 잠금 켜짐':'반복 배치 잠금 꺼짐');return;}

 if(e.target.matches('#close-pop'))close();
 if(e.target.matches('#place-mode')){if(!validPhase()||!validEye())return;pop.hidden=true;status(tool==='arrow'?'시작 칸과 끝 칸을 선택하세요.':kinds[tool][0]+' 배치: 격자를 클릭하거나 드래그하세요.');}
 if(e.target.dataset.rate){options.freq=+e.target.dataset.rate;pop.querySelectorAll('[data-rate]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.rate===options.freq));}
 if(e.target.matches('#apply-item')){
  const item=getItem(options.id);if(!item||!validPhase(options.start)||!validEye())return;const o=sanitize({...options}); if(item.a){for(const k of ['a','b']){const lane=o[k+'Lane']??item[k].lane,time=valid(o[k+'Time'],0,st.cycles,item[k].time);
   o[k]=lane===item[k].lane&&time===item[k].time&&o.magnet!=='free'?{...item[k]}:{lane,time,offset:item[k].offset};
   delete o[k+'Lane'];delete o[k+'Time'];}}
  if(!item.a&&occupied(o,st.lanes.indexOf(getBlockLane(item.id)),item.id)){status('변경할 위치에 이미 블록이 있어요.');return;}
  change(()=>{
   Object.assign(item,o);
   if(!item.a)st.cycles=Math.max(st.cycles,Math.ceil(end(item)));
   else{
    st.arrows=st.arrows.filter(a=>a!==item);
    if(item.order==='back')st.arrows.unshift(item);else st.arrows.push(item);
   }
  });
  // Editing one clock's slew doesn't replace the preset for the next new clock.
  rememberTool(tool,tool==='clock'?{...item,slew:toolDefaults.clock?.slew??ScratchTiming.DEFAULT_SLEW}:item);
  close();
  if(!item.a){reveal(item);status('블록 시작 위치: '+pos(item)+' T');}
 }
};
pop.onchange=e=>{if(e.target.dataset.custom)chooseColor(e.target.dataset.custom,e.target.value);};
pop.oninput=e=>{
 if(e.target.matches('.swatch input')){chooseColor(e.target.dataset.opt,e.target.value);return}

 const k=e.target.dataset.opt;if(!k||!options)return;
 let v=e.target.type==='checkbox'?e.target.checked:e.target.value;
 if(['len','start','phase','duty','color','from','to','slew'].includes(k))v=+v;
 if(k==='phase'){e.target.removeAttribute('aria-invalid');e.target.setCustomValidity('');}
 if(k==='negative'||k==='differential')v=v==='true';
 if(k==='style'&&v==='measure'&&options.style!=='measure'&&!options.id){
  options.heads='both';pop.querySelector('[data-opt=heads]').value='both';
 }
 if(k==='differential'&&v&&!options.differential){options.dash='c';options.edge=false;}
 if(k==='subEyeEnabled')options.subEye=v?{start:.25,end:.75,label:''}:null;
 else if(k==='subStart'||k==='subEnd'||k==='subLabel'){
  options.subEye={...options.subEye,[{subStart:'start',subEnd:'end',subLabel:'label'}[k]]:k==='subLabel'?v:+v};
 }else options[k]=v;
 if(k==='value'&&tool==='special'&&v==='|'&&!options.id)options.gapScope??='row';
 if(k==='differential'||k==='clockShape'||k==='eye'||k==='subEyeEnabled'||(k==='value'&&tool==='special')){
  if(!options.differential)options.dash=['t','both'].includes(options.dash)?'t':'none';
  paintOptions();pop.querySelector('[data-opt="'+k+'"]').focus({preventScroll:true});
 }
};
function validEye(){
 const sub=tool==='bus'&&options?.eye&&options.subEye;
 if(sub&&!(sub.start>=0&&sub.start<sub.end&&sub.end<=1)){status('하위 Eye는 0 ≤ 시작 < 끝 ≤ 1이어야 합니다.');return false;}
 return true;
}
function validPhase(start=0){
 const input=pop.querySelector('[data-opt="phase"]');
 if(!input||tool==='arrow')return true;
 const phase=input.valueAsNumber;
 const high=Math.max(0,Math.min(MAX_PHASE,MAX_T-start-1/16));
 if(Number.isFinite(phase)&&phase>=0&&phase<=high)return true;
 const message='위상 지연은 0~'+high+' T 범위로 입력하세요. 1× 클럭에서 90°는 0.25 T입니다.';
 pop.hidden=false;input.setAttribute('aria-invalid','true');input.setCustomValidity(message);input.reportValidity();status(message);return false;
}
function reveal(b){
 const px=zoom(),width=scroller.clientWidth-board.querySelector('.name').offsetWidth;
 if(width<=0)return;
 const x=pos(b)*px,left=scroller.scrollLeft;
 if(x<left||x+Math.min(24,b.len*px)>left+width)scroller.scrollLeft=Math.max(0,x-Math.min(width/5,px));
}
function sanitize(o){
 const k=o.kind;
 if(k==='arrow'){ const o2={...o,label:String(o.label||'').slice(0,120),startLabel:String(o.startLabel||'').slice(0,24),endLabel:String(o.endLabel||'').slice(0,24)};delete o2.kind;return o2;}
 const v={...o,start:valid(o.start,0,MAX_T-1/16,0),len:valid(o.len,1/16,MAX_T,1),phase:valid(o.phase,0,MAX_PHASE,0),duty:valid(o.duty,1,99,50),from:valid(o.from,0,1,0),to:valid(o.to,0,1,1)};
 if(k==='special'){
  v.gapScope=v.value==='|'?(['row','all'].includes(o.gapScope)?o.gapScope:undefined):undefined;
 }
 if(k==='special'&&v.value==='z')v.zStyle=o.zStyle==='step'?'step':'slope';
 if(k==='clock'){
  v.clockShape=o.clockShape==='slew'?'slew':'square';v.slew=valid(o.slew,1,45,ScratchTiming.DEFAULT_SLEW);
  v.differential=!!o.differential;v.dash=['none','t','c','both'].includes(o.dash)?o.dash:(v.differential?'c':'none');
  if(!v.differential){v.dash=['t','both'].includes(v.dash)?'t':'none';v.diffMode='clock';}
 }
 if(k==='signal')v.slew=valid(o.slew,0,100,0);
 if(k==='bus'){
  v.eye=!!o.eye;
  v.subEye=v.eye&&o.subEye?{...o.subEye,label:String(o.subEye.label||'').slice(0,120)}:null;
 }
 v.phase=Math.min(v.phase,MAX_T-v.start-1/16);v.len=Math.min(v.len,MAX_T-pos(v));v.value=String(v.value||'').slice(0,120);return v;
}
function candidate(p,q=p){
 const drag=p.time!==q.time, step=snap();
 const len=drag?Math.abs(q.time-p.time)+step:valid(options.len,1/16,MAX_T,1);
 const start=drag?Math.min(p.time,q.time):Math.max(0,Math.round((p.rawTime-len/2-options.phase)/step)*step);
 return {...sanitize({...options,id:'draft',start,len}),...(['text','pwl'].includes(tool)&&p.offset?{offset:p.offset}:null)};
}
function occupied(b,i,except=null){
 return !isOverlay(b)&&st.lanes[i]?.blocks.some(a=>a.id!==except&&!isOverlay(a)&&pos(a)<end(b)-1e-8&&end(a)>pos(b)+1e-8);
}
function place(p,q=p){
 if(tool==='arrow'){
  if(!arrowStart){arrowStart=p;drawOverlay();status('화살표 끝점을 선택하세요.');return}
  if(arrowStart.i===p.i&&arrowStart.time===p.time&&arrowStart.offset===p.offset)return;
  const a=arrowStart;arrowStart=null;
  change(()=>{st.arrows.push({id:id(),a:arrowEndpoint(a),b:arrowEndpoint(p),...arrowOptions(options)});st.cycles=Math.max(st.cycles,Math.ceil(a.time),Math.ceil(p.time))});rememberTool(tool,options);if(!repeat)close();status('화살표 배치 완료');return;
 }
 const b=candidate(p,q);
 if(!validPhase(b.start)||!validEye())return;
 if(occupied(b,p.i)){status('해당 구간에 이미 블록이 있어요.');return}
 hover=null;b.id=id();
 change(()=>{row(p.i).blocks.push(b);st.cycles=Math.max(st.cycles,Math.ceil(end(b)))});rememberTool(b.kind,sanitize(options));if(!repeat)close();reveal(b);status(pos(b)+' T에 '+kinds[b.kind][0]+' 배치');
}
function cropped(){
 const rowIndex=new Map(st.lanes.map((l,i)=>[l.id,i]));
 let first=Infinity,last=-1,lo=Infinity,hi=-Infinity;
 const mark=(i,a,b)=>{first=Math.min(first,i);last=Math.max(last,i);lo=Math.min(lo,a);hi=Math.max(hi,b)};
 st.lanes.forEach((l,i)=>l.blocks.forEach(b=>mark(i,b.kind==='clock'&&b.phase>0?b.start:pos(b),end(b))));
 st.arrows.forEach(a=>[a.a,a.b].forEach(p=>mark(rowIndex.get(p.lane),p.time,p.time)));
 for(const a of st.annotations||[])for(const p of [a.a,a.b,a.at].filter(Boolean)){
  if(a.kind==='gap')continue; // A break mark never changes the data's crop or clock phase.
  const t=a.kind==='text'?Math.max(0,Math.min(p.time,st.cycles)):p.time;
  mark(rowIndex.get(p.lane),t,t);
 }
 if(st.display?.axis==='marks'&&last>=0)for(const t of Object.values(st.marks||{})){lo=Math.min(lo,t);hi=Math.max(hi,t);}
 if(last<0)return null;
 const span=Math.max(1/16,hi-lo),shift=p=>({...p,time:p.time-lo});
 return {origin:lo,span,cycles:Math.ceil(span),display:st.display,marks:st.marks,groups:st.groups,
  lanes:st.lanes.slice(first,last+1).map(l=>({...l,blocks:l.blocks.map(b=>({...b,start:b.start-lo}))})),
  arrows:st.arrows.map(a=>({...a,a:shift(a.a),b:shift(a.b)})),
  annotations:(st.annotations||[]).map(a=>a.at?{...a,at:shift(a.at)}:{...a,a:shift(a.a),b:shift(a.b)})};
}
function rulerTicks(left){
 const px=zoom(),first=Math.max(0,Math.floor(left/px)-2),last=Math.min(cols-1,Math.ceil((left+(scroller.clientWidth||1366))/px)+2);
 if(st.display?.axis==='none')return '';
 if(st.display?.axis==='marks')return Object.entries(st.marks||{}).filter(([,t])=>t>=first&&t<=last).sort((a,b)=>a[1]-b[1]).map(([name,t])=>'<span style="left:'+t*px+'px">'+esc(name)+'</span>').join('');
 return Array.from({length:last-first+1},(_,j)=>{const i=first+j;return '<span style="left:'+i*px+'px">'+i+'</span>'}).join('');
}
const ACTIVE_TOP=18,EMPTY_GROUP_H=28,ADD_H=36;
let layout=[], groupBars=[], emptyGroups=[], topBand=0, contentTop=0, canvasHeight=ADD_H;
const fallbackGap=()=>st.display?.gapPt??7.5;
const rowGap=i=>i+1<st.lanes.length?(st.lanes[i]?.gapAfterPt??fallbackGap()):0;
function groupStructure(groups=catalog()){
 const paths=st.lanes.map(l=>chain(l.group?.id,groups)),members=new Map(),siblings=new Map();
 for(const g of groups.values()){
  const parent=g.parent||null;
  if(!siblings.has(parent))siblings.set(parent,[]);
  siblings.get(parent).push(g);
 }
 paths.forEach((path,i)=>path.forEach(g=>{
  const found=members.get(g.id);
  if(found)found.last=i;else members.set(g.id,{first:i,last:i});
 }));
 const anchorIndex=new Map(st.lanes.map((l,i)=>[l.id,i]));
 function insertAt(key){
  const g=groups.get(key),current=members.get(key);
  if(current)return current.last+1;
  if(!g)return st.lanes.length;
  const parent=members.get(g.parent),anchor=anchorIndex.get(g.after);
  let i=g.after===null?(parent?.first??(g.parent?insertAt(g.parent):0)):
   anchor!=null?anchor+1:(parent?parent.last+1:g.parent?insertAt(g.parent):st.lanes.length);
  // An empty group with the same insertion anchor follows existing preceding siblings.
  for(const sibling of siblings.get(g.parent||null)||[]){
   if(sibling.id===key)break;
   const before=members.get(sibling.id);
   if(sibling.after===g.after&&before)i=Math.max(i,before.last+1);
  }
  if(parent)i=limit(i,parent.first,parent.last+1);
  return i;
 }
 return {paths,members,siblings,insertAt};
}
function groupBands(groups){
 const {paths,members,siblings}=groupStructure(groups),stack=[],bands=[],empty=[];
 paths.forEach((path,i)=>{
  while(stack.length&&stack.some((b,k)=>b.group!==path[k]))stack.pop();
  for(let depth=stack.length;depth<path.length;depth++){
   const band={group:path[depth],depth,first:i,last:i};
   bands.push(band);stack.push(band);
  }
  for(const band of stack)band.last=i;
 });
 function visit(parent,depth){
  for(const group of siblings.get(parent)||[]){
   if(!members.has(group.id))empty.push({group,depth});
   visit(group.id,depth+1);
  }
 }
 visit(null,0);
 return {bands,empty};
}
function makeLayout(){
 let top=0;
 layout=st.lanes.map((_,index)=>{
  const gap=rowGap(index)*4/3,row={top,bottom:top+R,center:top+R/2,gap};
  top+=R+gap;return row;
 });
 const {bands,empty}=groupBands(catalog());
 groupBars=bands;emptyGroups=empty;
 canvasHeight=top+EMPTY_GROUP_H*empty.length+ADD_H;
 // Leave breathing room only for objects actually extending above the first row.
 const yById=new Map(st.lanes.map((l,i)=>[l.id,layout[i].center]));
 const geo={x:t=>t*zoom(),y:key=>yById.get(key),rowHeight:R};
 let min=0;
 for(let i=0;i<st.lanes.length;i++)for(const b of st.lanes[i].blocks){
  if(!isOverlay(b))continue;
  const half=b.kind==='text'?Math.max(22,String(b.value).split(/\r\n?|\n/).length*15+6)/2:10;
  min=Math.min(min,layout[i].center+(b.offset||0)*R-half);
 }
 for(const a of st.arrows){
  const ya=yById.get(a.a.lane)+(a.a.offset||0)*R,yb=yById.get(a.b.lane)+(a.b.offset||0)*R;
  const center=['curve','curveEnd','curveStart','freeCurve'].includes(a.style)?ScratchNotes.curveHandle(a,geo)[1]:(ya+yb)/2-(ya===yb&&['step','elbow'].includes(a.style)?16:0);
  const label=a.style==='measure'?ScratchNotes.measureLabel(a,geo)[1]-3-((a.label?.split(/\r\n?|\n/).length||1)*8):a.label?center-20-(a.label.split(/\r\n?|\n/).length-1)*7.5:center;
  min=Math.min(min,ya-1,yb-1,label);
 }
 contentTop=min<0?Math.ceil(4-min):0;
 topBand=0;syncTopBand();
}
function syncTopBand(){
 const next=Math.max(contentTop,layout.length&&tool==='arrow'&&!options?.id?ACTIVE_TOP:0),delta=next-topBand;
 if(!delta)return;
 topBand=next;
 for(const l of layout){l.top+=delta;l.bottom+=delta;l.center+=delta}
 board.style.setProperty('--top-band',topBand+'px');
 for(const layer of [$('#notes'),$('#notes-back')])layer?.setAttribute('height',canvasHeight+topBand);
}
function layoutAt(y){
 let lo=0,hi=layout.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(layout[mid].top<=y)lo=mid+1;else hi=mid;}
 return limit(lo-1,0,layout.length-1);
}
function existingAt(y){
 const last=st.lanes.length-1,i=Math.min(last,layoutAt(y)),j=Math.min(last,i+1);
 return Math.abs(layout[j].center-y)<Math.abs(layout[i].center-y)?j:i;
}
const endpointY=p=>layout[p.i].center+(p.offset||0)*R;
function positionOnLane(y){
 const i=existingAt(y);
 return {i,offset:+((y-layout[i].center)/R).toFixed(4)};
}
function gapMarkup(l,i){
 if(!l||i+1>=st.lanes.length)return '';
 const pt=rowGap(i),label=(i+1)+'번째 행 아래 간격 설정';
 return '<div class="row-gap" style="--gap:'+pt*4/3+'px"><div class="name"><button type="button" class="gap-target" data-gap-edit="'+i+'" aria-label="'+label+'" title="'+label+' · '+pt+' pt"></button></div><div class="track gap-track" data-gap-track="'+i+'"></div></div>';
}
function renderGrid(){
 cols=Math.min(MAX_T,Math.max(cols,st.cycles+8,Math.ceil(scroller.clientWidth/zoom())+1));
 makeLayout();
 board.classList.toggle('arrow-mode',tool==='arrow'&&!options?.id);
 const px=zoom(),step=snap();const left=scroller.scrollLeft,top=scroller.scrollTop;
 board.style.setProperty('--top-band',topBand+'px');
 board.style.setProperty('--group-depth',String(groupBars.reduce((d,b)=>Math.max(d,b.depth+1),0)));
 board.style.setProperty('--major',px+'px');board.style.setProperty('--minor',px*step+'px');board.style.setProperty('--width',(px*cols)+'px');
 board.innerHTML='<div class="ruler"><div class="name muted">신호</div><div class="ticks">'+rulerTicks(left)+'</div></div><div class="top-band"><div class="name"></div><div class="track"></div></div>'
 +st.lanes.map((l,i)=>{
   const name=l.name;
   const pair=ScratchTiming.differentialNames(l),caption=pair?
    '<div class="diff-names">'+pair.map((v,k)=>'<button type="button" data-diff-row="'+i+'" data-diff-side="'+k+'" aria-label="'+(k?'아래':'위')+' 차동 신호 이름: '+esc(v)+'" title="'+esc(v)+' · 더블클릭해 편집">'+esc(v)+'</button>').join('')+'</div>':
    '<textarea rows="1" class="row-name" aria-label="신호 이름" data-row="'+i+'" maxlength="48" style="--name-lines:'+Math.min(3,name.split('\n').length)+'">'+esc(name)+'</textarea>';
   const grip=l?'<button type="button" class="row-grip" data-reorder="'+i+'" aria-label="'+esc(name)+' 순서 이동" title="드래그하여 행 이동 또는 그룹에 배치 · ↑↓로 행 이동 · Ctrl+C/V로 복사·붙여넣기">'+sim('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01')+'</button>':'';
   return '<div class="lane"><div class="name" data-lane-index="'+i+'"'+(l.group?' data-member-group="'+esc(l.group.id)+'" title="소속 그룹: '+esc(l.group.name)+'"':'')+'>'+grip+caption+('<button type="button" data-remove="'+l.id+'" aria-label="신호 행 삭제" title="신호 행 삭제">×</button>')+'</div><div class="track" data-row-track="'+i+'">'+(l?.blocks||[]).filter(b=>!isOverlay(b)).map(b=>blockHTML(b,px)).join('')+'</div></div>'+gapMarkup(l,i);
 }).join('')+emptyGroups.map(emptyGroupRow).join('')+'<div class="root-add"><div class="name"><button type="button" data-add-root aria-label="신호 또는 그룹 추가" title="신호 또는 그룹 추가">＋</button></div><div class="track"></div></div><div class="blank-canvas"><div class="name"></div><div class="track"></div></div>'+
 groupBars.map(groupBar).join('')+'<svg id="notes-back" xmlns="'+NS+'" width="'+(px*cols)+'" height="'+(canvasHeight+topBand)+'"></svg><svg id="notes" xmlns="'+NS+'" width="'+(px*cols)+'" height="'+(canvasHeight+topBand)+'"></svg><div id="selection"></div><div id="placement" hidden></div><div id="row-drop-line" hidden></div>';
 scroller.scrollLeft=left;scroller.scrollTop=top;drawOverlay();drawPlacement();
}
function render(){
 renderGrid();paintGroupHighlight();
 $('#name').value=st.name;
 $('#time-axis').value=st.display?.axis??'numeric';
 $('#signal-font-pt').value=st.display?.fontPt??'';
 $('#signal-gap-pt').value=st.display?.gapPt??'';
 $('#undo').disabled=!history.length;$('#redo').disabled=!future.length;
 const mount=$('#WaveDrom_Display_0'), p=cropped(), empty=!p;
 previewProject=p;mount.classList.toggle('empty',empty);$('#preview-wrap').classList.toggle('empty',empty);previewSVG=null;
 if(empty)mount.textContent='신호를 배치하면 여기에 타이밍도가 표시됩니다.';
 else if(p.cycles>512||p.lanes.length*p.cycles>16000)mount.textContent='미리보기 범위가 너무 넓습니다. 프로젝트 전체는 저장할 수 있습니다.';
 else try{previewSVG=ScratchTiming.render(mount,p)}catch(e){mount.textContent='미리보기 오류: '+e.message;console.error(e)}
 for(const id of ['popout','copy-png'])$('#'+id).disabled=!previewSVG;
 if(!previewSVG){$('#export-menu').hidden=true;$('#exports').setAttribute('aria-expanded','false')}
 $('#exports').disabled=!previewSVG;
 $('#popout').title=previewSVG?'현재 타이밍도를 새 창에서 보기':'미리 볼 타이밍도가 먼저 필요합니다.';
 syncPopout();
}
window.addEventListener('resize',()=>{inlineInput?.blur();closeAddMenu();renderGrid()});
scroller.onscroll=()=>{
 inlineInput?.blur();
 const w=scroller.clientWidth;
 const x=w>0&&scroller.scrollWidth-scroller.scrollLeft-w<zoom()*5&&cols<MAX_T;
 if(x){cols+=24;renderGrid()}else $('#board .ticks').innerHTML=rulerTicks(scroller.scrollLeft);
 if(!addMenu.hidden)positionAddMenu();
};
function drawPlacement(){
 const el=$('#placement');if(!el)return;
 el.style.removeProperty('--bus');
 el.classList.toggle('moving',gesture?.type==='move'||gesture?.type==='resize'||gesture?.type==='palette');
 if(gesture?.type==='move'){
  const d=gesture.destination;el.hidden=!d?.b||gesture.inTrash;if(el.hidden)return;
  const px=zoom();
  Object.assign(el.style,{left:(pos(d.b)*px)+'px',top:(layout[d.i].top+9+(d.b.offset||0)*R)+'px',width:d.b.len*px+'px'});
  el.classList.toggle('occupied',d.blocked);return;
 }
 if(gesture?.type==='resize'){
  const g=gesture,b=g.draft||g.item, px=zoom();
  Object.assign(el.style,{left:(pos(b)*px)+'px',top:(layout[g.i].top+9+(b.offset||0)*R)+'px',width:b.len*px+'px'});
  el.hidden=false;el.classList.remove('occupied');return;
 }
 const from=gesture?.type==='place'?gesture.p:hover;
 el.hidden=!from||!tool||tool==='arrow'||!!options?.id;if(el.hidden)return;
 const b=candidate(from,hover||from),px=zoom();
 if(b.kind==='bus')el.style.setProperty('--bus',busPaint(b));
 Object.assign(el.style,{left:(pos(b)*px)+'px',top:(layout[from.i].top+9+(b.offset||0)*R)+'px',width:b.len*px+'px'});
 el.classList.toggle('occupied',!!occupied(b,from.i));
}
const noteGeo=()=>({x:t=>t*zoom(),y:l=>layout[typeof l==='number'?l:st.lanes.findIndex(x=>x.id===l)]?.center,rowHeight:R, rowEdges:l=>{const r=layout[st.lanes.findIndex(x=>x.id===l)];return r?[r.top,r.bottom]:null;}});
function drawOverlay(draft=gesture?.destination?.arrow&&!gesture.inTrash?gesture.destination.arrow:null){
 const n=$('#notes'),back=$('#notes-back');if(!n||!back)return;
 syncTopBand();
 board.classList.toggle('arrow-mode',tool==='arrow'&&!options?.id);
 const geo=noteGeo(),replace=['bend','arrow-tip','arrow-label'].includes(gesture?.type)?gesture.draft:null;
 n.replaceChildren();back.replaceChildren();
 ScratchNotes.draw(back,st,geo,{layer:'back',replace});
 ScratchNotes.draw(n,st,geo,{layer:'front',replace,draft});
 for(const layer of [n,back])for(const part of layer.querySelectorAll('[data-kind="arrow"] [stroke], [data-kind="arrow"] [fill]')){
  if(part.hasAttribute('data-measure-label-bg')||part.hasAttribute('data-arrow-label-drag'))continue;
  for(const attr of ['stroke','fill']){
   const color=part.getAttribute(attr);
   if(/^#[0-9a-f]{6}$/i.test(color)&&(attr!=='stroke'||!part.matches('text[paint-order]')))part.style.setProperty('--dark-arrow-'+attr,'color-mix(in srgb,'+color+' 50%,#d2e4fa)');
  }
 }
 function dot(p,r,cls){
  const [cx,cy]=ScratchNotes.xy({lane:p.i,time:p.time,offset:p.offset},geo);
  const e=document.createElementNS(NS,'circle');
  e.setAttribute('cx',cx);e.setAttribute('cy',cy);e.setAttribute('r',r);e.setAttribute('class',cls);n.append(e);
 }
 if(arrowStart)dot(arrowStart,3.5,'anchor-active');
 if(arrowHover&&(tool==='arrow'||gesture?.type==='arrow-tip')){
  for(const p of arrowHover.hints||[])dot(p,3,'anchor-hint');
  dot(arrowHover,4,'anchor-active');
 }
 paintSelection();
}
function paintSelection(){
 const n=$('#notes'),sel=$('#selection');if(!n||!sel)return;
 for(const g of board.querySelectorAll('[data-annotations] > [data-item]'))g.toggleAttribute('data-selected',g.dataset.item===selected);
 for(const grip of n.querySelectorAll('.note-grip,.bend-grip,.arrow-tip'))grip.remove();
 const item=getItem(selected);
 if(item&&isOverlay(item)){
  const i=st.lanes.indexOf(getBlockLane(item.id)),y=layout[i].center+(item.offset||0)*R;
  for(const [edge,t] of [['left',pos(item)],['right',end(item)]]){
   const grip=document.createElementNS(NS,'g'),r=document.createElementNS(NS,'rect'),mark=document.createElementNS(NS,'line');
   const x=t*zoom(),left=edge==='left';
   Object.assign(grip.dataset,{item:item.id,edge});grip.setAttribute('class','note-grip');
   for(const [k,v] of Object.entries({x:x+(left?-7:0),y:y-9,width:7,height:18,fill:'transparent','pointer-events':'all'}))r.setAttribute(k,v);
   for(const [k,v] of Object.entries({x1:x+(left?-2:2),x2:x+(left?-2:2),y1:y-4,y2:y+4,'pointer-events':'none'}))mark.setAttribute(k,v);
   grip.append(r,mark);n.append(grip);
  }
 }
 if(item?.a)for(const key of ['a','b']){
  const ar=gesture?.draft||item,[x,y]=ScratchNotes.arrowXY(ar,ar[key],noteGeo());
  const attached=!!ar[key].block,title=(key==='a'?'시작점':'끝점')+(attached?' · 블록에 연결됨':' · 끌어서 이동');
  const h=document.createElementNS(NS,'circle');
  for(const [k,v] of Object.entries({cx:x,cy:y,r:5,class:'arrow-tip','data-arrow-end':key,'data-item':item.id,'data-attached':attached,'aria-label':title}))h.setAttribute(k,v);
  const tip=document.createElementNS(NS,'title');tip.textContent=title;h.append(tip);n.append(h);
 }
 if(item?.a&&item.style==='freeCurve'){
  const [x,y]=ScratchNotes.curveHandle(gesture?.draft||item,noteGeo());
  const h=document.createElementNS(NS,'circle');
  for(const [k,v] of Object.entries({cx:x,cy:y,r:5,class:'bend-grip','data-bend-id':item.id,'aria-label':'곡률 조절'}))h.setAttribute(k,v);
  n.append(h);
 }
 if(!range){sel.replaceChildren();return;}
 const {a,b,c,d,anchor,step}=range,px=zoom(),w=(b-a)*px,h=layout[d].bottom-layout[c].top;
 const x=(anchor.time-a)*px,y=layout[anchor.i].top-layout[c].top;
 const fill=w>step*px||h>R
  ?'<path fill-rule="evenodd" d="M0 0H'+w+'V'+h+'H0Z M'+x+' '+y+'h'+step*px+'v'+R+'h-'+step*px+'Z"/>':'';
 sel.innerHTML='<svg class="selection" aria-hidden="true" style="left:'+a*px+'px;top:'+layout[c].top+'px" width="'+w+'" height="'+h+'">'+fill+'</svg>';
}
function point(e,clamp=false,nearest=false){
 const t=board.querySelector('.track');if(!t||!layout.length||(!clamp&&e.target?.closest?.('.empty-group-row,.root-add')&&tool!=='arrow'))return null;
 if(!clamp&&scroller.clientWidth>0){const b=scroller.getBoundingClientRect();
  if(e.target?.closest?.('.name'))return null;
  if(e.clientX<b.left||e.clientX>=b.left+scroller.clientWidth||e.clientY<board.querySelector('.ruler').getBoundingClientRect().bottom||e.clientY>=b.top+scroller.clientHeight)return null;
 }
 const bounds=t.getBoundingClientRect(),x=(e.clientX-bounds.left)/zoom(),rawY=e.clientY-bounds.top;
 if(!clamp&&(x<0||x>cols+.001||rawY<0||rawY>layout.at(-1).bottom+R*2.5))return null;
 if(!clamp&&scroller.clientWidth>0&&e.clientX<scroller.getBoundingClientRect().left+board.querySelector('.name').offsetWidth)return null;
 const i=layoutAt(rawY),q=snap(),time=limit((nearest?Math.round(x/q):Math.floor(x/q))*q,0,nearest?cols:cols-q);
 return {i,time,rawTime:x,rawY,inGap:rawY<layout[i].top||rawY>=layout[i].bottom};
}
function placementPoint(e,kind=tool,clamp=false){
 const p=point(e,clamp);if(!p)return null;
 if((kind==='text'||kind==='pwl')&&(p.inGap||p.i>=st.lanes.length)){
  const q=positionOnLane(p.rawY);
  if(Math.abs(q.offset)>3)return null;
  return {...p,...q};
 }
 return p.inGap&&!clamp?null:p;
}
function anchorPoint(block,anchor){
 const at=pos(block),width=block.len,half=isOverlay(block)?11:17.5,mid=isOverlay(block)?0:-1.5;
 return {time:anchor==='left'?at:anchor==='right'?at+width:at+width/2,
  offset:limit((block.offset||0)+(mid+(anchor==='top'?-half:anchor==='bottom'?half:0))/R,-3,3)};
}
function arrowEndpoint(p){
 return {lane:st.lanes[p.i].id,time:p.time,offset:p.offset||0,...(p.block?{block:p.block,anchor:p.anchor}:null)};
}
function syncAnchors(project=st){
 if(!project.arrows.some(a=>a.a.block||a.b.block))return;
 const blocks=new Map(project.lanes.flatMap(l=>l.blocks.map(b=>[b.id,[l.id,b]])));
 for(const arrow of project.arrows)for(const p of [arrow.a,arrow.b]){
  if(!p.block)continue;
  const entry=blocks.get(p.block);
  if(entry){const [lane,b]=entry;Object.assign(p,{lane,...anchorPoint(b,p.anchor)});project.cycles=Math.max(project.cycles,Math.ceil(p.time));}
  else{delete p.block;delete p.anchor;}
 }
}
function arrowPoint(e,start=arrowStart,prefs=options,shift=0,relink=false){
 const p=point(e,false,true);if(!p)return null;
 if(shift){p.rawTime=Math.max(0,p.rawTime-shift);p.time=limit(Math.round(p.rawTime/snap())*snap(),0,cols);}

 const q=positionOnLane(p.rawY);
 if(Math.abs(q.offset)>3)return null;
 const pick={...p,...q};
 if(prefs?.magnet==='free'||relink&&e.altKey)return {...pick,time:+p.rawTime.toFixed(4)};
 const hints=[], candidates=[];
 const push=(a,showAll=false)=>{
  const dx=(a.time-p.rawTime)*zoom(),dy=endpointY(a)-p.rawY,d=Math.hypot(dx,dy);
  if(d<=20||showAll)hints.push(a);
  if(d<=12)candidates.push([d,a]);
 };
 for(let i=Math.max(0,q.i-1);i<=Math.min(st.lanes.length-1,q.i+1);i++){
  for(const offset of [-.5,0,.5])if(i!==0||p.rawY>=layout[0].top||offset!==-.5)push({i,time:p.time,offset});
  if(layout[i].gap)push({i,time:p.time,offset:.5+layout[i].gap/2/R});
  for(const b of st.lanes[i].blocks){
   if(p.rawTime<pos(b)-20/zoom()||p.rawTime>end(b)+20/zoom())continue;
   for(const anchor of anchorKeys)push({i,...anchorPoint(b,anchor),block:b.id,anchor},i===q.i&&p.rawTime>=pos(b)&&p.rawTime<=end(b)&&Math.abs(p.rawY-layout[i].center-(b.offset||0)*R)<=R/2);
  }
 }
 candidates.sort((a,b)=>a[0]-b[0]+2*(Number(!!b[1].block)-Number(!!a[1].block)));
 const target=candidates[0]?.[1]||pick;
 if(!start||e.altKey||relink&&target.block&&prefs.style!=='measure')return {...target,hints};
 const y=endpointY(start), dx=(p.rawTime-start.time)*zoom(), dy=p.rawY-y;
 const axis=ScratchNotes.snapAxis(dx,dy,prefs.style==='measure');
 if(axis==='x'&&(target.i!==start.i||target.offset!==start.offset||target.time===start.time)){
  return {i:start.i,time:target.time===start.time?p.time:target.time,offset:start.offset,hints};
 }
 if(axis==='y'&&target.time!==start.time){
  // The selected Y stays snapped when possible; its off-axis block attachment cannot.
  return {i:target.i,time:start.time,offset:target.offset,hints};
 }
 return {...target,hints};
}
function bounds(p,q){const u=snap();const a=Math.min(p.time,q.time),b=Math.max(p.time,q.time)+u;return {a,b:Math.min(b,cols),c:Math.min(p.i,q.i),d:Math.max(p.i,q.i),anchor:p,step:u}}
const getBlockLane=id=>st.lanes.find(l=>l.blocks.some(b=>b.id===id));
const pointerX=e=>e.clientX+scroller.scrollLeft;
function resizeDraft(g,e){
 const b=g.item,q=snap(),d=Math.round((pointerX(e)-g.x)/(zoom()*q))*q;
 const start=pos(b),stop=end(b),min=Math.min(q,b.len);
 let low=b.phase,high=MAX_T;
 if(!isOverlay(b))for(const a of g.l.blocks){
  if(a===b||isOverlay(a))continue;
  if(end(a)<=start+1e-8)low=Math.max(low,end(a));
  if(pos(a)>=stop-1e-8)high=Math.min(high,pos(a));
 }
 if(g.edge==='left'){const a=limit(start+d,low,stop-min);return {...b,start:a-b.phase,len:stop-a};}
 return {...b,len:limit(stop+d,start+min,high)-start};
}
const trashIcon=sim('M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17');
trash.insertAdjacentHTML('afterbegin',trashIcon);
let tileTimer;
function hideDrag(absorb=false){
 const r=trash.getBoundingClientRect();
 trash.hidden=true;trash.classList.remove('hot');
 clearTimeout(tileTimer);
 if(absorb&&!tile.hidden){
  tile.classList.add('absorb');
  tile.style.transform='translate('+(r.left+r.width/2-tile.offsetWidth/2)+'px,'+(r.top+r.height/2-tile.offsetHeight/2)+'px) scale(.15)';
  tileTimer=setTimeout(()=>{tile.hidden=true;tile.classList.remove('absorb')},170);
 }else{tile.hidden=true;tile.classList.remove('absorb')}
}
function overTrash(e){
 if(trash.hidden)return false;
 const r=trash.getBoundingClientRect();
 return r.width>0&&r.height>0&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;
}
function destination(g,e){
 const b=g.item,q=b.a?point(e,false,true):placementPoint(e,b.kind);if(!q)return null;
 const dt=q.time-g.p.time;
 if(b.a){
  const dy=q.rawY-g.p.rawY;
  const points=[b.a,b.b].map(p=>{
   const y=noteGeo().y(p.lane)+(p.offset||0)*R+dy,{i,offset}=positionOnLane(y);
   return {lane:i,time:p.time+dt,offset};
  });
  if(points.some(p=>Math.abs(p.offset)>3||p.time<0||p.time>cols))return null;
  return {arrow:{...b,id:null,a:points[0],b:points[1]},same:dy===0&&dt===0};
 }
 const next={...b,start:limit(b.start+dt,0,MAX_T-1/16),...(isOverlay(b)?{offset:q.offset||0}:null)};
 const blocked=end(next)>MAX_T||occupied(next,q.i,b.id);
 return {b:next,i:q.i,blocked,same:q.i===st.lanes.indexOf(g.l)&&next.start===b.start&&(next.offset||0)===(b.offset||0)};
}
function updateMove(g,e){
 if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<4)return false;
 if(!g.active){
  g.active=true;hideDrag();trash.hidden=false;tile.innerHTML=blockFace(g.item);tile.hidden=false;
 }
 g.inTrash=overTrash(e);
 trash.classList.toggle('hot',g.inTrash);
 tile.style.transform='translate('+(e.clientX-tile.offsetWidth/2)+'px,'+(e.clientY-tile.offsetHeight/2)+'px) scale('+(g.inTrash?.76:1)+')';
 g.destination=g.inTrash?null:destination(g,e);
 return true;
}
let rowDrag=null;
function structureDrop(d){
 const hit=document.elementFromPoint?.(d.x,d.y);
 if(hit?.closest('#ungroup-target'))return {parent:null,slot:st.lanes.length,target:$('#ungroup-target')};
 const card=hit?.closest('[data-group-card]');
 if(card){
  const groups=d.groups??(d.groups=catalog());
  const {insertAt}=d.structure??(d.structure=groupStructure(groups));
  const key=card.dataset.groupCard;
  const runEnd=card.dataset.lastRow==null?insertAt(key):+card.dataset.lastRow+1;
  if(d.kind!=='group')return {parent:key,slot:runEnd,target:card};
  if(!d.targets.has(key))return null;
  const box=card.getBoundingClientRect(),edge=Math.min(14,box.height*.24);
  const side=d.y<box.top+edge?-1:d.y>box.bottom-edge?1:0;
  if(!side)return {parent:key,slot:runEnd,target:card};
  const parent=groups.get(key)?.parent||null;
  if(parent&&!d.targets.has(parent))return null;
  const first=card.dataset.firstRow;
  const slot=first==null?insertAt(key):side<0?+first:+card.dataset.lastRow+1;
  const y=side<0?box.top:box.bottom;
  return {parent,slot,y,reference:key,side};
 }
 const r=scroller.getBoundingClientRect(), ruler=$('#board .ruler').getBoundingClientRect();
 if(!hit||!board.contains(hit)||d.x<r.left||d.x>=r.right||d.y<ruler.bottom||d.y>=r.bottom)return null;
 const end=hit.closest('.root-add,.blank-canvas');
 if(end)return {parent:null,slot:st.lanes.length,y:$('.root-add').getBoundingClientRect().top};
 if(!layout.length)return null;
 const boardTop=board.getBoundingClientRect().top+ruler.height;
 const y=d.y-boardTop,i=layoutAt(y),row=layout[i],after=y>=row.center;
 // Over a separator use whichever row the pointer is nearest to, including a change of scope.
 const lower=after&&layout[i+1]&&y>(row.bottom+layout[i+1].top)/2;
 const parent=st.lanes[i+(lower?1:0)].group?.id||null;
 if(d.kind==='group'&&parent&&!d.targets.has(parent))return null;
 return {parent,slot:i+(after?1:0),y:boardTop+(after?row.bottom:row.top)};
}
function reorderRow(key,to){
 const from=st.lanes.findIndex(l=>l.id===key);
 if(from<0||to===from||to<0||to>=st.lanes.length)return;
 assignGroup(key,st.lanes[to].group?.id||null,to+(to>from?1:0));
}
function clearRowDrag(){
 if(!rowDrag)return;
 const {frame,id,capture=board}=rowDrag;rowDrag=null;
 cancelAnimationFrame(frame);
 board.classList.remove('reordering');
 $('.workspace').classList.remove('dragging-row');
 $('#ungroup-target').hidden=true;
 document.querySelector('[data-drop-hot]')?.removeAttribute('data-drop-hot');
 for(const card of board.querySelectorAll('[data-group-dragging]'))card.removeAttribute('data-group-dragging');
 $('#row-drop-line').hidden=true;
 board.querySelector('.row-dragging')?.classList.remove('row-dragging');
 if(capture.hasPointerCapture?.(id))capture.releasePointerCapture(id);
}
function paintRowDrag(){
 const d=rowDrag;
 if(!d?.active)return;
 const r=scroller.getBoundingClientRect(),ruler=$('#board .ruler').getBoundingClientRect();
 if(d.x>=r.left&&d.x<r.right&&d.y>=r.top&&d.y<r.bottom){
  if(d.y<ruler.bottom+22)scroller.scrollTop-=12;
  else if(d.y>r.bottom-22)scroller.scrollTop+=12;
 }
 const drop=structureDrop(d),target=drop?.target,hot=document.querySelector('[data-drop-hot]');
 if(hot!==target){hot?.removeAttribute('data-drop-hot');target?.setAttribute('data-drop-hot','')}
 const line=$('#row-drop-line'),sameRow=d.kind!=='group'&&(st.lanes[d.from].group?.id||null)===drop?.parent&&(drop.slot===d.from||drop.slot===d.from+1);
 line.hidden=drop?.y==null||sameRow;
 if(!line.hidden){
  line.style.top=(drop.y-board.getBoundingClientRect().top)+'px';
  line.dataset.groupScope=drop.parent?'group':'root';
 }
 if(d.kind==='group')for(const card of board.querySelectorAll('[data-group-card="'+d.key+'"]'))card.setAttribute('data-group-dragging','');
 else board.querySelector('[data-reorder="'+d.from+'"]')?.closest('.lane').classList.add('row-dragging');
 d.frame=requestAnimationFrame(paintRowDrag);
}
board.addEventListener('lostpointercapture',e=>{if(rowDrag?.id===e.pointerId)clearRowDrag()});
window.addEventListener('blur',clearRowDrag);
window.addEventListener('pointerdown',e=>{
 if(e.button===0&&range&&(!scroller.contains(e.target)||e.target.closest?.('.name,.ruler'))){range=null;drawOverlay()}
},true);
board.addEventListener('pointerdown',e=>{
 if(e.button!==0||rowDrag)return;
 if(e.target.closest('[data-add-root],[data-add-group]')&&document.activeElement?.matches('[data-row]')){
  e.preventDefault();return;
 }
 const groupGrip=e.target.closest('[data-group-move]');
 if(groupGrip){
  e.preventDefault();groupGrip.focus({preventScroll:true});
  rowDrag={kind:'group',key:groupGrip.dataset.groupMove,targets:allowableParents(groupGrip.dataset.groupMove),id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};
  return; // capture only a real drag, not the click that opens horizontal label editing
 }
 const grip=e.target.closest('[data-reorder]');
 if(grip){
  const from=+grip.dataset.reorder,key=st.lanes[from].id;
  e.preventDefault();inlineInput?.blur();
  if(document.activeElement?.matches('[data-row]'))document.activeElement.blur();
  board.querySelector('[data-reorder="'+from+'"]')?.focus({preventScroll:true});
  rowDrag={from,key,id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};
  board.setPointerCapture?.(e.pointerId);
  return;
 }
 if(e.target.closest('.name,.ruler,.group-band'))return;
 if(tool==='arrow'&&!options?.id){
  const p=arrowPoint(e);if(!p)return;
  e.preventDefault();board.focus({preventScroll:true});place(p);return;
 }
 const handle=e.target.closest('[data-bend-id]');
 if(handle){
  e.preventDefault();board.focus({preventScroll:true});
  const item=getItem(handle.dataset.bendId);
  if(item)gesture={type:'bend',item};
  return;
 }
 const itemEl=e.target.closest('[data-item]'),item=itemEl&&getItem(itemEl.dataset.item);
 const edge=e.target.closest('[data-edge]')?.dataset.edge;
 if(item&&(!(gapOverlay(options)&&!options.id))&&(edge||!tool||(!options?.id&&!['arrow','text','pwl'].includes(tool)))){
  e.preventDefault();board.focus({preventScroll:true});if(tool)close(tool==='arrow');selected=item.id;range=null;
  const p=point(e,true),l=item.a?null:getBlockLane(item.id);
  const tip=e.target.closest('[data-arrow-end]')?.dataset.arrowEnd;
  if(item.a&&(tip||e.target.closest('[data-arrow-label-drag]'))){
   gesture={type:tip?'arrow-tip':'arrow-label',key:tip,p,item,x:e.clientX,y:e.clientY,id:e.pointerId};
   // Do not capture here: a stationary double click still edits the label.
  }else gesture=l&&edge?{type:'resize',i:st.lanes.indexOf(l),x:pointerX(e),edge,item,l}:{type:'move',p,x:e.clientX,y:e.clientY,item,l};
  board.querySelectorAll('.block').forEach(el=>el.setAttribute('aria-pressed',el.dataset.item===selected));paintSelection();drawPlacement();return
 }
 const p=placementPoint(e);if(!p)return;
 e.preventDefault();board.focus({preventScroll:true});
 if(tool){if(options?.id){close();return;} if(tool==='arrow'){place(p);return;} hover=p;gesture={type:'place',p};drawPlacement();return;}
 const prior=range,same=prior?.anchor.i===p.i&&prior?.anchor.time===p.time;
 const anchor=e.shiftKey&&prior?prior.anchor:p;
 selected=null;board.querySelectorAll('.block').forEach(el=>el.setAttribute('aria-pressed','false'));
 gesture={type:'range',p:anchor,toggle:!e.shiftKey&&same,prior,extended:false};
 range=bounds(anchor,p);drawOverlay();
});
function paletteDrag(g,e){
 if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<4)return false;
 if(!g.active){
  g.active=true;selected=range=null;
  if(tool!==g.kind||options?.id)showTool(g.kind);
  pop.hidden=true;board.focus({preventScroll:true});
  board.querySelectorAll('.block[aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'));
  drawOverlay();
 }
 hover=placementPoint(e);drawPlacement();return true;
}
let ignorePaletteClick=false;
function bendDraft(item,e){
 const p=point(e,true);if(!p)return item;
 const bend=+limit(ScratchNotes.bendAt(item,noteGeo(),p.rawTime*zoom(),p.rawY),-3,3).toFixed(3);
 return {...item,bend};
}
function arrowEditDraft(g,e){
 if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<4&&!g.active)return null;
 g.active=true;
 const ar=g.item;
 if(g.type==='arrow-label'){
  const p=point(e,true);if(!p)return null;
  const old=ar.labelOffset;
  return {...ar,labelOffset:{t:+limit((old?.t||0)+p.rawTime-g.p.rawTime,-MAX_T,MAX_T).toFixed(4),
   y:+limit((old?.y||0)+(p.rawY-g.p.rawY)/R,-MAX_ROWS*4,MAX_ROWS*4).toFixed(4)}};
 }
 const other=ar[g.key==='a'?'b':'a'],o={...other,i:st.lanes.findIndex(l=>l.id===other.lane)};
 const p=arrowHover=arrowPoint(e,o,ar,ar.waveNodes?.15:0,true);
 if(!p||p.time===o.time&&Math.abs(endpointY(p)-endpointY(o))<1e-6)return null;
 return {...ar,[g.key]:arrowEndpoint(p)};
}
window.addEventListener('pointermove',e=>{
 if(rowDrag){
  const d=rowDrag;
  if(e.pointerId!==d.id)return;
  d.x=e.clientX;d.y=e.clientY;
  if(!d.active&&Math.hypot(d.x-d.startX,d.y-d.startY)>=4){
   d.active=true;board.classList.add('reordering');$('.workspace').classList.add('dragging-row');
   if(d.kind==='group'){closeLanePanel();board.setPointerCapture?.(d.id)}
   $('#ungroup-target').hidden=d.kind==='group'?!groupById(d.key)?.parent:!st.lanes[d.from].group;paintRowDrag();
  }
  return;
 }
 if(gesture?.type==='bend'){gesture.draft=bendDraft(gesture.item,e);drawOverlay();return}
 if(['arrow-tip','arrow-label'].includes(gesture?.type)){if(gesture.id===e.pointerId){gesture.draft=arrowEditDraft(gesture,e);drawOverlay();}return;}
 if(gesture?.type==='palette'){paletteDrag(gesture,e);return}
 if(gesture?.type==='move'){if(updateMove(gesture,e)){drawPlacement();if(gesture.item.a)drawOverlay()}return}
 if(gesture?.type==='resize'){gesture.draft=resizeDraft(gesture,e);drawPlacement();return}
 if(gesture?.type==='range'){
  const q=point(e,true);
  if(q){const p=gesture.p;gesture.extended ||= q.i!==p.i||q.time!==p.time;range=bounds(p,q);drawOverlay()}
  return;
 }
 if(tool==='arrow'&&!options?.id){
  arrowHover=arrowPoint(e);
  const raw=p=>({lane:p.i,time:p.time,offset:p.offset});
  drawOverlay(arrowStart&&arrowHover?{a:raw(arrowStart),b:raw(arrowHover),...arrowOptions(options)}:null);
 }
 if(tool&&tool!=='arrow'&&!options?.id){hover=e.target instanceof Node&&board.contains(e.target)?placementPoint(e):gesture?.type==='place'?placementPoint(e):null;drawPlacement()}

});
window.addEventListener('pointerup',e=>{
 if(rowDrag){
  if(e.pointerId!==rowDrag.id)return;
  const d=rowDrag,drop=d.active?structureDrop({...d,x:e.clientX,y:e.clientY}):null;
  clearRowDrag();
  if(drop){
   if(d.kind==='group')nestGroup(d.key,drop.parent,drop);
   else assignGroup(d.key,drop.parent,drop.slot);
  }
  return;
 }
 const g=gesture;
 if(['arrow-tip','arrow-label'].includes(g?.type)){
  if(e.pointerId!==g.id)return;
  const patch=arrowEditDraft(g,e),key=g.key||'labelOffset';
  gesture=arrowHover=null;
  if(patch&&JSON.stringify(g.item[key])!==JSON.stringify(patch[key])){
   change(()=>{g.item[key]=patch[key];if(g.key)st.cycles=Math.max(st.cycles,Math.ceil(patch[key].time));});
  }else if(g.active)drawOverlay();
  return;
 }
 if(g?.type==='palette'){
  const dragged=paletteDrag(g,e);gesture=null;
  if(dragged){
   ignorePaletteClick=true;setTimeout(()=>{ignorePaletteClick=false},0);
   const q=hover;hover=null;
   if(q)place(q);
   else if(!repeat)close();
   drawPlacement();
  }
  return;
 }
 gesture=null;
 if(g?.type==='bend'){
  if(g.draft&&g.draft.bend!==(g.item.bend??-.45))change(()=>g.item.bend=g.draft.bend);
  else drawOverlay();
  return;
 }
 if(g?.type==='range'){
  const q=point(e,true)||g.p;
  range=g.toggle&&!g.extended&&q.i===g.p.i&&q.time===g.p.time?null:bounds(g.p,q);
  drawOverlay();return;
 }
 if(g?.type==='resize'){
  const b=resizeDraft(g,e);
  drawPlacement();
  if(b.start!==g.item.start||b.len!==g.item.len){
   change(()=>{Object.assign(g.item,b);st.cycles=Math.max(st.cycles,Math.ceil(end(b)))});status('길이: '+Number(b.len.toFixed(6))+' T');
  }
  return;
 }
 if(g?.type==='place'){const q=placementPoint(e);if(q)place(g.p,q);else hover=null;drawPlacement();return}if(g?.type!=='move'||!updateMove(g,e))return;
 hideDrag(g.inTrash);drawPlacement();
 if(g.inTrash){erase();return;}
 const d=g.destination;
 if(!d||d.blocked){drawOverlay();status(d?'다른 블록과 겹쳐 이동하지 않았습니다.':'이동을 취소했습니다.');return;}
 if(d.same){drawOverlay();return;}
 change(()=>{
  if(d.arrow){
   for(const k of ['a','b']){const p=d.arrow[k];g.item[k]=arrowEndpoint({i:p.lane,time:p.time,offset:p.offset});st.cycles=Math.max(st.cycles,Math.ceil(p.time))}
  }else{
   g.l.blocks=g.l.blocks.filter(b=>b!==g.item);g.item.start=d.b.start;if(isOverlay(g.item))g.item.offset=d.b.offset||0;row(d.i).blocks.push(g.item);st.cycles=Math.max(st.cycles,Math.ceil(end(d.b)));
  }
 });
});
window.addEventListener('pointercancel',e=>{if(rowDrag){if(e.pointerId===rowDrag.id)clearRowDrag();return}if(gesture?.type==='range')range=gesture.prior;gesture=null;hover=arrowHover=null;hideDrag();drawOverlay();drawPlacement()});
let inlineInput=null, commitInline=null, inlineComposing=false;
function beginInline(target,item){
 const field=item.a?'label':'value', original=item[field]||'';
 editInPlace(target,original,item.a?'화살표 라벨':item.kind==='bus'?'데이터 값':'텍스트',120,value=>{
  if(getItem(item.id)===item){change(()=>item[field]=value);status('텍스트 변경 완료');}
 },{selected:item.id,placeholder:item.a&&item.style==='measure'&&!original?(target.closest('[data-kind=arrow]')?.querySelector('[data-arrow-caption]')?.textContent||target.textContent):''});
}
function editInPlace(target,original,label,maxLength,apply,{selected:itemId=null,placeholder=''}={}){
 close(false);gesture=null;selected=itemId;range=null;paintSelection();
 const box=target.getBoundingClientRect(), viewport=scroller.getBoundingClientRect();
 const width=Math.min(Math.max(112,box.width+18),Math.max(112,viewport.width-8));
 const input=document.createElement('textarea');input.rows=Math.min(6,Math.max(2,original.split('\n').length));input.maxLength=maxLength;
 input.title='Enter: 줄바꿈 · Ctrl+Enter: 적용 · Esc: 취소';
 input.className='inline-caption';input.value=original;input.setAttribute('aria-label',label);input.placeholder=placeholder;
 const left=limit(box.left+box.width/2-width/2,viewport.left+4,Math.max(viewport.left+4,viewport.right-width-4));
 Object.assign(input.style,{left:left+'px',top:(box.top+box.height/2)+'px',width:width+'px'});
 function finish(commit){
  if(inlineInput!==input)return;
  inlineInput=commitInline=null;inlineComposing=false;const value=input.value;input.remove();
  if(commit&&value!==original)apply(value.slice(0,maxLength));
 }
 input.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(isSaveShortcut(e)){
   e.preventDefault();
   if(!inlineComposing&&!e.isComposing&&e.keyCode!==229){save();if(!inlineInput)board.focus({preventScroll:true});}
   else status('한글 입력을 마친 뒤 다시 저장하세요.');
   return;
  }
  if(inlineComposing||e.isComposing||e.keyCode===229)return;
  if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){e.preventDefault();finish(e.key==='Enter');board.focus({preventScroll:true});}
 });
 input.onblur=()=>finish(true);
 input.addEventListener('compositionstart',()=>{inlineComposing=true});
 input.addEventListener('compositionend',()=>{inlineComposing=false});
 document.body.append(input);inlineInput=input;commitInline=()=>finish(true);input.focus({preventScroll:true});input.select();
}
function editDifferential(target){
 const lane=st.lanes[+target.dataset.diffRow],side=+target.dataset.diffSide,pair=ScratchTiming.differentialNames(lane);
 if(!pair)return;
 editInPlace(target,pair[side],side?'아래 차동 신호 이름':'위 차동 신호 이름',48,value=>{
  const polarity=lane.diffOrder==='ct'?1-side:side;
  const name=value.trim()||(polarity?'CK_c':'CK_t');
  if(name!==pair[side]&&st.lanes.includes(lane)){
   const names=lane.diffOrder==='ct'?[...pair].reverse():[...pair];names[polarity]=name;change(()=>lane.differentialNames=names);status('차동 신호 이름 변경 완료');
  }
 });
}
board.ondblclick=e=>{
 const note=e.target.closest('[data-free-note]');
 if(note){e.preventDefault();showDiagram(note.dataset.freeNote);return;}
 const diff=e.target.closest('[data-diff-side]');
 if(diff){e.preventDefault();editDifferential(diff);return}
 const k=e.target.closest('[data-item]'), item=getItem(k?.dataset.item);
 if(!item||e.target.closest('[data-edge],[data-arrow-end]'))return;
 if(e.target.closest('[data-inline]')){e.preventDefault();beginInline(e.target.closest('[data-inline]'),item);return}
 selected=item.id;range=null;showTool(item.a?'arrow':item.kind,item);paintSelection();
};

board.onchange=e=>{const k=e.target.dataset.row;if(e.target.matches('input[data-row],textarea[data-row]')&&k!=null)change(()=>row(+k).name=e.target.value.trim().slice(0,48)||'Signal '+(+k+1))};
board.onclick=e=>{const k=e.target.dataset.remove;if(!k)return;change(()=>{
 if(st.lanes.find(l=>l.id===k)?.group)writeGroups(catalog());
 st.lanes=st.lanes.filter(l=>l.id!==k);st.arrows=st.arrows.filter(a=>a.a.lane!==k&&a.b.lane!==k);
 if(st.annotations)st.annotations=st.annotations.filter(a=>![a.a,a.b,a.at].some(p=>p?.lane===k));
 range=null;selected=null;
})};
const addMenu=$('#add-menu');
let addScope=null;
const MAX_GROUP_DEPTH=12;
let groupFocus=null;
const catalog=(p=st)=>ScratchTiming.groupCatalog(p);
const chain=(key,groups)=>ScratchTiming.groupChain(key,groups);
const groupById=key=>catalog().get(key);
function writeGroups(groups){
 delete st.emptyGroups;
 if(groups.size)st.groups=[...groups.values()];
 else delete st.groups;
}
function groupButtons(g){
 const label=esc(g.name);
 return '<button type="button" class="group-label" data-group-label="'+g.id+'" data-group-move="'+g.id+'" aria-label="'+label+' 그룹 편집 또는 드래그로 이동" title="'+label+' · 클릭해 편집, 드래그해 이동 · Ctrl+C/V로 복사·붙여넣기"><span>'+label+'</span></button>'+
 '<button type="button" data-add-group="'+g.id+'" aria-label="'+label+' 안에 신호 또는 그룹 추가" title="그룹 안에 추가">＋</button>';
}
function groupBar({group:g,depth,first,last}){
 const start=layout[first].top-topBand,height=layout[last].bottom-layout[first].top;
 return '<div class="group-band" style="--group-top:'+start+'px;--group-height:'+height+'px;--group-index:'+depth+'"><div class="group-card group-bar" data-group-card="'+g.id+'" data-depth="'+depth+'" data-first-row="'+first+'" data-last-row="'+last+'">'+groupButtons(g)+'</div></div>';
}
function emptyGroupRow({group:g,depth}){
 return '<div class="empty-group-row"><div class="name group-card empty-group-card" data-group-card="'+g.id+'" data-depth="'+depth+'" data-empty-group style="--indent:'+Math.min(depth,6)+'">'+groupButtons(g)+'</div><div class="track"></div></div>';
}
function paintGroupHighlight(){
 const groups=catalog();
 const highlighted=new Set();
 if(groupFocus)for(const g of groups.values())if(chain(g.id,groups).some(a=>a.id===groupFocus))highlighted.add(g.id);
 for(const label of board.querySelectorAll('[data-member-group]'))label.toggleAttribute('data-group-highlight',highlighted.has(label.dataset.memberGroup));
 for(const card of board.querySelectorAll('[data-group-card]'))card.toggleAttribute('data-group-selected',card.dataset.groupCard===groupFocus);
}
function allowableParents(key,groups=catalog()){
 const paths=[...groups.keys()].map(id=>chain(id,groups));
 let branch=1;
 for(const path of paths){
  const at=path.findIndex(g=>g.id===key);
  if(at!==-1)branch=Math.max(branch,path.length-at);
 }
 return new Set(paths.filter(path=>path.length+branch<=MAX_GROUP_DEPTH&&!path.some(g=>g.id===key)).map(path=>path.at(-1).id));
}
function moveGroup(key,parent,groups,drop={}){
 const g={...groups.get(key)};
 const structure=groupStructure(groups),slot=drop.slot??(parent?structure.insertAt(parent):st.lanes.length);
 const branch=[],remaining=[];
 let to=0;
 st.lanes.forEach((row,i)=>{
  if(structure.paths[i].some(p=>p.id===key))branch.push(row);
  else{remaining.push(row);if(i<slot)to++}
 });
 remaining.splice(to,0,...branch);st.lanes=remaining;
 if(parent)g.parent=parent;else delete g.parent;
 g.after=st.lanes[to-1]?.id??null;
 groups.set(key,g);
 if(drop.reference&&groups.has(drop.reference)){
  // Stable order for empty sibling groups that share a lane anchor.
  const values=[...groups.values()].filter(item=>item.id!==key);
  const index=values.findIndex(item=>item.id===drop.reference);
  values.splice(index+(drop.side>0?1:0),0,g);
  groups.clear();for(const item of values)groups.set(item.id,item);
 }
}
function nestGroup(key,parent,drop){
 const groups=catalog(),g=groups.get(key);
 if(!g||(parent&&!allowableParents(key,groups).has(parent)))return false;
 const structure=groupStructure(groups),current=structure.members.get(key);
 if((g.parent||null)===parent&&(!drop||(!drop.reference&&current&&drop.slot>=current.first&&drop.slot<=current.last+1)))return false;
 change(()=>{moveGroup(key,parent,groups,drop);writeGroups(groups);range=arrowStart=arrowHover=hover=null});
 board.querySelector('[data-group-label="'+key+'"]')?.focus({preventScroll:true});
 status(parent?g.name+' → '+groups.get(parent).name+' 하위 그룹':g.name+' 그룹을 최상위로 이동했습니다.');
 return true;
}
function assignGroup(laneKey,groupKey,slot){
 const l=st.lanes.find(l=>l.id===laneKey),groups=catalog(),group=groups.get(groupKey);
 if(!l||(groupKey&&!group))return;
 const from=st.lanes.indexOf(l),same=(l.group?.id||null)===groupKey;
 if(slot==null&&same)return;
 const target=slot??(group?groupStructure(groups).insertAt(group.id):st.lanes.length);
 const to=target-(from<target?1:0);
 if(same&&from===to)return;
 change(()=>{
  st.lanes.splice(from,1);st.lanes.splice(to,0,l);
  if(group)l.group={id:group.id,name:group.name};else delete l.group;
  writeGroups(groups);range=arrowStart=arrowHover=hover=null;
 });
 board.querySelector('[data-reorder="'+to+'"]')?.focus({preventScroll:true});
 status(same?(to+1)+'번째로 신호 행 이동 · Ctrl+Z로 복구':group?l.name+' → '+group.name+' 그룹에 배치됨':l.name+' 행을 그룹에서 뺐습니다.');
}
function closeLanePanel(restore=false){
 if(lanePanel.hidden)return;
 lanePanel.hidden=true;groupFocus=null;paintGroupHighlight();
 if(restore)(board.querySelector('[data-group-label="'+(lanePanel.dataset.groupId||'')+'"]')||board).focus({preventScroll:true});
 lanePanel.removeAttribute('data-group-id');
}
function openLanePanel(title,body){
 lanePanel.innerHTML='<header><h2>'+esc(title)+'</h2><button type="button" data-lane-close aria-label="닫기">×</button></header>'+body;
 lanePanel.hidden=false;
}
function closeAddMenu(restore=false){
 if(addMenu.hidden)return;
 const focus=addScope?.button;
 addScope=null;addMenu.hidden=true;
 if(restore)focus?.focus({preventScroll:true});
}
function positionAddMenu(){
 const button=addScope?.button,rect=button?.getBoundingClientRect(),visible=scroller.getBoundingClientRect();
 if(!button?.isConnected||rect.bottom<visible.top||rect.top>visible.bottom){closeAddMenu();return}
 if(button.closest('.group-bar')){
  const center=(Math.max(rect.top,visible.top)+Math.min(rect.bottom,visible.bottom))/2;
  addMenu.style.left=Math.max(4,Math.min(rect.right+4,innerWidth-addMenu.offsetWidth-4))+'px';
  addMenu.style.top=Math.max(4,Math.min(center-addMenu.offsetHeight/2,innerHeight-addMenu.offsetHeight-4))+'px';
  return;
 }
 addMenu.style.left=Math.max(4,Math.min(rect.left,innerWidth-addMenu.offsetWidth-4))+'px';
 addMenu.style.top=(rect.bottom+addMenu.offsetHeight+8<=innerHeight?rect.bottom+4:Math.max(4,rect.top-addMenu.offsetHeight-4))+'px';
}
function openAddMenu(button){
 const key=button.dataset.addGroup||null;
 if(document.activeElement?.matches('[data-row]')){
  document.activeElement.blur();
  if(!button.isConnected)button=board.querySelector(key?'[data-add-group="'+key+'"]':'[data-add-root]');
 }
 if(!button)return;
 if(addScope?.button===button){closeAddMenu(true);return}
 close();selected=range=null;drawOverlay();
 addScope={key,button};
 addMenu.hidden=false;positionAddMenu();
 if(!addMenu.hidden)addMenu.querySelector('button').focus({preventScroll:true});
}
function nextLabel(prefix,labels){
 const used=new Set(labels);
 let i=1;while(used.has(prefix+i))i++;
 return prefix+i;
}
function addItem(kind,key){
 const groups=catalog(),parent=groups.get(key);
 if(key&&!parent)return;
 if((kind==='signal'?st.lanes.length:groups.size)>=MAX_ROWS){status('신호와 그룹은 각각 '+MAX_ROWS+'개까지 만들 수 있습니다.');return}
 if(kind==='group'&&chain(key,groups).length>=MAX_GROUP_DEPTH){status('그룹을 더 깊게 만들 수 없습니다.');return}
 const {insertAt,members}=groupStructure(groups),at=key?insertAt(key):st.lanes.length;
 const label=kind==='signal'?nextLabel('Signal ',st.lanes.map(l=>l.name)):nextLabel('Group ',[...groups.values()].map(g=>g.name));
 closeAddMenu();
 if(kind==='signal'){
  const signal=lane(label);
  if(parent)signal.group={id:parent.id,name:parent.name};
  change(()=>st.lanes.splice(at,0,signal));
  const field=board.querySelector('[data-row="'+at+'"]')||board.querySelector('[data-lane-index="'+at+'"]');
  field?.focus({preventScroll:true});field?.scrollIntoView?.({block:'nearest',inline:'nearest'});
 }else{
  const idKey=id(),last=key?members.get(key)?.last:st.lanes.length-1;
  const item={id:idKey,name:label,after:st.lanes[last]?.id??null,...(parent?{parent:key}:{})};
  groups.set(idKey,item);change(()=>writeGroups(groups));
  const field=board.querySelector('[data-group-label="'+idKey+'"]');
  field?.focus({preventScroll:true});field?.scrollIntoView?.({block:'nearest',inline:'nearest'});
 }
 status(label+' 추가됨');
}
function showGroupCard(groupId){
 const groups=catalog(), group=groups.get(groupId);
 if(!group)return;close();groupFocus=groupId;paintGroupHighlight();
 const options=[['','최상위'],...[...allowableParents(groupId,groups)].map(id=>[id,groups.get(id).name])];
 openLanePanel('신호 그룹','<label>이름<textarea data-group-name rows="2" maxlength="48">'+esc(group.name)+'</textarea></label><label>상위 그룹'+opts('parent',group.parent||'',options)+'</label><div class="lane-panel-actions"><button type="button" data-group-action="ungroup">그룹 해제</button><button type="button" class="primary" data-group-action="rename">적용</button></div>');
 lanePanel.dataset.groupId=groupId;
}
function showLaneMenu(i,spacing=false){
 const l=st.lanes[i];if(!l)return;
 close();
 if(spacing){
  if(i+1>=st.lanes.length)return;
  openLanePanel('이 행 아래 간격','<p class="tip">'+esc(l.name)+' → '+esc(st.lanes[i+1].name)+'</p><label>간격 (pt)<input data-gap-row="'+i+'" type="number" min="0" max="72" step="0.5" value="'+rowGap(i)+'"></label><div class="lane-panel-actions"><button type="button" data-gap-default>기본값</button><button type="button" class="primary" data-gap-apply>적용</button></div>');
  lanePanel.querySelector('[data-gap-row]').focus({preventScroll:true});
 }else{
  const choices=[...catalog().values()].filter(g=>g.id!==l.group?.id).map(g=>[g.id,g.name]);
  openLanePanel('신호 행','<p class="tip">'+esc(l.name)+'</p>'+(choices.length?'<label>그룹'+opts('group-assignment',choices[0][0],choices)+'</label>':'')+'<div class="lane-panel-actions">'+(choices.length?'<button type="button" data-group-action="assign">그룹에 배치</button>':'')+(i+1<st.lanes.length?'<button type="button" data-gap-edit="'+i+'">이 행 아래 간격</button>':'')+(l.group?'<button type="button" data-group-action="remove">이 행만 그룹에서 빼기</button>':'')
   +(ScratchTiming.differentialNames(l)?'<button type="button" data-diff-order>차동 이름 순서 뒤집기</button>':'')+'</div>');
  lanePanel.dataset.laneId=l.id;lanePanel.querySelector('[data-opt],[data-gap-edit],[data-group-action],[data-diff-order],[data-lane-close]').focus({preventScroll:true});
 }
}
board.addEventListener('click',e=>{
 const plus=e.target.closest('[data-add-root],[data-add-group]'),label=e.target.closest('[data-group-label]'),gap=e.target.closest('[data-gap-edit]');
 if(plus){openAddMenu(plus);return}
 if(label)showGroupCard(label.dataset.groupLabel||label.dataset.groupMove);
 if(gap)showLaneMenu(+gap.dataset.gapEdit,true);
});
addMenu.onclick=e=>{
 const action=e.target.closest('[data-add-kind]')?.dataset.addKind;
 if(action&&addScope)addItem(action,addScope.key);
};
lanePanel.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.isComposing&&e.target.matches('[data-gap-row]')){e.preventDefault();lanePanel.querySelector('[data-gap-apply]').click()}
});
lanePanel.addEventListener('click',e=>{
 const node=e.target.closest('button');if(!node)return;
 if(node.matches('[data-lane-close]')){closeLanePanel(true);return}
 if(node.matches('[data-gap-edit]')){showLaneMenu(+node.dataset.gapEdit,true);return}
 if(node.matches('[data-gap-apply],[data-gap-default]')){
  const input=lanePanel.querySelector('[data-gap-row]'),l=st.lanes[+input.dataset.gapRow],value=input.valueAsNumber,reset=node.matches('[data-gap-default]');
  if(!l||(!reset&&(!Number.isFinite(value)||!input.checkValidity()))){input.reportValidity();return}
  closeLanePanel();change(()=>{if(reset)delete l.gapAfterPt;else l.gapAfterPt=value});return;
 }
 if(node.matches('[data-diff-order]')){
  const l=st.lanes.find(l=>l.id===lanePanel.dataset.laneId);
  if(l)change(()=>l.diffOrder=l.diffOrder==='ct'?'tc':'ct');
  closeLanePanel();return;
 }
 const action=node.dataset.groupAction;if(!action)return;
 const name=lanePanel.querySelector('[data-group-name]')?.value.trim();
 const groupId=lanePanel.dataset.groupId,laneId=lanePanel.dataset.laneId,groups=catalog();
 if(action==='rename'){
  if(!name){lanePanel.querySelector('[data-group-name]').focus({preventScroll:true});return}
  const parent=lanePanel.querySelector('[data-opt="parent"]').value||null;
  if(!groups.has(groupId)||(parent&&!allowableParents(groupId,groups).has(parent))){status('하위 그룹 안으로 이동할 수 없습니다.');return}
  closeLanePanel();change(()=>{
   if((groups.get(groupId).parent||null)!==parent)moveGroup(groupId,parent,groups);
   groups.set(groupId,{...groups.get(groupId),name});
   for(const l of st.lanes)if(l.group?.id===groupId)l.group={id:groupId,name};
   writeGroups(groups);
  });return;
 }
 const destination=lanePanel.querySelector('[data-opt="group-assignment"]')?.value;
 closeLanePanel();
 if(action==='assign'||action==='remove'){assignGroup(laneId,action==='assign'?destination:null);return}
 if(action==='ungroup'&&groups.has(groupId))change(()=>{
  const parent=groups.get(groups.get(groupId)?.parent);
  groups.delete(groupId);
  for(const g of groups.values())if(g.parent===groupId){const next={...g};if(parent)next.parent=parent.id;else delete next.parent;groups.set(g.id,next)}
  for(const l of st.lanes)if(l.group?.id===groupId){
   if(parent)l.group={id:parent.id,name:parent.name};else delete l.group;
  }
  writeGroups(groups);
 });
});
document.addEventListener('pointerdown',e=>{
 if(!lanePanel.hidden&&!e.target.closest('#lane-panel,[data-group-card],[data-gap-edit]'))closeLanePanel();
 if(!addMenu.hidden&&!e.target.closest('#add-menu,[data-add-root],[data-add-group]'))closeAddMenu();
},true);
function clipboardTarget(target){
 const group=target.closest?.('[data-group-label],[data-add-group]');
 if(group)return {group:group.dataset.groupLabel||group.dataset.addGroup};
 const i=target.closest?.('[data-lane-index]')?.dataset.laneIndex;
 return {lane:i!=null?st.lanes[+i]:null};
}
function copyStructure(target){
 const {group,lane}=target;
 if(!group&&!lane)return false;
 const groups=catalog();
 const branch=group?[...groups.values()].filter(g=>chain(g.id,groups).some(x=>x.id===group)):[];
 const branchIds=new Set(branch.map(g=>g.id));
 const lanes=lane?[lane]:st.lanes.filter(l=>branchIds.has(l.group?.id));
 const laneIds=new Set(lanes.map(l=>l.id)),blocks=new Set(lanes.flatMap(l=>l.blocks.map(b=>b.id)));
 const arrows=st.arrows.filter(a=>[a.a,a.b].every(p=>laneIds.has(p.lane)&&(!p.block||blocks.has(p.block))));
 clipboard=copy({group,groups:branch,lanes,arrows});
 status((lane?lane.name:groups.get(group)?.name)+' 복사함 · Ctrl+V로 붙여넣기');
 return true;
}
function pasteStructure(source,target){
 const groups=catalog(),{insertAt}=groupStructure(groups);
 // A copied group placed back on itself creates a sibling, not a recursive copy.
 const sibling=target.group&&target.group===source.group;
 const parent=(sibling?groups.get(target.group)?.parent:target.group)||target.lane?.group?.id||null;
 const index=target.lane?st.lanes.indexOf(target.lane)+1:target.group?insertAt(target.group):st.lanes.length;
 const branch=new Map(source.groups.map(g=>[g.id,g]));
 const depth=Math.max(0,...source.groups.map(g=>chain(g.id,branch).length));
 if(st.lanes.length+source.lanes.length>MAX_ROWS||groups.size+branch.size>MAX_ROWS||
    chain(parent,groups).length+depth>MAX_GROUP_DEPTH){
  status('신호 행, 그룹 개수 또는 그룹 깊이 한도를 초과했습니다.');return true;
 }
 const occupied=new Set([...groups.keys(),...st.lanes.flatMap(l=>[l.id,...l.blocks.map(b=>b.id)]),...st.arrows.map(a=>a.id)]);
 const fresh=()=>{let key;do{key=id()}while(occupied.has(key));occupied.add(key);return key;};
 const rows=new Map(source.lanes.map(l=>[l.id,fresh()]));
 const keys=new Map(source.groups.map(g=>[g.id,fresh()]));
 const blocks=new Map(source.lanes.flatMap(l=>l.blocks.map(b=>[b.id,fresh()])));
 const after=st.lanes[index-1]?.id??null;
 for(const group of source.groups){
  const next={...group,id:keys.get(group.id),after:rows.get(group.after)??after};
  const scope=keys.get(group.parent)||parent;
  if(scope)next.parent=scope;else delete next.parent;
  groups.set(next.id,next);
 }
 const lanes=source.lanes.map(l=>{
  const next={...copy(l),id:rows.get(l.id),blocks:l.blocks.map(b=>({...copy(b),id:blocks.get(b.id)}))};
  const scope=groups.get(keys.get(l.group?.id)||parent);
  if(scope)next.group={id:scope.id,name:scope.name};else delete next.group;
  return next;
 });
 const point=p=>({...p,lane:rows.get(p.lane),...(p.block?{block:blocks.get(p.block)}:null)});
 const arrows=source.arrows.map(a=>({...copy(a),id:fresh(),a:point(a.a),b:point(a.b)}));
 const allLanes=[...st.lanes.slice(0,index),...lanes,...st.lanes.slice(index)];
 const allArrows=[...st.arrows,...arrows];
 let cycles=st.cycles;
 for(const l of lanes)for(const b of l.blocks)cycles=Math.max(cycles,Math.ceil(end(b)));
 for(const a of arrows)cycles=Math.max(cycles,Math.ceil(a.a.time),Math.ceil(a.b.time));
 const project={...st,cycles,lanes:allLanes,arrows:allArrows,groups:[...groups.values()],emptyGroups:undefined};
 const payload={format:'ScratchDrom',version:1,project};
 try{
  readProject(payload);
  if(new Blob([JSON.stringify(payload)]).size>MAX_PROJECT_BYTES)throw Error('프로젝트가 8MB를 초과합니다.');
 }catch(error){status('붙여넣을 수 없습니다: '+error.message);return true}
 change(()=>{st.lanes=allLanes;st.arrows=allArrows;st.cycles=cycles;cols=Math.max(cols,Math.min(MAX_T,cycles+16));writeGroups(groups);range=selected=null;close(false)});
 const pasted=source.group?board.querySelector('[data-group-label="'+keys.get(source.group)+'"]'):board.querySelector('[data-reorder="'+index+'"]');
 pasted?.focus({preventScroll:true});pasted?.scrollIntoView({block:'nearest',inline:'nearest'});
 status(source.group?'그룹을 붙여넣었습니다.':'신호 행을 붙여넣었습니다.');
 return true;
}
function selectedBlocks(){
 if(!range){const b=getItem(selected),l=b&&getBlockLane(b.id);return l?[{b,i:st.lanes.indexOf(l)}]:[]}
 return st.lanes.flatMap((l,i)=>i<range.c||i>range.d?[]:l.blocks.filter(b=>pos(b)<range.b&&end(b)>range.a).map(b=>({b,i})))
}
function erase(){const hit=selectedBlocks();if(!hit.length&&!selected)return;const keys=new Set(hit.map(x=>x.b.id));change(()=>{for(const l of st.lanes)l.blocks=l.blocks.filter(b=>!keys.has(b.id));if(selected)st.arrows=st.arrows.filter(a=>a.id!==selected);selected=range=null;close()});status('삭제됨 · Ctrl+Z로 복구')}
function stageCopy(){const src=selectedBlocks();if(!src.length)return false;const t=range?.a??Math.min(...src.map(x=>x.b.start)),i=range?.c??src[0].i;
 clipboard=src.map(({b,i:j})=>{
  const a=range?Math.max(pos(b),range.a):pos(b),z=range?Math.min(end(b),range.b):end(b),phase=range&&a>pos(b)?0:b.phase;
  return {b:{...copy(b),start:a-phase-t,len:z-a,phase},row:j-i}
 });status('블록 '+clipboard.length+'개 복사함');return true}
function paste(){if(!clipboard?.length||!st.lanes.length)return false;const sb=getItem(selected),z=sb&&getBlockLane(sb.id);const base=range?.a??sb?.start??0,index=range?.c??(z?st.lanes.indexOf(z):0);
 const items=clipboard.map(({b,row})=>({i:row+index,b:sanitize({...b,id:id(),start:Math.max(0,base+b.start),phase:Math.min(b.phase,Math.max(0,base+b.start+b.phase))})}));
 if(items.some(({b,i})=>end(b)>MAX_T||i>=st.lanes.length||(!isOverlay(b)&&st.lanes[i]?.blocks.some(a=>!isOverlay(a)&&pos(a)<end(b)-1e-8&&end(a)>pos(b)+1e-8)))){status('배치 범위를 벗어나거나 다른 블록과 겹쳐 붙여넣지 않았습니다.');return false;}
 change(()=>{for(const {b,i} of items){st.lanes[i].blocks.push(b);st.cycles=Math.max(st.cycles,Math.ceil(end(b)))}});status('블록을 붙여넣었습니다.');return true
}
function importWaveJSON(raw,title,warnings){
 const p={name:title||'제목 없는 타이밍도',cycles:1,lanes:[],arrows:[],groups:[]},nodes=new Map();
 const skip=part=>warnings?.add(part);
 const fail=message=>{throw Error('WaveDrom: '+message)};
 const hscale=raw.config?.hscale;
 const scale=typeof hscale==='number'&&hscale>0?hscale:1;
 let items=0,span=0;
 function emit(row,kind,value,start,stop,options){
  start=Math.max(0,start);
  if(stop<=start+1e-10)return;
  if(stop>MAX_T+1e-8||++items>20000)fail('편집 가능한 시간 또는 블록 수를 초과합니다.');
  if(stop-start<1/16-1e-8){skip('1/16T보다 짧은 구간');return}
  row.blocks.push({id:id(),kind,value,start,len:Math.max(1/16,stop-start),phase:0,...options});
 }
 function visit(signals,parent,depth){
  for(const s of signals){
   if(Array.isArray(s)){
    const named=typeof s[0]==='string';
    if(depth>=MAX_GROUP_DEPTH)fail('신호 그룹이 너무 깊습니다.');
    if(!named){visit(s,parent,depth+1);continue}
    const g={id:id(),name:s[0].slice(0,48)||'그룹',...(parent?{parent:parent.id}:null)};
    if(p.groups.length>=MAX_ROWS)fail('신호 그룹이 너무 많습니다.');
    p.groups.push(g);visit(s.slice(1),g,depth+1);continue;
   }
   if(!s||typeof s!=='object'||(s.name!=null&&typeof s.name!=='string')||(s.wave!=null&&typeof s.wave!=='string')
     ||(s.data!=null&&typeof s.data!=='string'&&!Array.isArray(s.data))||(s.node!=null&&typeof s.node!=='string'))fail('신호 행 형식이 올바르지 않습니다.');
   if(p.lanes.length>=MAX_ROWS)fail('신호 행이 너무 많습니다.');
   const period=s.period??1,shift=(s.phase??0)/scale;
   if(typeof period!=='number'||!Number.isFinite(period)||period<1/16||period>MAX_T||
      (s.phase!=null&&typeof s.phase!=='number')||!Number.isFinite(shift)||Math.abs(shift)>MAX_T)fail('신호 주기 또는 위상이 올바르지 않습니다.');
   const l=lane((s.name||' ').slice(0,48));p.lanes.push(l);
   if(Object.keys(s).length===0)l.waveSpacer=true;
   if(parent)l.group={id:parent.id,name:parent.name};
   if(s.over!=null||s.under!=null)skip('over/under 주석');
   const wave=s.wave||'',data=typeof s.data==='string'?s.data.trim().split(/\s+/):s.data||[];
   span=Math.max(span,wave.length?wave.length*period-shift:0);
   if(span>MAX_T+1e-8)fail('편집 가능한 시간을 초과합니다.');
   let current='x',label='',nextData=0;
   for(let i=0;i<wave.length;){
    const token=wave[i],start=i*period-shift;
    let j=i+1;
    while(wave[j]==='.')j++;
    if(token!=='.'&&token!=='|'){
     current=token;
     if(/[=2-9]/.test(token)){
      const v=data[nextData++];
      if(v!=null&&!['string','number','boolean'].includes(typeof v))skip('서식 있는 버스 텍스트');
      label=v!=null&&['string','number','boolean'].includes(typeof v)?String(v).slice(0,120):'';
     }
    }
    if(!/^[pPnNlhLH01xXzZuUdD=2-9]$/.test(current))fail('지원하지 않는 신호 기호: '+current+' ('+l.name+')');
    const stop=j*period-shift;
    if(token==='|'){
     emit(l,'special','|',start,start+period);
     if(j===i+1){i=j;continue}
    }
    const begin=start+(token==='|'?period:0),continuity={waveContinue:token==='|'};
    if(/[pPnN]/.test(current)){
     const negative=/[nN]/.test(current),edge=/[PN]/.test(current),freq=1/period;
     if(freqs.includes(freq)&&begin>=0)emit(l,'clock','',begin,stop,{freq,duty:50,negative,edge,...continuity});
     else{
      if(edge)skip('일부 클럭의 에지 표식');
      // Non-native periods/clipped clocks still have the correct high/low spans.
      for(let t=begin+Math.max(0,Math.floor(-begin/period))*period;t<stop-1e-8;t+=period){
       const middle=Math.min(stop,t+period/2),end=Math.min(stop,t+period);
       emit(l,'signal',negative?'0':'1',t,middle,continuity);
       emit(l,'signal',negative?'1':'0',middle,end,continuity);
      }
     }
    }else if(/[=2-9]/.test(current))emit(l,'bus',label,begin,stop,{color:current==='='?2:Number(current),...continuity});
    else if(/[xXzZuUdD]/.test(current))emit(l,'special',current.toLowerCase(),begin,stop,continuity);
    else{
     if(/[LH]/.test(current))skip('일부 신호의 에지 표식');
     emit(l,'signal',/[1hH]/.test(current)?'1':'0',begin,stop,continuity);
    }
    i=j;
   }
   for(let i=0;i<(s.node?.length||0);i++)if(s.node[i]!=='.'&&s.node[i]!=='|'){
    const time=i*period-shift;
    if(time>=0&&time<=MAX_T)nodes.set(s.node[i],{lane:l.id,time});
   }
  }
 }
 visit(raw.signal,null,0);
 if(raw.edge!=null&&!Array.isArray(raw.edge))fail('화살표 형식이 올바르지 않습니다.');
 for(const text of raw.edge||[]){
  const parts=typeof text==='string'&&text.trim().match(/^([^\s])([<>=|~+\-]+)([^\s])(?:\s+([\s\S]*))?$/);
  if(!parts)fail('화살표 형식이 올바르지 않습니다.');
  const [,left,shape,right,label='']=parts,a=nodes.get(left),b=nodes.get(right);
  if(!a||!b){skip('범위 밖이거나 연결점이 없는 화살표');continue}
  if(++items>20000)fail('편집 가능한 블록 및 화살표 수를 초과합니다.');
  const stem=shape.replace(/^</,'').replace(/>$/,'');
  const style=({'+':'measure','~':'curve','-~':'curveEnd','~-':'curveStart','-|-':'step','-|':'elbow','|-':'elbowStart'})[stem]||'straight';
  const visible=k=>k===k.toLowerCase()?k:'';
  p.arrows.push({id:id(),a:{...a,waveNode:left},b:{...b,waveNode:right},label:label.slice(0,120),style,waveNodes:true,startLabel:visible(left),endLabel:visible(right),
   heads:shape.startsWith('<')?shape.endsWith('>')?'both':'start':shape.endsWith('>')?'end':'none',
   ...(shape.includes('=')?{lineStyle:'dashed'}:null)});
  span=Math.max(span,a.time,b.time);
 }
 if(raw.head||raw.foot||raw.config&&Object.keys(raw.config).some(k=>k!=='hscale'))skip('제목·눈금·스타일');
 p.cycles=Math.max(1,Math.ceil(span-1e-8));
 if(!p.groups.length)delete p.groups;
 return p;
}
function readProject(raw,title,warnings){
 if(raw?.format==='ScratchDrom'&&raw.version!==1)throw Error('이 버전의 ScratchDrom 프로젝트는 지원하지 않습니다.');
 const ext=Array.isArray(raw?.signal)?raw.scratchdrom:null;
 const p=raw?.format==='ScratchDrom'&&raw.version===1?raw.project:
  ext?.version===1?{name:ext.name||'제목 없는 타이밍도',cycles:ext.cycles,lanes:ext.lanes,arrows:ext.arrows,display:ext.display,marks:ext.marks,annotations:ext.annotations,emptyGroups:ext.emptyGroups,groups:ext.groups}:
  raw?.format!=='ScratchDrom'&&Array.isArray(raw?.signal)&&ext==null?importWaveJSON(raw,title,warnings):null;
 if(!p){
  if(Array.isArray(raw?.signal)&&ext!=null)throw Error('이 WaveJSON의 ScratchDrom 편집 정보 버전은 지원하지 않습니다.');
  throw Error('ScratchDrom 또는 WaveDrom 프로젝트 파일이 아닙니다.');
 }
 const assert=(b,m)=>{if(!b)throw Error(m)};
 const n=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
 const safeId=x=>typeof x==='string'&&/^[a-z0-9-]{1,50}$/i.test(x);
 assert(typeof p.name==='string'&&p.name.length<=120&&Number.isInteger(p.cycles)&&n(p.cycles,1,MAX_T),'프로젝트 제목 또는 길이가 올바르지 않습니다.');
 assert(p.marks==null||(typeof p.marks==='object'&&!Array.isArray(p.marks)&&Object.entries(p.marks).every(([k,v])=>/^[A-Za-z]\w*$/.test(k)&&k!=='END'&&n(v,0,p.cycles))),'Invalid timing marks.');
 assert(p.display==null||(typeof p.display==='object'&&!Array.isArray(p.display)&&(p.display.fontPt==null||n(p.display.fontPt,6,24))&&(p.display.gapPt==null||n(p.display.gapPt,0,36))&&(p.display.axis==null||['numeric','marks','none'].includes(p.display.axis))),'글자 크기 또는 행 간격이 올바르지 않습니다.');
 assert(Array.isArray(p.lanes)&&n(p.lanes.length,0,MAX_ROWS)&&Array.isArray(p.arrows),'신호 행 또는 화살표 정보가 올바르지 않습니다.');
 const validGroup=g=>g&&typeof g==='object'&&!Array.isArray(g)&&safeId(g.id)&&typeof g.name==='string'&&g.name.length>0&&g.name.length<=48;
 const occupiedGroups=new Set(p.lanes.map(l=>l?.group?.id).filter(Boolean));
 const seenGroups=new Set();
 assert(p.groups==null||(Array.isArray(p.groups)&&p.groups.length<=MAX_ROWS&&p.groups.every(g=>{
  if(!validGroup(g)||seenGroups.has(g.id)||(g.parent!=null&&!safeId(g.parent))||(g.after!=null&&!safeId(g.after)))return false;
  seenGroups.add(g.id);return true;
 })),'신호 그룹 목록이 올바르지 않습니다.');
 const unused=new Set();
 assert(p.emptyGroups==null||(Array.isArray(p.emptyGroups)&&p.emptyGroups.length+occupiedGroups.size<=MAX_ROWS&&p.emptyGroups.every(g=>{if(!validGroup(g)||occupiedGroups.has(g.id)||unused.has(g.id))return false;unused.add(g.id);return true})),'빈 신호 그룹 정보가 올바르지 않습니다.');
 const groups=catalog(p);
 assert(groups.size<=MAX_ROWS&&[...groups.values()].every(g=>{
  let d=0,key=g.id;
  while(key!=null){
   const item=groups.get(key);if(!item||++d>MAX_GROUP_DEPTH)return false;
   key=item.parent;
  }
  return true;
 }),'상위 그룹이 없거나 그룹이 순환하거나 너무 깊습니다.');
 const ids=new Set(),register=x=>{assert(safeId(x)&&!ids.has(x),'항목 ID가 올바르지 않거나 중복되었습니다.');ids.add(x)};
 for(const l of p.lanes){
  register(l.id);assert(typeof l.name==='string'&&l.name.length<=48&&Array.isArray(l.blocks),'신호 행 정보가 올바르지 않습니다.');
  assert(l.gapAfterPt==null||n(l.gapAfterPt,0,72),'행 간격은 0–72 pt이어야 합니다.');
  assert(l.group==null||validGroup(l.group),'신호 그룹 정보가 올바르지 않습니다.');
  assert(l.diffOrder==null||['tc','ct'].includes(l.diffOrder),'차동 신호 순서가 올바르지 않습니다.');
  assert(l.differentialNames==null||Array.isArray(l.differentialNames)&&l.differentialNames.length===2&&l.differentialNames.every(x=>typeof x==='string'&&x.length>0&&x.length<=48),'차동 신호 이름이 올바르지 않습니다.');
  for(const b of l.blocks){
   // Captured windows retain exact ticks and can contain sub-1/16T pulses.
   // Ordinary, hand-created project blocks keep the existing minimum.
   const exactCapture=p.sourceTime?.format==='VCD'&&b.source&&
    /^\d{1,22}$/.test(b.source.startTick)&&/^\d{1,22}$/.test(b.source.endTick)&&BigInt(b.source.startTick)<BigInt(b.source.endTick);
   register(b.id);assert(Object.hasOwn(kinds,b.kind)&&b.kind!=='arrow'&&n(b.start,0,exactCapture?MAX_T:MAX_T-1/16)&&n(b.len,exactCapture?Number.MIN_VALUE:1/16,MAX_T)&&n(b.phase,0,MAX_PHASE)&&pos(b)+b.len<=p.cycles+1e-8,'블록 시작, 길이 또는 위상 값이 올바르지 않습니다.');
   assert(typeof b.value==='string'&&b.value.length<=120,'블록 값이 올바르지 않습니다.');
   if(b.kind==='clock')assert(freqs.includes(b.freq)&&n(b.duty,1,99)&&typeof b.edge==='boolean'&&typeof b.negative==='boolean'&&(b.clockShape==null||['square','slew'].includes(b.clockShape))
    &&(b.slew==null||n(b.slew,1,45))&&(b.differential==null||typeof b.differential==='boolean')
    &&(b.dash==null||['none','t','c','both'].includes(b.dash))
    &&(b.diffMode==null||b.diffMode==='clock'||b.differential&&['high','low','mesh'].includes(b.diffMode)),'클럭 옵션이 올바르지 않습니다.');
   assert(b.offset==null||(isOverlay(b)&&n(b.offset,-3,3)),'주석 위치가 올바르지 않습니다.');
   assert(b.border==null||hexColor(b.border),'블록 테두리 색상이 올바르지 않습니다.');
   if(['text','pwl'].includes(b.kind))assert(b.ink==null||hexColor(b.ink),'글자 또는 선 색상이 올바르지 않습니다.');
   if(['text','bus'].includes(b.kind))assert(b.fill==null||hexColor(b.fill),'배경 색상이 올바르지 않습니다.');
   if(b.kind==='bus'){
    assert(Number.isInteger(b.color)&&n(b.color,2,9)&&(b.eye==null||typeof b.eye==='boolean'),'버스 옵션이 올바르지 않습니다.');
    const sub=b.subEye;
    assert(sub==null||b.eye&&n(sub.start,0,1)&&n(sub.end,0,1)&&sub.start<sub.end&&(sub.label==null||typeof sub.label==='string'&&sub.label.length<=120),'하위 Eye 범위가 올바르지 않습니다.');
   }
   if(b.kind==='signal')assert(['0','1'].includes(b.value)&&(b.slew==null||n(b.slew,0,100)),'신호 레벨이 올바르지 않습니다.');
   if(b.kind==='special')assert(['x','z','u','d','|'].includes(b.value)&&(b.zStyle==null||['slope','step'].includes(b.zStyle))&&(b.gapScope==null||gapOverlay(b)),'특수 신호가 올바르지 않습니다.');
   if(b.kind==='pwl')assert(n(b.from,0,1)&&n(b.to,0,1),'PWL 레벨이 올바르지 않습니다.');
  }
 }
 for(const a of p.arrows){
  register(a.id);assert(['straight','curve','curveEnd','curveStart','freeCurve','elbow','elbowStart','step','dashed','measure'].includes(a.style)&&['start','end','both','none'].includes(a.heads)&&typeof a.label==='string'&&a.label.length<=120
   &&(a.ink==null||hexColor(a.ink))&&(a.order==null||['back','front'].includes(a.order))
   &&(a.lineStyle==null||['solid','dashed','dotted'].includes(a.lineStyle))&&(a.magnet==null||['snap','free'].includes(a.magnet))
   &&(a.labelOffset==null||n(a.labelOffset.t,-MAX_T,MAX_T)&&n(a.labelOffset.y,-MAX_ROWS*4,MAX_ROWS*4))
   &&(a.bend==null||n(a.bend,-3,3))&&(a.waveNodes==null||typeof a.waveNodes==='boolean')
   &&[a.startLabel,a.endLabel].every(v=>v==null||typeof v==='string'&&v.length<=24),'화살표 모양 또는 라벨이 올바르지 않습니다.');
  if(a.style==='curve'&&a.bend!=null&&a.bend!==-.45)a.style='freeCurve';
  for(const v of [a.a,a.b])assert(v&&p.lanes.some(l=>l.id===v.lane)&&n(v.time,0,p.cycles)&&(v.offset==null||n(v.offset,-3,3))&&(v.block==null||(safeId(v.block)&&anchorKeys.includes(v.anchor))),'화살표 시작점 또는 끝점이 올바르지 않습니다.');
 }
 assert(p.annotations==null||Array.isArray(p.annotations)&&p.annotations.length<=MAX_ROWS,'주석 목록이 올바르지 않습니다.');
 const rowIds=new Set(p.lanes.map(l=>l.id)),caption=v=>typeof v==='string'&&v.length<=120;
 for(const a of p.annotations||[]){
  register(a?.id);
  assert(['band','marker','text','gap'].includes(a.kind)&&['fill','border','ink'].every(k=>a[k]==null||hexColor(a[k])),'주석 종류 또는 색상이 올바르지 않습니다.');
  if(a.kind==='gap'){
   assert(['all','row'].includes(a.scope)&&a.at&&n(a.at.time,0,p.cycles)
    &&(a.scope==='all'?a.at.lane==null:rowIds.has(a.at.lane)),'생략 표시의 시간 또는 적용 범위가 올바르지 않습니다.');
   continue;
  }
  const text=a.kind==='text',band=a.kind==='band';
  assert(!text||caption(a.value)&&(a.align==null||['left','center','right'].includes(a.align)),'주석 텍스트가 올바르지 않습니다.');
  assert(!band||a.label==null||caption(a.label),'음영 라벨이 올바르지 않습니다.');
  for(const v of band?[a.a,a.b]:[a.at])assert(v&&rowIds.has(v.lane)&&n(v.time,text?-16:0,p.cycles+(text?16:0))&&(v.offset==null||n(v.offset,-3,3)),'주석 위치가 올바르지 않습니다.');
  if(band)assert(a.a.time<a.b.time,'음영 시작 시간은 끝보다 앞서야 합니다.');
 }
 return p;
}
function filename(){return st.name.trim().replace(/[<>:"/\\|?*]+/g,'-').slice(0,72)||'ScratchDrom'}
function download(blob, suffix, name=filename()+suffix){
 const u=URL.createObjectURL(blob), a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);
}
const isSaveShortcut=e=>(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s';
let savePending=false;
async function save(){
 if(savePending)return;
 if(inlineComposing){status('한글 입력을 마친 뒤 다시 저장하세요.');return;}
 commitInline?.();
 let blob;
 try{
  const payload={format:'ScratchDrom',version:1,project:st};
  readProject(payload); // Save and Open use the same project rules.
  const json=space=>new Blob([JSON.stringify(payload,null,space)],{type:'application/json'});
  blob=json(2);
  if(blob.size>MAX_PROJECT_BYTES)blob=json(0);
  if(blob.size>MAX_PROJECT_BYTES)throw Error('프로젝트가 8MB를 초과했습니다. 열 수 없는 파일은 만들지 않습니다.');
 }catch(e){status('저장할 수 없습니다: '+e.message);return;}
 const name=(filename().replace(/(?:[.]scratchdrom)?[.]json$/i,'')||'ScratchDrom')+'.json';
 function browserDownload(){
  download(blob,'.json',name);
  status('프로젝트 JSON 다운로드를 요청했습니다. 저장 창이 뜨면 저장을 눌러 주세요.');
 }
 if(typeof window.showSaveFilePicker!=='function'){browserDownload();return;}
 savePending=true;
 try{
  let handle;
  status('프로젝트를 저장할 위치를 선택하세요.');
  try{handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:'JSON 파일',accept:{'application/json':['.json']}}]});}
  catch(e){
   if(e.name==='SecurityError'||e.name==='NotSupportedError'){browserDownload();return;}
   throw e;
  }
  const file=await handle.createWritable();
  await file.write(blob);
  await file.close();
  status('편집용 프로젝트를 저장했습니다.');
 }catch(e){
  status(e.name==='AbortError'?'프로젝트 저장을 취소했습니다.':'프로젝트를 저장하지 못했습니다.');
 }finally{savePending=false}
}
function svgBlob(source=previewSVG){
 if(!source)throw Error('미리볼 타이밍도가 없습니다.');
 const svg=source.cloneNode(true);svg.setAttribute('xmlns',NS);svg.setAttribute('xmlns:xlink','http://www.w3.org/1999/xlink');
 return new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'})
}
async function makePNG(source=previewSVG){
 const svg=svgBlob(source),w=parseFloat(source.getAttribute('width')),h=parseFloat(source.getAttribute('height'));
 if(!(w>0&&h>0))throw Error('미리보기 크기가 올바르지 않습니다.');
 const scale=Math.min(2,8192/Math.max(w,h),Math.sqrt(24000000/(w*h)));const c=document.createElement('canvas');
 c.width=Math.max(1,Math.ceil(w*scale));c.height=Math.max(1,Math.ceil(h*scale));
 const image=new Image(),u=URL.createObjectURL(svg);
 try{await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('미리보기를 이미지로 변환하지 못했습니다.'));image.src=u});const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(image,0,0,c.width,c.height);return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('PNG를 만들지 못했습니다.')),'image/png'));}finally{URL.revokeObjectURL(u)}
}
function waveJSONBlob(){
 const json=ScratchTiming.waveJSON(previewProject);json.scratchdrom={version:1,...st};
 return new Blob([JSON.stringify(json,null,2)],{type:'application/json'});
}
function visioBytes(project=previewProject){
 const mount=document.createElement('div');
 mount.style.cssText='position:absolute;left:-100000px;top:0;pointer-events:none';
 mount.setAttribute('aria-hidden','true');
 document.body.append(mount);
 try{return ScratchVisio.export(ScratchTiming.render(mount,project,true),project);}
 finally{mount.remove();}
}
async function exportType(t){try{
 if(t==='png')download(await makePNG(),'.png');
 if(t==='svg')download(svgBlob(),'.svg');
 if(t==='vsdx')download(new Blob([visioBytes()],{type:'application/vnd.ms-visio.drawing'}),'.vsdx');
 if(t==='json')download(waveJSONBlob(),'.wave.json');
 status(({png:'PNG',svg:'SVG',vsdx:'Visio',json:'WaveJSON'})[t]+' 내보냄')
 }catch(e){status(e.message)}
}
const copyTypes={png:'PNG',svg:'SVG',visio:'Visio 도형'};
const copyPref='scratchdrom.preview-copy';
let copyFormat='png';
try{const value=localStorage.getItem(copyPref);if(Object.hasOwn(copyTypes,value))copyFormat=value;}catch{}
function setCopyFormat(t){
 copyFormat=t;
 try{localStorage.setItem(copyPref,t)}catch{}
 $('#copy-png').textContent=copyTypes[t]+' 복사';
}
setCopyFormat(copyFormat);
async function copyPreview(t=copyFormat,source=previewSVG,project=previewProject){
 if(!source)return;
 const sourceWindow=source.ownerDocument.defaultView||window;
 const notify=value=>{status(value);const el=sourceWindow.document.querySelector('#popout-copy-status');if(el)el.textContent=value;};
 try{
  if(t==='visio'){
   if(!globalThis.ScratchClipboard?.visio)throw Error('Visio 도형 복사는 Windows 앱에서만 가능해요. 웹에서는 .vsdx로 내보내세요.');
   notify('편집 가능한 Visio 도형을 복사하는 중…');
   await ScratchClipboard.visio(visioBytes(project));
  }else if(t==='svg'&&globalThis.ScratchClipboard?.svg){
   await ScratchClipboard.svg(await svgBlob(source).text());
  }else{
   const mime=t==='svg'?'image/svg+xml':'image/png';
   const clipboard=sourceWindow.navigator.clipboard,Item=sourceWindow.ClipboardItem;
   if(!clipboard?.write||!Item||Item.supports?.(mime)===false)throw Error('이 브라우저는 '+copyTypes[t]+' 클립보드 복사를 지원하지 않습니다. 내보내기를 이용하세요.');
   await clipboard.write([new Item({[mime]:t==='svg'?svgBlob(source):makePNG(source)})]);
  }
  notify(copyTypes[t]+' 복사 완료');
 }catch(e){notify(e.name==='NotAllowedError'?'클립보드 접근이 차단됐습니다. 내보내기를 이용하세요.':e.message);}
}
function previewMenu(e,source,project){
 if(!source)return;
 e.preventDefault();
 const d=e.target.ownerDocument,w=d.defaultView;
 d.querySelector('.preview-copy-menu')?.dismiss();
 const host=d.createElement('div');
 const palette=w.getComputedStyle(d.documentElement);
 const themeValue=(name,fallback)=>palette.getPropertyValue(name).trim()||fallback;
 host.className='preview-copy-menu';host.setAttribute('role','menu');host.setAttribute('aria-label','미리보기 복사 형식');
 Object.assign(host.style,{position:'fixed',zIndex:40,background:themeValue('--control','#fff'),color:themeValue('--ink','#252b36'),padding:'4px',border:'1px solid '+themeValue('--edge','#aab3bf'),borderRadius:'6px',boxShadow:themeValue('--shadow','0 12px 30px #30281722,0 2px 6px #30281712'),minWidth:'165px',display:'grid'});
 for(const [t,label] of Object.entries(copyTypes)){
  const b=d.createElement('button');b.type='button';b.setAttribute('role','menuitemradio');
  b.setAttribute('aria-checked',String(copyFormat===t));b.setAttribute('aria-label',label+' 복사');b.textContent=(copyFormat===t?'✓  ':'　 ')+label+' 복사';
  Object.assign(b.style,{textAlign:'left',padding:'8px',background:t===copyFormat?themeValue('--accent-bg','#e8f0fb'):themeValue('--control','#fff'),color:themeValue('--ink','#252b36'),border:0,borderRadius:'4px',cursor:'pointer',font:'inherit'});
  b.onclick=()=>{close();setCopyFormat(t);copyPreview(t,source,project)};
  host.append(b);
 }
 const close=()=>{host.remove();d.removeEventListener('pointerdown',outside,true);d.removeEventListener('keydown',key,true);};
 host.dismiss=close;
 const outside=v=>{if(!host.contains(v.target))close();};
 const key=v=>{
  if(v.key==='Escape'){v.stopPropagation();v.preventDefault();close();return;}
  if(!['ArrowDown','ArrowUp'].includes(v.key))return;
  v.preventDefault();const n=[...host.children],i=n.indexOf(d.activeElement);
  n[(i+(v.key==='ArrowDown'?1:n.length-1))%n.length]?.focus();
 };
 (e.target.closest('dialog')||d.body).append(host);
 host.style.left=Math.max(4,Math.min(e.clientX,w.innerWidth-host.offsetWidth-4))+'px';
 host.style.top=Math.max(4,Math.min(e.clientY,w.innerHeight-host.offsetHeight-4))+'px';
 d.addEventListener('pointerdown',outside,true);d.addEventListener('keydown',key,true);
 host.querySelector('[aria-checked=true]')?.focus({preventScroll:true});
}
function syncPopout(){
 if(!popoutView)return;
 const {win,update}=popoutView;
 try{
  if(win.closed){popoutView=null;return;}
  update(previewSVG,previewProject);
 }catch{popoutView=null;}
}
function mountPreview(surface,sheet,source,project){
 function update(svg,next){
  sheet.ownerDocument.querySelector('.preview-copy-menu')?.dismiss?.();
  project=next;
  if(svg)sheet.replaceChildren(sheet.ownerDocument.importNode(svg,true));
  else sheet.textContent='미리 볼 타이밍도가 없습니다.';
 }
 update(source,project);
 let x=20,y=20,z=1,drag=null;
 function transform(){sheet.style.transform='translate('+x+'px,'+y+'px) scale('+z+')'}transform();
 surface.onpointerdown=e=>{if(e.button===0)drag={x:e.clientX-x,y:e.clientY-y}};
 surface.onpointermove=e=>{if(drag){x=e.clientX-drag.x;y=e.clientY-drag.y;transform()}};
 surface.onpointerup=surface.onpointercancel=()=>{drag=null};
 surface.onwheel=e=>{if(e.ctrlKey){
  e.preventDefault();const old=z;z=limit(z*Math.exp(-e.deltaY/600),.2,6);
  const r=surface.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top;
  x=cx-(cx-x)*z/old;y=cy-(cy-y)*z/old;transform();
 }};
 surface.oncontextmenu=e=>previewMenu(e,sheet.querySelector('svg'),project);
 return update;
}
$('#popout').onclick=()=>{
 const source=previewSVG,project=previewProject;if(!source)return;
 try{
  if(popoutView&&!popoutView.win.closed){syncPopout();if(popoutView){popoutView.win.focus();return;}}
  const w=window.open('','ScratchDrom_Preview','popup,width=1200,height=780');
  if(w){
   const d=w.document;d.open();d.write('<!doctype html><html lang="ko"><meta charset="utf-8"><title>ScratchDrom 미리보기</title><style>html{height:100%}body{margin:0;background:var(--app,#f7f8fa);color:var(--ink,#252a33);overflow:hidden;font:13px system-ui}.surface{position:fixed;inset:0;overflow:hidden;cursor:grab;touch-action:none}#sheet{position:absolute;top:0;left:0;transform-origin:0 0;background:white;border:1px solid #d0c9be;border-radius:4px;box-shadow:0 3px 12px #30281715;padding:12px}aside{position:fixed;right:10px;bottom:10px;color:var(--muted,#555e6a);background:var(--control,#fff);border:1px solid var(--edge,#aab3bf);padding:6px 8px;border-radius:6px;box-shadow:var(--shadow);pointer-events:none}</style><div class="surface"><div id="sheet"></div></div><aside id="popout-copy-status" role="status">Ctrl+휠로 확대·축소 · 드래그로 이동 · 우클릭으로 복사 형식 선택</aside>');d.close();
   const chromeTheme=getComputedStyle(root);
   for(const key of ['--app','--control','--ink','--muted','--edge','--accent-bg','--shadow'])d.documentElement.style.setProperty(key,chromeTheme.getPropertyValue(key));
   popoutView={win:w,update:mountPreview(d.querySelector('.surface'),d.querySelector('#sheet'),source,project)};
   try{w.focus()}catch{}
   return;
  }
 }catch{}
 const viewer=$('#preview-dialog');
 mountPreview($('#preview-surface'),$('#preview-sheet'),source,project);
 if(typeof viewer.showModal==='function'){if(!viewer.open)viewer.showModal()}else viewer.setAttribute('open','');
 status('브라우저에서 새 창을 열지 못해 현재 창에 표시했습니다.');
};
for(const [id,key,min,max] of [['signal-font-pt','fontPt',6,24],['signal-gap-pt','gapPt',0,36]]){
 const field=$('#'+id);
 field.onchange=()=>{
  const value=field.value===''?null:valid(field.valueAsNumber,min,max,null);
  if((st.display?.[key]??null)===value){field.value=value??'';return;}
  change(()=>{
   const display={...st.display};
   if(value==null)delete display[key];else display[key]=value;
   if(Object.keys(display).length)st.display=display;else delete st.display;
  });
 };
}
$('#time-axis').onchange=e=>{
 const axis=e.target.value;
 if(axis!==(st.display?.axis??'numeric'))change(()=>{st.display={...st.display,axis};});
};
$('#reset-display').onclick=()=>{
 if(st.display)change(()=>{delete st.display;});
};
const diagramDialog=$('#diagram-dialog'), diagramForm=$('#diagram-form'), diagramWhich=$('#diagram-which');
const annotationLabel={gap:'생략 표시',band:"Don't Care 띠",marker:'X 마커',text:'자유 주석'};
function showDiagramFields(kind){
 const key=diagramWhich.value, editor=$('#diagram-fields');
 $('#diagram-error').textContent='';
 $('#diagram-delete').hidden=key==='axis'||key==='new';
 if(key==='axis'){
  const marks=Object.entries(st.marks||{}).sort((a,b)=>a[1]-b[1]).map(([k,v])=>k+' = '+v).join('\n');
  editor.innerHTML=fld('표시',opts('axis',st.display?.axis??'numeric',[['numeric','숫자'],['marks','이름 눈금'],['none','숨기기']]))
   +'<label>이름 = 시간(T), 한 줄에 하나<textarea name="marks" rows="4" placeholder="T0 = 0&#10;Ta = 1.5">'+esc(marks)+'</textarea></label>';
  return;
 }
 const a=st.annotations?.find(a=>a.id===key);
 kind??=a?.kind??'text';
 if(!st.lanes.length){editor.innerHTML='<p class="tip">주석의 위치 기준이 될 신호 행을 먼저 추가하세요.</p>';return;}
 const band=kind==='band',text=kind==='text';
 const rows=st.lanes.map(l=>[l.id,l.name]);
 if(kind==='gap'){
  const scope=a?.scope??'all';
  editor.innerHTML=fld('종류',opts('annotationKind',kind,Object.entries(annotationLabel).filter(([key])=>key!=='gap'||a?.kind==='gap')))
   +fld('적용 범위',opts('gapScope',scope,[['all','모든 행'],['row','한 행']]))
   +'<div id="gap-row-field"'+(scope==='all'?' hidden':'')+'>'+fld('신호 행',opts('atLane',a?.at?.lane??rows[0][0],rows))+'</div>'
   +fld('시간 (T)',inp('atTime',a?.at?.time??Math.min(1,st.cycles),'number','required min="0" max="'+st.cycles+'" step="any"'))
   +'<p class="tip">파형과 시간을 바꾸지 않고 위에 생략 표시만 얹습니다.</p>';
  return;
 }
 const anchor=(which,point,offset,rowIndex,label)=>{
  const lo=text?-16:0,hi=st.cycles+(text?16:0), t=point?.time??(which==='b'?1:0);
  return '<div class="diagram-anchor">'+fld(label,opts(which+'Lane',point?.lane??rows[rowIndex][0],rows))
   +fld('시간 (T)',inp(which+'Time',t,'number','required min="'+lo+'" max="'+hi+'" step="any"'))
   +fld('높이',inp(which+'Offset',point?.offset??offset,'number','required min="-3" max="3" step="any"'))+'</div>';
 };
 editor.innerHTML=fld('종류',opts('annotationKind',kind,Object.entries(annotationLabel).filter(([key])=>key!=='gap'||a?.kind==='gap')))
  +(band?anchor('a',a?.a,-.5,0,'시작 행')+anchor('b',a?.b,.5,Math.min(1,rows.length-1),'끝 행'):anchor('at',a?.at,0,0,'기준 행'))
  +'<p class="tip">높이 0은 행 중앙, 음수는 위, 양수는 아래입니다. 자유 주석은 파형 좌우 바깥에도 둘 수 있습니다.</p>'
  +(band||text?'<label>문구<textarea name="caption" rows="2" maxlength="120">'+esc((band?a?.label:a?.value)||'')+'</textarea></label>':'')
  +(text?fld('정렬',opts('align',a?.align??'left',[['left','왼쪽'],['center','가운데'],['right','오른쪽']])):'')
  +fld('색상',inp('noteInk',a?.ink??'#344b66','color'));
}
function showDiagram(select='axis',kind){
 diagramWhich.innerHTML='<option value="axis">시간 눈금</option><option value="new">새 주석</option>'
  +(st.annotations||[]).map(a=>'<option value="'+a.id+'">'+esc(annotationLabel[a.kind]+' · '+(a.value||a.label||(a.at||a.a).time+' T'))+'</option>').join('');
 diagramWhich.value=select;showDiagramFields(kind);if(!diagramDialog.open)diagramDialog.showModal();
}
$('#diagram-settings').onclick=()=>showDiagram();
$('#diagram-close').onclick=()=>diagramDialog.close();
diagramWhich.onchange=()=>showDiagramFields();
diagramForm.addEventListener('change',e=>{
 if(e.target.dataset.opt==='annotationKind')showDiagramFields(e.target.value);
 if(e.target.dataset.opt==='gapScope')$('#gap-row-field').hidden=e.target.value==='all';
});
$('#diagram-delete').onclick=()=>{
 const key=diagramWhich.value;
 if(key!=='new'&&key!=='axis'){change(()=>st.annotations=st.annotations.filter(a=>a.id!==key));showDiagram('new');}
};
diagramForm.onsubmit=e=>{
 e.preventDefault();
 const err=$('#diagram-error');
 const opt=k=>diagramForm.querySelector('[data-opt="'+k+'"]')?.value;
 try{
  const next=copy(st),key=diagramWhich.value;
  if(key==='axis'){
   const marks=Object.create(null);const source=diagramForm.elements.marks.value;
   for(const line of source.split(/\r?\n/).filter(line=>line.trim())){
    const m=/^\s*([A-Za-z][\w]*)\s*=\s*(\d*\.?\d+)\s*$/.exec(line);
    if(!m||m[1]==='END'||Object.hasOwn(marks,m[1])||+m[2]>st.cycles)throw Error('이름 = 시간(T) 형식으로, 중복 없이 0–'+st.cycles+' T를 입력하세요.');
    marks[m[1]]=+m[2];
   }
   next.marks=marks;
   next.display={...next.display,axis:opt('axis')};
  }else{
   const kind=opt('annotationKind');
   if(!kind)throw Error('기준이 될 신호 행을 먼저 추가하세요.');
   const a={id:key==='new'?id():key,kind,ink:opt('noteInk')};
   const anchor=k=>({lane:opt(k+'Lane'),time:+opt(k+'Time'),offset:+opt(k+'Offset')});
   if(kind==='gap'){
    a.scope=opt('gapScope');a.at={time:+opt('atTime'),...(a.scope==='row'?{lane:opt('atLane')}:{})};
   }else if(kind==='band'){a.a=anchor('a');a.b=anchor('b');a.label=diagramForm.elements.caption.value;}
   else{
    a.at=anchor('at');
    if(kind==='text'){a.value=diagramForm.elements.caption.value;a.align=opt('align');}
   }
   const old=next.annotations?.find(x=>x.id===key);
   if(old&&old.kind===kind)for(const k of ['fill','border'])if(old[k])a[k]=old[k];
   next.annotations=[...(next.annotations||[]).filter(x=>x.id!==key),a];
  }
  readProject({format:'ScratchDrom',version:1,project:next});
  change(()=>st=next);diagramDialog.close();status('눈금·주석을 적용했습니다.');
 }catch(error){err.textContent=error.message;}
};
$('#close-preview-dialog').onclick=()=>{const v=$('#preview-dialog');if(typeof v.close==='function')v.close();else v.removeAttribute('open')};
$('#copy-png').onclick=()=>copyPreview();$('#preview-wrap').oncontextmenu=e=>previewMenu(e,previewSVG,previewProject);
$('#toggle-preview').onclick=e=>{const wrap=$('#preview-wrap');wrap.hidden=!wrap.hidden;e.target.textContent=wrap.hidden?'펼치기':'접기';e.target.setAttribute('aria-expanded',!wrap.hidden)};
$('#split').onpointerdown=e=>{e.preventDefault();const y=e.clientY,h=$('#preview-wrap').getBoundingClientRect().height;
 const move=v=>document.documentElement.style.setProperty('--preview-h',limit(h+y-v.clientY,100,window.innerHeight*.65)+'px');
 const up=()=>window.removeEventListener('pointermove',move);window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});
};
$('#exports').onclick=e=>{const p=$('#export-menu');p.hidden=!p.hidden;e.target.setAttribute('aria-expanded',!p.hidden)};
$('#export-menu').onclick=e=>{if(e.target.dataset.export){$('#export-menu').hidden=true;$('#exports').setAttribute('aria-expanded','false');exportType(e.target.dataset.export)}};
$('#name').onchange=e=>change(()=>st.name=e.target.value.trim().slice(0,120)||'제목 없는 타이밍도');
$('#new').onclick=()=>{if(history.length&&!window.confirm('현재 타이밍도를 비우고 새로 만들까요? 편집 내용을 보관하려면 먼저 저장하세요.'))return;reset(blank());status('준비됨')};
$('#save').onclick=save;$('#open').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
  if(f.size>MAX_PROJECT_BYTES)throw Error('프로젝트 파일이 8MB를 초과합니다.');
  const source=(await f.text()).replace(/^\uFEFF/,''),warnings=new Set();
  let raw;
  try{raw=JSON.parse(source)}catch{
   raw=globalThis.JSON5.parse(source);
   if(!Array.isArray(raw?.signal))throw Error('WaveDrom 타이밍 예제에는 signal 배열이 필요합니다.');
  }
  const title=typeof raw?.head?.text==='string'?raw.head.text.trim().slice(0,120):'';
  const p=readProject(raw,title||f.name.replace(/(?:\.wave)?\.json5?$|\.wavejson$/i,'').slice(0,120),warnings);
  if(history.length&&!window.confirm('다른 프로젝트를 열까요? 저장하지 않은 현재 편집 내용은 사라집니다.'))return;
  reset(p);
  status(Array.isArray(raw?.signal)&&raw.scratchdrom==null?'WaveDrom JSON을 편집용으로 열었습니다.'+(warnings.size?' 일부 표시 제외: '+[...warnings].join(', '):''):'편집용 프로젝트를 열었습니다.');
 }catch(ex){status('열 수 없습니다: '+ex.message)}finally{e.target.value=''}
};
$('#undo').onclick=()=>undo();$('#redo').onclick=()=>undo(true);$('#snap').onchange=()=>{range=null;render()};$('#zoom').onchange=render;
rail.innerHTML=Object.entries(kinds).map(([k,[name,path]])=>'<button data-tool="'+k+'" aria-pressed="false" aria-label="'+name+'" title="'+name+'">'+sim(path)+'</button>').join('');
$('#brand').innerHTML=sim(kinds.clock[1]);
rail.addEventListener('pointerdown',e=>{
 const kind=e.target.closest('[data-tool]')?.dataset.tool;
 if(e.button===0&&kind&&!st.lanes.length)status('＋를 눌러 신호 행을 먼저 추가하세요.');
 if(e.button===0&&kind&&kind!=='arrow'&&st.lanes.length)gesture={type:'palette',kind,x:e.clientX,y:e.clientY};
});
rail.onclick=e=>{if(ignorePaletteClick&&e.detail>0){ignorePaletteClick=false;return}const b=e.target.closest('[data-tool]');if(b){
 if(!st.lanes.length){status('＋를 눌러 신호 행을 먼저 추가하세요.');return}
 range=null;selected=null;drawOverlay();showTool(b.dataset.tool);status(b.getAttribute('aria-label')+' 도구 선택')
}};
window.addEventListener('keydown',e=>{
 const laneIndex=e.target.closest?.('[data-lane-index]')?.dataset.laneIndex;
 if(laneIndex!=null&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')){e.preventDefault();showLaneMenu(+laneIndex);return}
 if((e.key==='Enter'||e.key==='F2')&&e.target.matches?.('[data-diff-side]')){e.preventDefault();editDifferential(e.target);return}
 if(e.key==='Escape'){if(!addMenu.hidden){e.preventDefault();closeAddMenu(true);return}if(!lanePanel.hidden){e.preventDefault();closeLanePanel(true);return}if(!format.hidden){e.preventDefault();closeFormat(true);return;}if(rowDrag){clearRowDrag();return}gesture=null;hideDrag();close();selected=range=null;drawOverlay();board.querySelectorAll('.block').forEach(b=>b.setAttribute('aria-pressed','false'));return}
 if(isSaveShortcut(e)){e.preventDefault();save();return}
 const grip=e.target.closest?.('[data-reorder]');
 if(grip&&!rowDrag&&!e.ctrlKey&&!e.metaKey&&['ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();const from=+grip.dataset.reorder;
  reorderRow(st.lanes[from].id,from+(e.key==='ArrowUp'?-1:1));return;
 }
 if(e.target?.closest?.('input,select,textarea,[contenteditable]:not([contenteditable=false])'))return;
 if(e.ctrlKey||e.metaKey){
  const k=e.key.toLowerCase(),target=clipboardTarget(e.target);
  if(k==='c'&&(copyStructure(target)||stageCopy()))e.preventDefault();
  if(k==='v'&&(clipboard&&!Array.isArray(clipboard)?pasteStructure(clipboard,target):paste()))e.preventDefault();
  if(k==='z'){e.preventDefault();undo(e.shiftKey)}if(k==='y'){e.preventDefault();undo(true)}
 }
 if(e.key==='Delete'){
  if(e.target?.matches?.('.block')&&!selected&&!range)selected=e.target.dataset.item;
  if(selected||range){e.preventDefault();gesture=null;hideDrag();erase();}
 }
});
if(location.search==='?cli=1'){
 globalThis.ScratchCLI=async (command,payload,output)=>{
  if(command!=='export'){
   const project=readProject(payload);syncAnchors(project);return project;
  }
  reset(readProject(payload));
  if(!previewSVG)throw Error($('#WaveDrom_Display_0').textContent.trim()||'No renderable diagram.');
  if(output==='svg')return await svgBlob().text();
  if(output==='vsdx')return visioBytes().toBase64();
  if(output==='wavejson')return await waveJSONBlob().text();
  const png=await makePNG(),bytes=new Uint8Array(await png.arrayBuffer());
  // Base64 is confined to this local renderer bridge, never returned to the agent.
  return bytes.toBase64();
 };
 return;
}
const starter=$('#starter-project');
reset(starter?readProject(JSON.parse(starter.textContent)):blank());
})();
