import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

globalThis.getComputedStyle=()=>({getPropertyValue:()=>''});

class Element {
  constructor(){this.style={setProperty(){}};this.classList={add(){},remove(){},toggle(){},contains(){return false}};this.children=[];this.dataset={};this.innerHTML=''}
  append(child){this.children.push(child)}
  setAttribute(){}
  remove(){}
  querySelector(selector){return selector==='svg'?null:new Element()}
  querySelectorAll(selector){return selector==='.resize'?[new Element(),new Element()]:[]}
}

const elements=new Map();
globalThis.document={
  documentElement:new Element(),
  createElement(){return new Element()},
  querySelector(selector){if(!elements.has(selector))elements.set(selector,new Element());return elements.get(selector)},
  querySelectorAll(){return[]},
  addEventListener(){}
};
globalThis.location={href:'file:///ScratchDrom/dist/index.html'};
let rendered;
globalThis.window={WaveDrom:{RenderWaveForm(index,source,output){rendered={index,source,output}}}};

await import('./dist/timing.js');
await import('./dist/app.js');
const html=await readFile(new URL('./dist/index.html',import.meta.url),'utf8');
const app=await readFile(new URL('./dist/app.js',import.meta.url),'utf8');
const main=await readFile(new URL('./electron/main.cjs',import.meta.url),'utf8');
const pkg=JSON.parse(await readFile(new URL('./package.json',import.meta.url),'utf8'));
assert.match(html,/vendor\/default\.js/);
assert.match(html,/vendor\/wavedrom\.min\.js/);
assert.doesNotMatch(html,/cdn\.jsdelivr\.net/);
assert.doesNotMatch(app,/cdn\.jsdelivr\.net/);
assert.match(main,/contextIsolation: true/);
assert.equal(pkg.build.win.target[0].target,'nsis');
assert.equal(pkg.build.win.artifactName,'ScratchDrom-Setup-${version}.${ext}');
assert.equal(rendered.index,0);
assert.equal(rendered.output,'WaveDrom_Display_');
assert.equal(rendered.source.head.tick,0);
assert.deepEqual(rendered.source.signal.map(s=>s.wave),['p.p.p.p.p.p.','x=..=..z.=..','0.1......0..']);
assert.deepEqual(rendered.source.signal[1].data,['A','B','C']);
assert.equal(window.WaveCanvas.cycles(),12);
assert.equal(window.WaveCanvas.resizeDuration(2,136),4);
assert.equal(window.WaveCanvas.resizeDuration(2,-999),1);
assert.deepEqual(window.WaveCanvas.resizeBlock(4,3,-72,'left',72),[3,4]);
assert.deepEqual(window.WaveCanvas.resizeBlock(4,3,999,'left',72),[6,1]);
assert.deepEqual(window.WaveCanvas.resizeBlock(4,3,-999,'left',72),[0,7]);
assert.equal(window.WaveCanvas.expandedCycleCount(10,8),10);
assert.equal(window.WaveCanvas.expandedCycleCount(10,9),11);
const arrowSource=window.WaveCanvas.buildSource(
  [{name:'req',blocks:[['low',0,4,'']]},{name:'ack',blocks:[['high',0,4,'']]}],
  [{from:[0,1],to:[1,2],label:'response'}],4
);
assert.equal(arrowSource.signal[0].node,'.a..');
assert.equal(arrowSource.signal[1].node,'..b.');
assert.deepEqual(arrowSource.edge,['a~>b response']);
assert.match(elements.get('#timeline').innerHTML,/>12<\/span>/);
assert.equal(elements.get('#palette').children.length,8);
assert.match(html,/id="undoBtn"/);
assert.match(html,/id="outBtn">새 창에서 보기/);
assert.doesNotMatch(html,/id="inBtn"/);
assert.match(html,/id="pngBtn"/);
assert.match(html,/id="addCycle"/);
assert.match(html,/id="removeCycle"/);
assert.match(html,/id="arrowBtn"/);
assert.doesNotMatch(html,/class="intro"/);
assert.doesNotMatch(app,/window\.prompt|prompt\(/);
assert.match(app,/className='block-edit'/);
assert.match(app,/classList\.toggle\('discarding'/);
assert.match(app,/function exportPng/);
assert.match(window.WaveCanvas.popoutDocument(),/id="Popout_0"/);
assert.match(app,/target\.ownerDocument\.importNode\(svg,true\)/);
window.WaveCanvas.addCycle();
assert.equal(window.WaveCanvas.cycles(),13);
window.WaveCanvas.removeCycle();
assert.equal(window.WaveCanvas.cycles(),12);
window.WaveCanvas.undo();
assert.equal(window.WaveCanvas.cycles(),13);
window.WaveCanvas.undo();
assert.equal(window.WaveCanvas.cycles(),12);
window.WaveCanvas.clearAll();
assert.deepEqual(window.WaveCanvas.source().signal,[{name:'signal_1',wave:'zzzz'}]);
window.WaveCanvas.undo();
assert.equal(window.WaveCanvas.cycles(),12);
window.WaveCanvas.redo();
assert.deepEqual(window.WaveCanvas.source().signal,[{name:'signal_1',wave:'zzzz'}]);
window.WaveCanvas.undo();
const lane=[['high',0,4,'H'],['low',6,2,'L']],inserted=['data',2,1,'X'];
window.WaveCanvas.placeBlock(lane,inserted,2,1);
assert.deepEqual(lane,[['high',0,2,'H'],['data',2,1,'X'],['high',3,1,''],['low',6,2,'L']]);
const {copyRange,pasteRange,edgeToken,buildSource}=window.WaveCanvas;
const original=[{name:'bus',blocks:[['data',1,4,'CAFE','7']]},{name:'ack',blocks:[['high',3,1,'']]}];
const edges=[{from:[0,2],to:[1,3],label:'delay',style:'step',heads:'both'},
  {from:[0,1],to:[1,3],label:'outside'}];
const clip=copyRange(original,edges,{top:0,bottom:2,left:2,right:4});
assert.deepEqual(clip.blockRows,[[0,['data',0,2,'CAFE','7']],[1,['high',1,1,'']]]);
assert.equal(clip.edges.length,1);
pasteRange(original,edges,clip,2,6);
assert.deepEqual(original[2].blocks,[['data',6,2,'CAFE','7']]);
assert.deepEqual(original[3].blocks,[['high',7,1,'']]);
assert.deepEqual(edges[2].from,[2,6]);
assert.equal(edgeToken(edges[2]),'<-|->');
assert.equal(edgeToken({style:'vertical',heads:'none'}),'|-');
assert.equal(buildSource(original,edges,8).signal[2].wave,'zzzzzz7.');
assert.deepEqual(buildSource(original,edges,8).signal[2].data,['CAFE']);
assert.deepEqual(buildSource(original,edges,8).edge,['a<-|->b delay','c~>b outside','d<-|->e delay']);
console.log('WaveDrom render, bus colors, edge styles, and range paste: ok');

const erasedLanes=[
  {name:'bus',blocks:[['data',1,5,'DATA','7']]},
  {name:'ack',blocks:[['high',2,2,''],['low',4,1,'']]},
  {name:'untouched',blocks:[['pulse',2,2,'']]}
];
const crossing={from:[0,1],to:[1,3],label:'crossing'};
const erasedEdges=[{from:[0,2],to:[1,3],label:'inside'},crossing];
const erase={top:0,bottom:2,left:2,right:4};
assert.equal(window.WaveCanvas.deleteRange(erasedLanes,erasedEdges,erase),true);
assert.deepEqual(erasedLanes.map(s=>s.blocks),[
  [['data',1,1,'DATA','7'],['data',4,2,'DATA','7']],
  [['low',4,1,'']], [['pulse',2,2,'']]
]);
assert.deepEqual(erasedEdges,[crossing]);
assert.equal(window.WaveCanvas.deleteRange(erasedLanes,erasedEdges,erase),false);
assert.match(html,/<title>ScratchDrom<\/title>/);
assert.match(html,/src="icon\.svg"/);
assert.equal(pkg.build.productName,'ScratchDrom');
assert.equal((await readFile(new URL(pkg.build.win.icon,import.meta.url))).readUInt16LE(2),1);
console.log('ScratchDrom branding and range deletion: ok');

assert.match(html,/id="helpBtn"[^>]*>도움말/);
assert.match(html,/<dialog id="helpDialog"/);
assert.match(window.WaveCanvas.popoutDocument(),/id="previewReset"/);
const {runInNewContext}=await import('node:vm');
const {fileURLToPath,pathToFileURL}=await import('node:url');
const path=await import('node:path');
const mainPath=new URL('./electron/main.cjs',import.meta.url);
let writePng, clipboardImage;
const image={isEmpty:()=>false};
runInNewContext(main,{
  __dirname:path.dirname(fileURLToPath(mainPath)),ArrayBuffer,Buffer,
  require: name=>({
    'node:path':path,'node:url':{pathToFileURL},
    electron:{
      app:{setName(){},on(){},whenReady(){return {then(){}}}},
      ipcMain:{handle(channel,handler){assert.equal(channel,'scratchdrom:copy-png');writePng=handler}},
      clipboard:{writeImage(result){clipboardImage=result}},
      nativeImage:{createFromBuffer(buffer){assert.equal(buffer.subarray(1,4).toString(),'PNG');return image}}
    }
  })[name]
});
const png=Uint8Array.from(await readFile(new URL('./dist/icon.png',import.meta.url))).buffer;
const sender={senderFrame:{url:new URL('./dist/index.html',import.meta.url).href,parent:null}};
writePng(sender,png);
assert.equal(clipboardImage,image);
assert.throws(()=>writePng({senderFrame:{url:'about:blank',parent:null}},png),/Invalid clipboard request/);
assert.throws(()=>writePng(sender,new ArrayBuffer(16)),/Expected PNG/);
console.log('Preview help and native PNG clipboard request: ok');

// Quarter/eighth-cycle lanes must share one time base with base-cycle ticks.
const ticks = lane => {
  let prev;
  return [...lane.wave].map((ch,i) => {
    const level=ch==='.' ? prev : ch;
    const result=level===prev?null:[i*(lane.period||1),level];
    prev=level;
    return result;
  }).filter(Boolean);
};
const {restoreExample,source}=window.WaveCanvas;
for(const kind of ['read','write']){
  restoreExample(kind);
  const ddr=source(), [ck,,dqs,dq]=ddr.signal;
  const phase=kind==='write'?.25:0;
  assert.equal(ddr.config.hscale,kind==='write'?4:2);
  assert.equal(elements.get('#snap').value,'0.25');
  assert.equal(ck.wave.length*ck.period,9);
  const strobe=ticks(dqs).filter(([t])=>t>=3+phase&&t<7).map(([t,value])=>[t,value]);
  assert.deepEqual(strobe,Array.from({length:8},(_,i)=>[3+phase+i/2,i%2?'l':'h']));
  assert.deepEqual(ticks(dq).filter(([,v])=>v==='5'||v==='6').map(([t])=>t),strobe.map(([t])=>t-phase));
  assert.deepEqual(dq.data,Array.from({length:8},(_,i)=>(kind==='write'?'W':'R')+i));
}
window.WaveCanvas.undo();
assert.equal(source().signal[3].data[0],'R0');
restoreExample();
assert.equal(source().config,undefined);

const custom=['negclock',0,6,'',null,{divide:2,phase:.125,first:.75}];
const fractional=[{name:'÷2 negedge',blocks:[custom]},{name:'DQ',blocks:[['data',.375,.5,'D','7']]}];
const mixed=buildSource(fractional,[{from:[0,.125],to:[1,.375],label:'¼ T'}],6);
assert.equal(mixed.config.hscale,8);
assert.equal(mixed.signal[0].period,.125);
assert.deepEqual(ticks(mixed.signal[0]).slice(0,5),[[0,'h'],[.125,'l'],[.875,'h'],[2.125,'l'],[2.875,'h']]);
assert.deepEqual(ticks(mixed.signal[1]).slice(0,3),[[0,'z'],[.375,'7'],[.875,'z']]);
assert.equal(mixed.signal[0].node.indexOf('a'),1);
assert.equal(mixed.signal[1].node.indexOf('b'),3);
assert.deepEqual(mixed.edge,['a~>b ¼ T']);
const partial=copyRange(fractional,[],{top:0,bottom:1,left:.375,right:1.5});
assert.equal(partial.blockRows[0][1][5].phase,1.75);
const rangeTarget=[];
pasteRange(rangeTarget,[],partial,0,.25);
assert.deepEqual(ticks(buildSource(rangeTarget,[],4).signal[0]).slice(0,3),[[0,'z'],[.25,'l'],[.75,'h']]);
assert.deepEqual(window.WaveCanvas.resizeBlock(0,1,-63,'right',72,.125),[0,.125]);

const fast=(type,period,marker,phase=0)=>({name:type,blocks:[[type,0,4,'',null,{divide:period,first:period/2,phase,marker}]]});
const native=buildSource([fast('pulse',1,true),fast('negclock',1,false),fast('negclock',1,true)],[],4);
assert.deepEqual(native.signal.map(({wave})=>wave),['P...','n...','N...']);
for(const multiplier of [1/8,1/4,1/2,1,2,4,8,16,32]){
  const mixed=buildSource([...['pulse','negclock'].map(type=>{const lane=fast(type,1/multiplier,true,.125);lane.blocks[0][2]=8;return lane})],[],8);
  const [pos,neg]=mixed.signal;
  assert.equal(mixed.config.hscale*pos.period,1);
  assert.equal(pos.wave.length*pos.period,8);
  assert.equal((pos.wave.match(/H/g)||[]).length,8*multiplier);
  assert.equal((neg.wave.match(/L/g)||[]).length,8*multiplier);
  assert.equal(pos.wave.includes('L'),false);
  assert.equal(neg.wave.includes('H'),false);
}

// Fine time resolution should never shrink the WaveDrom bus caps unless the next event would overlap.
const {appendWaveBricks}=await import('./scripts/compact-wavedrom.mjs');
const brickAttrs=(x,y,attrs)=>({...attrs,transform:`translate(${x},${y})`});
const brickList=['zzz','zmv-5','vvv-5','vvv-5','vvv-5','vmv-5-6','vvv-6','vmz-6','zzz','zzz','zzz'];
const drawn=[];
appendWaveBricks(drawn,brickList,{xs:5,baseXs:20,ys:20,brickScale:.25},brickAttrs);
assert.deepEqual(drawn.filter(([tag,p])=>tag==='svg'&&p['data-bus-edge']).map(([,p])=>[p.x,p.width,p.viewBox]),[
  [5,9,'0 -1 9 22'],[25,9,'0 -1 9 22'],[35,20,'0 -1 20 22']
]);
const tight=[];
appendWaveBricks(tight,['zmv-5','vvv-5','vmv-5-6','vvv-6'],{xs:2.5,baseXs:20,ys:20,brickScale:.125},brickAttrs);
assert.deepEqual(tight.map(([,p])=>[p.x,p.width,p.viewBox]),[[0,5,'0 -1 9 22'],[5,5,'0 -1 9 22']]);

// Compact clocks share the native path classes and arrowheads; steady X tiles are not x-scaled.
const nativeStyle=[];
appendWaveBricks(nativeStyle,['Pclk','111','nclk','000','xxx','xxx','xmx','xxx'],{xs:5,baseXs:20,ys:20,brickScale:.25},brickAttrs);
assert.equal(nativeStyle[0][1]['data-clock-edge'],'Pclk');
assert.equal(nativeStyle[0][2][1].class,'s6');
assert.equal(nativeStyle[0][3][1].class,'s1');
assert.equal(nativeStyle[0][3][1].d,'M0,20 V0 H5');
const hatch=nativeStyle.find(([tag,attrs,node])=>tag==='svg'&&node?.[1]['xlink:href']==='#xxx');
assert.deepEqual([hatch[1].width,hatch[1].viewBox],[20,'0 -1 20 22']);
restoreExample('phy');
const phy=source(),out=phy.signal.at(-1);
const levels=[];for(const c of out.wave)levels.push(c==='.'?levels.at(-1):c);
assert.equal(levels[0],'x');
assert.equal(levels.at(-1),'x');
assert.equal(Array.from({length:8},(_,i)=>levels[(4.5+i)/out.period]).join(''),'10100110');
