const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {apply}=require('./windows/app/cli.cjs');
const page=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const clock={id:'clk',kind:'clock',start:0,len:10,phase:0,value:'',freq:1,duty:50,edge:false,negative:false,clockShape:'slew'};
const lanes=[1,.5,.25,.125,8].map((freq,i)=>({id:'clk-'+i,name:freq===1?'×1':freq>1?'×8':'÷'+1/freq,blocks:[{...clock,id:'b-'+i,freq}]}));
lanes.push({id:'custom',name:'÷8 · 30%',blocks:[{...clock,id:'b-custom',freq:.125,slew:30,negative:true,differential:true,dash:'c'}]});
const project={format:'ScratchDrom',version:1,project:{name:'Slew',cycles:10,lanes,arrows:[]}};
const html=page.replace('</title>',()=>'</title><script id="starter-project" type="application/json">'+JSON.stringify(project)+'</script>');
const w=new JSDOM(html,{runScripts:'dangerously',beforeParse(w){w.structuredClone=structuredClone;}}).window;
const q=s=>w.document.querySelector(s);
const diagram=()=>q('#WaveDrom_Display_0 svg');
const width=path=>{
 const pts=[...path.getAttribute('d').matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(([,x,y])=>[+x,+y]);
 pts.slice(1).forEach(([x],i)=>assert.ok(x>=pts[i][0]));
 return pts.slice(1).map(([x,y],i)=>Math.abs(y-pts[i][1])===20?x-pts[i][0]:null).filter(x=>x!==null);
};
assert.equal(w.ScratchTiming.DEFAULT_SLEW,15);
for(const [i,pixels] of [6,6,6,6,2.25,12].entries()){
 for(const path of diagram().querySelectorAll('#wavelane_draw_'+i+'_0 [data-clock-line]')){
  const spans=width(path);assert.ok(spans.length>0);
  spans.forEach(x=>assert.ok(Math.abs(x-pixels)<1e-6,`row ${i}: ${x} !== ${pixels}`));
 }
}
if(process.env.QA_SVG)fs.writeFileSync(process.env.QA_SVG,new w.XMLSerializer().serializeToString(diagram()));
const change=(el,value)=>{el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
q('.block[data-item=b-3]').dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true}));
assert.equal(q('[data-opt=slew]').value,'15');
change(q('[data-opt=slew]'),'25');
q('#apply-item').click();
assert.equal(width(diagram().querySelector('#wavelane_draw_3_0 [data-clock-line]'))[0],10);
q('[data-tool=clock]').click();
assert.equal(q('[data-opt=slew]').value,'15'); // block edit did not change the next placement
const fromCLI=apply(null,{protocol:1,end:10,ops:[{op:'row.put',id:'clock'},{op:'block.put',id:'b',row:'clock',kind:'clock',start:0,end:'END',freq:.125,clockShape:'slew'}]});
assert.equal(fromCLI.lanes[0].blocks[0].slew,15);
w.close();
console.log('15%-of-1T slew for ×1/÷2/÷4/÷8, narrow pulse cap, per-block override, CLI default verified.');
