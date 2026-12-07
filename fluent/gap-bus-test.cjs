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
w.close();
console.log('Bus centered between visible caps following a gap in stock and fractional rendering.');
