'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{JSDOM}=require('jsdom');
const project={name:'Overlay',cycles:8,arrows:[],lanes:[
 {id:'clock',name:'CK_t / CK_c',blocks:[{id:'ck',kind:'clock',start:1,len:6,phase:.125,freq:2,value:'',duty:50,edge:false,negative:false,clockShape:'slew',differential:true,slew:15,dash:'c'}]},
 {id:'bus',name:'DQ',blocks:[{id:'b1',kind:'bus',start:1,len:3,phase:0,value:'AA',color:3},{id:'b2',kind:'bus',start:4,len:3,phase:0,value:'BB',color:5}]},
 {id:'sig',name:'VALID',blocks:[{id:'s',kind:'signal',start:1,len:6,phase:0,value:'1'}],gapAfterPt:18}
]};
const html=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const file={format:'ScratchDrom',version:1,project};
const src=html.replace('</title>','</title><script type="application/json" id="starter-project">'+JSON.stringify(file)+'</script>');
const open=(source,url)=>new JSDOM(source,{url,runScripts:'dangerously',beforeParse(w){
 w.structuredClone=structuredClone;w.Blob=Blob;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false};
}}).window;
const w=open(src,'https://example.test'),d=w.document,q=s=>d.querySelector(s);
const cli=open(html,'https://example.test/?cli=1');
const svg=()=>q('#WaveDrom_Display_0 svg');
const geometry=s=>[...s.querySelectorAll('[data-clock-line], [id^="wavelane_draw_"] use')]
 .map(e=>[e.getAttribute('d'),e.getAttribute('xlink:href'),e.getAttribute('transform')]);
const gap=(root,scope)=>root.querySelector('[data-gap-scope="'+scope+'"]');
function choose(key,value){
 const select=q('[data-opt='+key+']');
 select.value=value;
 select.dispatchEvent(new w.Event('input',{bubbles:true}));
}
function pointer(type,target,x,y){
 target.dispatchEvent(new w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:x,clientY:y}));
}
(async()=>{
 const original=geometry(svg());
 assert.equal(q('#add-gap-overlay'),null);
 const track=q('[data-row-track="0"]'), px=parseFloat(track.closest('#board').style.getPropertyValue('--major'));
 const clock=q('[data-item=ck]');
 track.getBoundingClientRect=()=>({left:0,top:0});
 q('[data-tool=special]').click();
 choose('value','|');assert.equal(q('[data-opt=gapScope]').value,'row');
 choose('gapScope','all');q('#place-mode').click();
 // Click directly on the sloped differential clock block, not on a vacant lane.
 pointer('pointerdown',clock,2.5*px,15);
 pointer('pointerup',clock,2.5*px,15);
 const mark=gap(svg(),'all');assert.ok(mark);
 const editorMark=gap(q('#notes'),'all');assert.ok(editorMark.dataset.item);
 assert.deepEqual(geometry(svg()),original);
 // Original glyph on each row, separated even when the configured gap is 0 pt.
 const checkRows=root=>{
  const rows=[...gap(root,'all').querySelectorAll('[data-gap-row]')];
  assert.deepEqual(rows.map(e=>e.getAttribute('data-gap-row')),['clock','bus','sig']);
  const bounds=rows.map(el=>{
   const path=el.querySelector('path[stroke]').getAttribute('d');
   assert.match(path,/^M53 [\d.]+C58 [\d.]+ 58 -?[\d.]+ 63 -?[\d.]+M57 /);
   return {bottom:+path.match(/^M53 ([\d.]+)/)[1],top:+path.match(/ 63 (-?[\d.]+)M/)[1]};
  });
  assert.ok(bounds.every(({top,bottom},i)=>bottom-top<=24&&(!i||top-bounds[i-1].bottom>=1)));
 };
 checkRows(svg());
 editorMark.querySelector('rect').dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true}));
 assert.equal(q('[data-opt=gapScope]').value,'all');
 choose('gapScope','row');q('#apply-item').click();
 assert.ok(gap(svg(),'row'));assert.ok(!gap(svg(),'all'));
 assert.deepEqual(geometry(svg()),original);
 const row=gap(svg(),'row').querySelector('path[stroke]').getAttribute('d');
 assert.match(row,/^M53 /);
 assert.deepEqual([...gap(svg(),'row').querySelectorAll('[data-gap-row]')].map(el=>el.getAttribute('data-gap-row')),['clock']);
 q('#undo').click();assert.ok(gap(svg(),'all'));
 q('#redo').click();assert.ok(gap(svg(),'row'));
 const {apply}=require('./windows/app/cli.cjs');
 const marked={...file,project:apply(project,{protocol:1,ops:[
  {op:'block.put',row:'clock',id:'break',kind:'special',value:'|',start:2,end:3,gapScope:'all'},
  {op:'annotation.put',id:'old-break',kind:'gap',scope:'row',at:{time:4,row:'bus'}}
 ]})};
 const exported=await cli.ScratchCLI('export',marked,'svg');
 const svgOut=new cli.DOMParser().parseFromString(exported,'image/svg+xml');
 assert.ok(gap(svgOut,'all')&&gap(svgOut,'row'));
 checkRows(svgOut);
 const dense=await cli.ScratchCLI('export',{...marked,project:{...marked.project,display:{gapPt:0},lanes:marked.project.lanes.map(l=>({...l,gapAfterPt:0}))}},'svg');
 checkRows(new cli.DOMParser().parseFromString(dense,'image/svg+xml'));
 assert.deepEqual(geometry(svgOut),original);
 const json=JSON.parse(await cli.ScratchCLI('export',marked,'wavejson'));
 const reopened=await cli.ScratchCLI('validate',json);
 assert.equal(reopened.lanes[0].blocks.find(b=>b.id==='break').gapScope,'all');
 assert.equal(reopened.annotations[0].id,'old-break');
 const stage=w.document.createElement('div');d.body.append(stage);
 const visio=w.ScratchTiming.render(stage,marked.project,true);
 assert.equal(gap(visio,'all').getAttribute('data-visio-group'),'Time break');
 assert.ok(visio.querySelector('[data-clock-line=c]'));
 if(process.env.PREVIEW_SVG)fs.writeFileSync(process.env.PREVIEW_SVG,exported);
 console.log('PASS: Special → Gap over a differential clock, original glyph and separate per-row glyphs, including at 0 pt; unchanged edges; reopen and Visio');
})().finally(()=>{w.close();cli.close()}).catch(e=>{console.error(e);process.exitCode=1;});
