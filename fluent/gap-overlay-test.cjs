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
function add(scope,t,lane){
 q('#add-gap-overlay').click();
 q('[data-opt=gapScope]').value=scope;q('[data-opt=gapScope]').dispatchEvent(new w.Event('change',{bubbles:true}));
 q('[data-opt=atTime]').value=t;
 if(lane)q('[data-opt=atLane]').value=lane;
 q('#diagram-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 assert.equal(q('#diagram-error').textContent,'');
}
(async()=>{
 const original=geometry(svg());
 add('all',2.5);
 assert.ok(gap(svg(),'all'));assert.ok(gap(q('#notes'),'all'));
 assert.deepEqual(geometry(svg()),original);
 add('row',4,'bus');
 assert.ok(gap(svg(),'row'));assert.deepEqual(geometry(svg()),original);
 const allPath=gap(svg(),'all').querySelector('path').getAttribute('d');
 const rowPath=gap(svg(),'row').querySelector('path').getAttribute('d');
 // Cropped origin is 1T, so the 2.5T marker is centered at x=60.
 assert.match(allPath,/^M56 /);assert.match(rowPath,/^M116 /);
 assert.ok(allPath.length>rowPath.length);
 q('#undo').click();assert.ok(!gap(svg(),'row'));assert.ok(gap(svg(),'all'));
 q('#redo').click();assert.ok(gap(svg(),'row'));
 const {apply}=require('./windows/app/cli.cjs');
 const marked={...file,project:apply(project,{protocol:1,marks:{READ:4},ops:[
  {op:'annotation.put',id:'break',kind:'gap',at:{time:2.5}},
  {op:'annotation.put',id:'rowbreak',kind:'gap',scope:'row',at:{time:'READ',row:'bus'}}
 ]})};
 assert.equal(JSON.stringify(marked.project.annotations),JSON.stringify([
  {id:'break',kind:'gap',scope:'all',at:{time:2.5}},
  {id:'rowbreak',kind:'gap',scope:'row',at:{time:4,lane:'bus'}}
 ]));
 const exported=await cli.ScratchCLI('export',marked,'svg');
 const svgOut=new cli.DOMParser().parseFromString(exported,'image/svg+xml');
 assert.ok(gap(svgOut,'all')&&gap(svgOut,'row'));
 assert.deepEqual(geometry(svgOut),original);
 const json=JSON.parse(await cli.ScratchCLI('export',marked,'wavejson'));
 const reopened=await cli.ScratchCLI('validate',json);
 assert.equal(JSON.stringify(reopened.annotations),JSON.stringify(marked.project.annotations));
 assert.equal(JSON.stringify(reopened.lanes),JSON.stringify((await cli.ScratchCLI('validate',file)).lanes));
 const stage=w.document.createElement('div');d.body.append(stage);
 const visio=w.ScratchTiming.render(stage,marked.project,true);
 assert.equal(gap(visio,'all').getAttribute('data-visio-group'),'Time break');
 assert.ok(visio.querySelector('[data-clock-line=c]'));
 await assert.rejects(cli.ScratchCLI('validate',{...marked,project:{...marked.project,annotations:[{id:'bad',kind:'gap',scope:'row',at:{time:3,lane:'absent'}}]}}),/생략 표시/);
 console.log('PASS: row and global overlay UI, unchanged differential/bus geometry, SVG and editable project round trip');
})().finally(()=>{w.close();cli.close()}).catch(e=>{console.error(e);process.exitCode=1;});
