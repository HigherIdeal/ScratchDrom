'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const w=new JSDOM(html,{url:'http://local/?cli=1',runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;w.Blob=Blob}}).window;
const raw={signal:[
 {name:'CK',wave:'P..|..........'}, {name:'Held',wave:'0..|..........',node:'.a.....'},
 {name:'Explicit',wave:'0..|0.........',node:'.....b.'},
 {}, {name:'Bus',wave:'5..|.6........',data:['A','B']},
 {name:'rvalid',wave:'0....1....|1.0',node:'.....c....|e..'},
 {name:'rready',wave:'1.....01..|1.0',node:'......d'},
 {name:'rlast',wave:'0.........|1.0'},
 {name:'Outside gap',wave:'1.1...........'}
],edge:['a~>b go','d~>e stall']};
const read=svg=>new w.DOMParser().parseFromString(svg,'image/svg+xml');
(async()=>{
 const p=await w.ScratchCLI('validate',raw);
 const svg=read(await w.ScratchCLI('export',raw,'svg'));
 const lane=i=>svg.querySelector('#wavelane_draw_'+i+'_0');
 assert.equal(lane(3).children.length,0);
 const refs=i=>Array.from(lane(i).querySelectorAll('use'),u=>u.getAttribute('xlink:href'));
 assert.ok(!refs(1).includes('#0m0'));
 assert.ok(!refs(2).includes('#0m0'));
 for(const i of [5,6]){
  assert.ok([...svg.querySelectorAll('use')].some(u=>u.getAttribute('xlink:href')==='#gap'));
  assert.ok(!refs(i).includes('#1m1'));
  assert.ok(refs(i).includes('#1m0'));
 }
 assert.ok(refs(7).includes('#0m1'));
 assert.ok(refs(8).includes('#1m1'));
 const arrow=svg.querySelector('[data-kind="arrow"]');
 assert.equal(arrow.querySelector('path').getAttribute('stroke'),'#0041c4');
 for(const s of ['[data-arrow-caption]','[data-arrow-node]']){
  const label=arrow.querySelector(s);
  assert.equal(label.getAttribute('fill'),'#000');
  assert.match(label.getAttribute('style'),/font-size:11px/);
  assert.equal(label.previousElementSibling.getAttribute('fill'),'#fff');
 }
 const exported=JSON.parse(await w.ScratchCLI('export',raw,'wavejson'));
 assert.deepEqual(exported.signal.map(s=>s.wave),raw.signal.map(s=>s.wave));
 assert.deepEqual(exported.signal[4].data,['A','B']);
 const roundTrip=await w.ScratchCLI('export',{format:'ScratchDrom',version:1,project:p},'svg');
 assert.equal(read(roundTrip).querySelectorAll('[data-arrow-node]').length,4);
 if(process.argv[2]){
  const official=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  const result=JSON.parse(await w.ScratchCLI('export',official,'wavejson'));
  const waves=seq=>seq.flatMap(v=>Array.isArray(v)?waves(v.slice(1)):[v.wave??null]);
  assert.deepEqual(waves(result.signal),waves(official.signal));
 }
 const roundTripSvg=read(roundTrip);
 for(const i of [2,5,6]){
  const glyphs=Array.from(roundTripSvg.querySelectorAll('#wavelane_draw_'+i+'_0 use'),u=>u.getAttribute('xlink:href'));
  assert.ok(!glyphs.includes(i===2?'#0m0':'#1m1'));
 }
 console.log('PASS: flat same-level continuation after gap; real edges and WaveJSON tokens preserved; spacer; original black 11px labels; WaveJSON round trip');
})().finally(()=>w.close()).catch(e=>{console.error(e);process.exitCode=1;});
