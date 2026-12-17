'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const p={format:'ScratchDrom',version:1,project:{name:'Test',cycles:4,lanes:[
 {id:'row',name:'DQ',blocks:[{id:'data',kind:'bus',value:'OLD',color:2,start:0,len:4,phase:0}]}
],arrows:[]}};
const template=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const src=template.replace('</title>','</title><script type="application/json" id="starter-project">'+JSON.stringify(p)+'</script>');
let child=new JSDOM(''),opens=0,clipboard;
const dom=new JSDOM(src,{runScripts:'dangerously',url:'https://example.test',beforeParse(w){
 w.structuredClone=structuredClone;
 w.open=()=>{opens++;child.window.focus=()=>{};return child.window;};
 Object.defineProperty(w.navigator,'clipboard',{value:{writeText:v=>{clipboard=v;return Promise.resolve()}}});
}});
const w=dom.window,d=w.document,$=x=>d.querySelector(x);
(async()=>{
 $('#popout').click();
 const old=child.window.document;
 const sheet=old.querySelector('#sheet');
 const surface=old.querySelector('.surface');
 assert.match(sheet.textContent,/OLD/);
 const axis=$('#time-axis'),ticks=()=>sheet.querySelectorAll('#gmarks_0 text').length;
 const grid=sheet.querySelectorAll('#gmarks_0 line').length;
 assert.ok(ticks()>0&&grid>0);
 for(const label of sheet.querySelectorAll('#gmarks_0 text, #wavelane_0_0 > text, [data-bus-label] text')){
  assert.match(label.style.fontFamily,/Times New Roman/);assert.match(label.style.fill,/^(#000|rgb\(0, 0, 0\))$/);
 }
 axis.value='none';axis.dispatchEvent(new w.Event('change'));
 assert.equal($('.ticks').children.length,0);assert.equal(ticks(),0);
 assert.equal(sheet.querySelectorAll('#gmarks_0 line').length,grid);
 $('#undo').click();assert.ok(ticks()>0);assert.equal(axis.value,'numeric');
 $('#redo').click();assert.equal(ticks(),0);assert.equal(axis.value,'none');
 axis.value='numeric';axis.dispatchEvent(new w.Event('change'));assert.ok(ticks()>0);
 surface.dispatchEvent(new child.window.MouseEvent('pointerdown',{clientX:10,clientY:20,button:0}));
 surface.dispatchEvent(new child.window.MouseEvent('pointermove',{clientX:45,clientY:85,button:0}));
 surface.dispatchEvent(new child.window.MouseEvent('pointerup'));
 surface.dispatchEvent(new child.window.WheelEvent('wheel',{ctrlKey:true,deltaY:-80,clientX:90,clientY:100,cancelable:true}));
 const transform=sheet.style.transform;
 assert.notEqual(transform,'translate(20px,20px) scale(1)');
 const label=$('[data-inline="value"]');
 label.dispatchEvent(new w.MouseEvent('dblclick',{bubbles:true,cancelable:true}));
 const field=$('.inline-caption');
 assert.ok(field);
 field.value='NEW';field.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,bubbles:true,cancelable:true}));
 assert.match(sheet.textContent,/NEW/);assert.equal(sheet.style.transform,transform);
 $('#undo').click();assert.match(sheet.textContent,/OLD/);
 $('#redo').click();assert.match(sheet.textContent,/NEW/);
 $('#popout').click();assert.equal(opens,1);assert.equal(sheet.style.transform,transform);
 $('#popout').focus();
 const block=$('.block');block.focus();
 block.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Delete',bubbles:true,cancelable:true}));
 assert.equal(sheet.querySelector('svg'),null);assert.match(sheet.textContent,/미리 볼/);
 $('#undo').click();assert.match(sheet.textContent,/NEW/);
 console.log('PASS: pop-out updates edits, undo, redo, delete and restore without reopening or clearing pan/zoom');
})().finally(()=>{w.close();child.window.close()}).catch(e=>{console.error(e);process.exitCode=1;});
