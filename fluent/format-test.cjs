const assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const source=fs.readFileSync(__dirname+'/ScratchDrom-Fluent-Prototype.html','utf8');
const project={format:'ScratchDrom',version:1,project:{name:'Format',cycles:4,lanes:[
 {id:'dq',name:'Data',blocks:[{id:'bus',kind:'bus',start:0,len:4,phase:0,color:5,value:'A'}]},
 {id:'note',name:'Note',blocks:[{id:'text',kind:'text',start:1,len:2,phase:0,value:'Label'}]}
],arrows:[{id:'ar',a:{lane:'dq',time:1},b:{lane:'note',time:3},style:'straight',heads:'end',label:'Go'}]}};
const files=[];
const open=p=>new JSDOM(source.replace('</title>','</title><script id="starter-project" type="application/json">'+JSON.stringify(p)+'</script>'),{runScripts:'dangerously',beforeParse(w){
 w.structuredClone=structuredClone;w.Blob=Blob;w.URL.createObjectURL=b=>{files.push(b);return 'blob:ok'};
 w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
}}).window;
(async()=>{
 const w=open(project),q=s=>w.document.querySelector(s),menu=q('#format-popover');
 const right=s=>{q(s).dispatchEvent(new w.MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2,clientX:52,clientY:60}));assert.equal(menu.hidden,false)};
 const swatch=value=>{q('#format-popover input[value="'+value+'"]').click();assert.equal(menu.hidden,true)};
 right('.block[data-item=bus]');swatch('#b02a37');
 assert.equal(q('.block[data-item=bus]').style.borderColor,'rgb(176, 42, 55)');
 q('#undo').click();assert.equal(q('.block[data-item=bus]').style.borderColor,'');
 q('#redo').click();assert.equal(q('.block[data-item=bus]').style.borderColor,'rgb(176, 42, 55)');
 right('#notes [data-item=ar] path');swatch('#107c41');
 assert.equal(q('#WaveDrom_Display_0 [data-item=ar] path').getAttribute('stroke'),'#107c41');
 assert.equal(q('#WaveDrom_Display_0 [data-item=ar] [data-arrowhead]').getAttribute('fill'),'#107c41');
 right('#notes [data-item=text] rect');
 const picker=q('#format-popover input[type=color]');picker.value='#3571ab';picker.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(menu.hidden,true);
 assert.equal(q('#WaveDrom_Display_0 [data-item=text] rect').getAttribute('stroke'),'#3571ab');
 q('[data-export=svg]').click();
 assert.match(await files.at(-1).text(),/stroke="#3571ab"/);
 q('#save').click();const saved=JSON.parse(await files.at(-1).text());
 assert.equal(saved.project.lanes[0].blocks[0].border,'#b02a37');
 assert.equal(saved.project.lanes[1].blocks[0].border,'#3571ab');
 assert.equal(saved.project.arrows[0].ink,'#107c41');
 const reopen=open(saved);assert.equal(reopen.document.querySelector('.block[data-item=bus]').style.borderColor,'rgb(176, 42, 55)');reopen.close();
 right('#notes [data-item=ar] path');q('#format-popover [data-reset-color]').click();
 assert.equal(q('#WaveDrom_Display_0 [data-item=ar] path').getAttribute('stroke'),'#344b66');
 right('.block[data-item=bus]');w.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape'}));assert.equal(menu.hidden,true);
 w.close();console.log('Context format: block, arrow, text, SVG, undo, JSON reopen, reset pass');
})().catch(e=>{console.error(e);process.exitCode=1});
