'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const w=new JSDOM(html,{url:'http://local/?cli=1',runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;w.Blob=Blob}}).window;
const raw={signal:[
 {name:'Top',wave:'01..0...',node:'.a.B....'},
 ['Column',{name:'Bottom',wave:'0...1...',node:'....c..D'}]
],edge:['a~>c All','B-~>c End','a~->D Start','B|->D']};
(async()=>{
 const p=await w.ScratchCLI('validate',raw);
 assert.deepEqual(Array.from(p.arrows,a=>a.style),['curve','curveEnd','curveStart','elbowStart']);
 assert.deepEqual(Array.from(p.arrows,a=>[a.startLabel,a.endLabel]),[['a','c'],['','c'],['a',''],['','']]);
 const svg=await w.ScratchCLI('export',raw,'svg');
 const doc=new w.DOMParser().parseFromString(svg,'image/svg+xml');
 const arrows=[...doc.querySelectorAll('[data-kind="arrow"]')];
 for(const ar of arrows){
  assert.equal(ar.querySelector('path').getAttribute('stroke'),'#0041c4');
  assert.equal(ar.querySelector('path').getAttribute('stroke-width'),'1');
  assert.equal(ar.querySelectorAll('[data-arrowhead]').length,1);
 }
 const nodes=arrows.flatMap(ar=>[...ar.querySelectorAll('[data-arrow-node]')].map(t=>t.textContent));
 assert.deepEqual(nodes,['a','c']);
 const pts=i=>arrows[i].querySelector('path').getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
 const [x,y,c1x,c1y,c2x,c2y,z,zz]=pts(0);
 assert.equal(x,46);assert.equal(z,166);
 assert.equal(c1x,x+.7*(z-x));assert.equal(c2x,x+.3*(z-x));
 assert.equal(c1y,y);assert.equal(c2y,zz);
 assert.equal(pts(1)[4],pts(1)[6]);assert.equal(pts(2)[2],pts(2)[0]);
 const out=JSON.parse(await w.ScratchCLI('export',raw,'wavejson'));
 assert.deepEqual(out.edge,raw.edge);
 const saved={format:'ScratchDrom',version:1,project:p};
 saved.project.arrows[0].ink='#ff0000';
 saved.project.arrows[0].bend=.8;
 const prior=await w.ScratchCLI('validate',saved);
 assert.equal(prior.arrows[0].style,'freeCurve');
 assert.equal(prior.arrows[0].ink,'#ff0000');
 if(process.argv[2]){
  const sample=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  const project=await w.ScratchCLI('validate',sample);
  assert.deepEqual(Array.from(project.arrows,a=>[a.style,a.heads,a.label]),[['curve','end','accept'],['curve','end','+2 cyc'],['curve','end','stall']]);
  const svg=await w.ScratchCLI('export',sample,'svg');
  assert.match(svg,/d="M46 45 C102 45 70 75 126 75"/);
  assert.match(svg,/d="M126 75 C182 75 150 195 206 195"/);
  assert.match(svg,/d="M246 225 C386 225 306 195 446 195"/);
  assert.match(svg,/data-arrow-node/);
 }
 console.log('PASS: WaveDrom cubic profiles, blue strokes, labels, and editable JSON/WaveJSON');
})().finally(()=>w.close()).catch(e=>{console.error(e);process.exitCode=1;});
