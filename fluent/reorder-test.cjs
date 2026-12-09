const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
(async()=>{
 const saved=[];
 const fixture=JSON.parse(fs.readFileSync(__dirname+'/ScratchDrom-Pseudo-Channel-Differential.json'));
 const page=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
 const open=project=>new JSDOM(page.replace('</title>',()=>'</title>'+'<script type="application/json" id="starter-project">'+JSON.stringify(project)+'</script></body>'),{
  runScripts:'dangerously',pretendToBeVisual:true,
  beforeParse(w){w.structuredClone=structuredClone;w.Blob=Blob;w.URL.createObjectURL=b=>{saved.push(b);return 'blob:test'};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};}
 }).window;
 const w=open(fixture),q=s=>w.document.querySelector(s);
 const rect=(top,height)=>({top,height,bottom:top+height,left:0,right:1000});
 q('#board').getBoundingClientRect=()=>rect(100,900);
 q('#scroller').getBoundingClientRect=()=>rect(100,500);
 const setRuler=()=>{q('.ruler').getBoundingClientRect=()=>rect(100,33);};
 w.document.elementFromPoint=(x,y)=>x>=0&&x<1000&&y>=133&&y<600?q('[data-row-track="1"]'):null;
 const ptr=(target,type,x,y)=>target.dispatchEvent(new w.MouseEvent(type,{button:0,clientX:x,clientY:y,bubbles:true,cancelable:true}));
 const key=(target,k)=>target.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
 const grip=i=>q('[data-reorder="'+i+'"]');
 const save=async()=>{q('#save').click();return JSON.parse(await saved.at(-1).text());};
 const original=(await save()).project;
 setRuler();
 ptr(grip(0),'pointerdown',10,160);
 ptr(w,'pointermove',10,265);
 assert.equal(q('#row-drop-line').hidden,false);
 ptr(w,'pointerup',10,265);
 const moved=await save(), [first,second,...rest]=original.lanes;
 assert.deepEqual(moved.project.lanes,[second,first,...rest]);
 assert.deepEqual(moved.project.arrows,original.arrows);
 assert.equal(q('.lane [data-reorder]').getAttribute('aria-label'),second.name+' 순서 이동');
 const reopened=open(moved);
 assert.equal(reopened.document.querySelector('.row-grip').getAttribute('aria-label'),second.name+' 순서 이동');
 assert.ok(reopened.document.querySelector('#WaveDrom_Display_0 svg'));
 reopened.close();
 q('#undo').click();assert.deepEqual((await save()).project,original);
 q('#redo').click();assert.deepEqual((await save()).project,moved.project);
 key(grip(1),'ArrowUp');assert.deepEqual((await save()).project,original);
 setRuler();ptr(grip(0),'pointerdown',10,160);ptr(w,'pointermove',10,265);key(grip(0),'Escape');
 ptr(w,'pointerup',10,265);assert.deepEqual((await save()).project,original);
 setRuler();ptr(grip(0),'pointerdown',10,160);ptr(w,'pointermove',10,265);ptr(w,'pointerup',1001,265);
 assert.deepEqual((await save()).project,original);
 w.close();console.log('Drag/drop insertion, cancel, undo/redo, keyboard, saved row order, preview and arrow anchors pass.');
})().catch(e=>{console.error(e);process.exitCode=1});
