const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const page=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const {window:w}=new JSDOM(page,{runScripts:'dangerously'});
const mount=w.document.querySelector('main');
for(const phase of [0,.125]){
 for(const [kind,value] of [['signal','1'],['bus','PREVIOUS']]){
  const gap={kind:'special',start:1,len:1,value:'|',phase};
  const data={kind:'bus',start:2,len:1,color:5,value:'DATA',phase};
  const blocks=[{kind,start:0,len:1+phase,value,color:3},gap,data,{kind:'signal',start:3+phase,len:1,value:'0'}];
  const svg=w.ScratchTiming.render(mount,{cycles:5,lanes:[{id:'dq',name:'DQ',blocks}],arrows:[]});
  const label=[...svg.querySelectorAll('[data-bus-label]')].find(el=>el.textContent==='DATA');
  const start=(2+phase)*40;
  // The rendered bus body starts after the 9 px opening cap and ends at
  // the start of the closing diagonal (3 px into the next brick).
  const center=(start+9+start+40+3)/2;
  assert.equal(Number(label.querySelector('text').getAttribute('x')),center);
  assert.equal(Number(label.getAttribute('x')),start+9+2);
  assert.ok([...svg.querySelectorAll('use')].some(u=>u.getAttribute('xlink:href')==='#gap'));
 }
}
// The stock X is 6 px horizontally across a 20 px rail separation.
const a={kind:'bus',id:'a',start:0,len:2,color:4,value:'A'};
const b={kind:'bus',id:'b',start:2,len:1,color:5,value:'B'};
const project={cycles:4,lanes:[{id:'dq',name:'DQ',blocks:[a,b,{kind:'special',id:'z',value:'z',start:3,len:1}]}],arrows:[]};
const stock=w.ScratchTiming.render(mount,project);
assert.match(stock.querySelector('#vmv-4-5 .s1').getAttribute('d'),/3,0 6,20/);
const visio=w.ScratchTiming.render(mount,project,true);
const outline=id=>visio.querySelector('[data-item="'+id+'"] > path.s1').getAttribute('d');
assert.equal(outline('a'),'M0 10L3 0H77L80 10L77 20H3Z');
assert.equal(outline('b'),'M80 10L83 0H117L120 10L117 20H83Z');
assert.match(visio.querySelector('[data-item="z"] > path.s1').getAttribute('d'),/^M120 10L123 10$/);
w.close();
console.log('Bus centered between visible caps following a gap in stock and fractional rendering.');
