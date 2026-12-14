'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const w=new JSDOM(html,{url:'http://localhost/?cli=1',runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;w.Blob=Blob}}).window;
const clock=(phase,options)=>({id:'clk',kind:'clock',start:0,phase,len:4,value:'',freq:1,duty:50,negative:false,edge:true,...options});
(async()=>{
 for(const phase of [.25,1])for(const style of [{},{negative:true,freq:4},{clockShape:'slew',differential:true}]){
  const b=clock(phase,style);
  for(const explicit of [false,true]){
   const row={id:'row',name:'Clock',blocks:explicit?[{id:'explicit',kind:'special',value:'x',start:0,phase:0,len:phase},b]:[b]};
   const state={name:'Phase',cycles:5,lanes:[row],arrows:[]};
   const span=w.ScratchTiming.events(row,5)[0];
   assert.equal(Boolean(span.blank),!explicit);
   assert.equal(span.stop,phase);
   const svg=await w.ScratchCLI('export',{format:'ScratchDrom',version:1,project:state},'svg');
   const doc=new w.DOMParser().parseFromString(svg,'image/svg+xml');
   const lane=doc.querySelector('#wavelane_draw_0_0');
   assert.ok(lane);
   const leadingX=[...lane.querySelectorAll('use')].some(n=>n.getAttribute('xlink:href')==='#xxx'&&+n.parentElement.getAttribute('x')<phase*40);
   const leadingCross=lane.querySelector('[data-diff-x-boundary="before"]');
   assert.equal(Boolean(leadingX||leadingCross),explicit);
   const edge=lane.querySelector('[data-clock-edge],[data-clock-line]');
   assert.ok(edge);
   const x=phase*40;
   assert.ok(edge.getAttribute('d').startsWith('M'+x+' '),edge.getAttribute('d'));
   assert.equal(doc.documentElement.getAttribute('data-time-origin'),'0');
   const mount=w.document.createElement('div');
   w.document.body.append(mount);
   const drawing=w.ScratchTiming.render(mount,state,true).querySelector('#wavelane_draw_0_0');
   assert.equal(drawing.querySelectorAll('[data-item="explicit"]').length,explicit?1:0);
   assert.ok(![...drawing.querySelectorAll('[data-visio-unknown]')].some(n=>n.getAttribute('data-visio-unknown').endsWith('at 0T')));
   mount.remove();
  }
 }
 console.log('PASS: fractional/integer phase, positive/negative and differential clocks, explicit X, SVG, Visio');
})().finally(()=>w.close()).catch(e=>{console.error(e);process.exitCode=1;});
