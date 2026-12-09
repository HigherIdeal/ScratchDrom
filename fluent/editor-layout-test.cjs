const {spawnSync}=require('node:child_process');
const {mkdtempSync,readFileSync,writeFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join,dirname}=require('node:path');
const assert=require('node:assert/strict');
const tmp=mkdtempSync(join(tmpdir(),'scratch-layout-'));
const read=name=>readFileSync(join(__dirname,name),'utf8');
const wd=dirname(require.resolve('wavedrom/package.json'));
const project={format:'ScratchDrom',version:1,project:{name:'Arrow & row layout',cycles:6,
 lanes:[
  {id:'one',name:'Clock',blocks:[{id:'c',kind:'clock',start:0,len:4,phase:0,value:'',freq:1,duty:50,edge:true,negative:false}]},
  {id:'two',name:'Data',blocks:[{id:'d',kind:'bus',start:0,len:4,phase:0,value:'DQ',color:5}]},
  {id:'three',name:'Command',blocks:[{id:'s',kind:'signal',start:0,len:4,phase:0,value:'1'}]}
 ],arrows:[]}};
const source=read('index.html');
const code=[join(wd,'skins/default.js'),join(wd,'wavedrom.min.js'),...['annotations.js','timing.js','visio.js','editor.js'].map(name=>join(__dirname,name))];
const run=async()=>{
 const q=sel=>document.querySelector(sel);
 const all=sel=>[...document.querySelectorAll(sel)];
 const check=(condition,message)=>{if(!condition)throw Error(message)};
 const pointer=(target,x,y,type)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y}));
 const clickPoint=(target,x,y)=>{
  pointer(target,x,y,'pointermove');
  pointer(target,x,y,'pointerdown');pointer(target,x,y,'pointerup');
 };
 let saved;
 window.showSaveFilePicker=undefined;
 URL.createObjectURL=blob=>{saved=blob;return 'blob:placeholder'};
 HTMLAnchorElement.prototype.click=()=>{};
 const save=async()=>{q('#save').click();return JSON.parse(await saved.text()).project};
 const tool=name=>{q('[data-tool='+name+']').click();q('#place-mode').click()};
 const y=el=>{const r=el.getBoundingClientRect();return r.top+r.height/2};
 const track=i=>q('[data-row-track="'+i+'"]');
 const slot=(i,time)=>track(i).getBoundingClientRect().left+time*Number(q('#zoom').value);
 const blockId=kind=>'[data-item="'+kind+'"]';

 tool('arrow');
 const band=q('.top-band .track');
 check(y(band)<track(0).getBoundingClientRect().top,'No space above first track.');
 clickPoint(band,slot(0,1),y(band));
 const resize=q('.block'+blockId('c')+' [data-edge=left]');
 const blockRect=resize.closest('.block').getBoundingClientRect();
 clickPoint(resize,blockRect.left,blockRect.top+blockRect.height/2);
 let state=await save();
 check(state.arrows.length===1,'Left resize grip consumed the arrow click.');
 check(state.arrows[0].a.lane==='one'&&state.arrows[0].a.offset<-.5,'Top band was not preserved as an exterior endpoint.');
 check(state.arrows[0].b.block==='c'&&state.arrows[0].b.anchor==='left','Arrow did not anchor to the block left edge.');
 check(state.lanes[0].blocks[0].len===4,'Clock was resized while the arrow tool was active.');

 tool('arrow');
 clickPoint(track(2),slot(2,1),y(track(2)));
 clickPoint(q(".blank-canvas .track"),slot(2,3),q(".blank-canvas .track").getBoundingClientRect().top+6);
 state=await save();
 check(state.lanes.length===3,'Arrow to unused grid space created a phantom signal row.');
 check(state.arrows[1].b.lane==='three'&&state.arrows[1].b.offset>=.5,'Bottom endpoint did not stay below last row.');

 q('[data-gap-edit="0"]').click();
 q('[data-gap-row="0"]').value=54;
 q('[data-gap-apply]').click();
 state=await save();
 check(state.lanes[0].gapAfterPt===54&&state.lanes[1].gapAfterPt==null,'Adjusting a gap affected another row.');
 const gapTrack=q('[data-gap-track="0"]');
 check(Math.abs(gapTrack.getBoundingClientRect().height-72)<1,'Editor tracks did not physically separate by 54pt.');
 check(y(track(1))-y(track(0))>110,'Track centers did not move apart.');
 tool('text');clickPoint(gapTrack,slot(0,3.5),y(gapTrack));
 state=await save();
 check(state.lanes.length===3&&state.lanes[0].blocks.find(b=>b.kind==='text')?.offset>.5,'No editable text object was placed in the lane gap.');
 check([...all('#notes [data-item]')].some(el=>el.dataset.kind==='text'),'Placed text not in editing overlay.');

 function create(name){
  q('[data-add-root]').click();q('[data-add-kind="group"]').click();
  all('[data-group-label]').at(-1).click();q('[data-group-name]').value=name;q('[data-group-action="rename"]').click();
 }
 create('Read\npaths');create('Parent');
 state=await save();
 check(state.groups?.length===2&&!state.lanes.some(l=>l.group),'Empty group catalog must exist before assigning rows.');
 const [child,parent]=state.groups;
 const card=id=>q('[data-group-card="'+id+'"]');
 const drag=(grip,target)=>{
  const x=el=>{const r=el.getBoundingClientRect();return r.left+r.width/2};
  pointer(grip,x(grip),y(grip),'pointerdown');
  pointer(window,x(target),y(target),'pointermove');
  pointer(window,x(target),y(target),'pointerup');
 };
 q('#board').setPointerCapture=()=>{};
 drag(q('[data-reorder="0"]'),card(child.id));
 drag(q('[data-reorder="0"]'),card(child.id));
 drag(q('[data-group-move="'+child.id+'"]'),card(parent.id));
 state=await save();
 check(state.lanes[1].group.name==='Read\npaths'&&state.lanes[2].group.id===child.id,'Drag did not assign groups.');
 check(state.groups.find(g=>g.id===child.id).parent===parent.id,'Drag did not nest child.');
 check(card(child.id).dataset.depth==='1'&&!card(child.id).closest('.lane')&&card(child.id).closest('.group-band'),'Nested group is not on its own vertical group band.');
 check(q('#WaveDrom_Display_0 [data-visio-group="Parent"]')&&all('#WaveDrom_Display_0 [data-visio-group]').some(g=>g.getAttribute("data-visio-group")==="Read\npaths"),'Hierarchy was not rendered.');
 drag(q('[data-group-move="'+parent.id+'"]'),card(child.id));
 check((await save()).groups.every(g=>g.id!==parent.id||!g.parent),'A cycle was introduced.');
 q('[data-group-label="'+parent.id+'"]').click();q('[data-group-action="ungroup"]').click();
 state=await save();
 check(state.groups.length===1&&!state.groups[0].parent&&state.lanes[1].group.id===child.id,'Removing a parent should lift its child while retaining membership.');
 q('#undo').click();
 check(card(child.id).dataset.depth==='1','Undo did not restore group nesting.');
 const childRect=card(child.id).getBoundingClientRect(),parentRect=card(parent.id).getBoundingClientRect();
 check(parentRect.x<childRect.x&&Math.abs(parentRect.y-childRect.y)<1,'Parent and child are not adjacent parallel bars.');
 check(Math.abs(childRect.height-(track(2).getBoundingClientRect().bottom-track(1).getBoundingClientRect().top)+4)<2,'Group bar does not span its real row bounds.');


};
try{
 const extra='<script type="application/json" id="starter-project">'+JSON.stringify(project)+'</script>'
  +code.map(p=>'<script>'+readFileSync(p,'utf8')+'</script>').join('')
  +'<script>('+run.toString()+')().then(()=>document.documentElement.dataset.result="PASS",e=>document.documentElement.dataset.result=e.message);</script>';
 const file=join(tmp,'layout.html');
 writeFileSync(file,source.replace('</html>',()=>extra+'</html>'));
 const result=spawnSync(process.env.CHROMIUM||'chromium',['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--user-data-dir='+join(tmp,'profile'),'--window-size=1440,1000','--virtual-time-budget=2000','--dump-dom',file],{encoding:'utf8',maxBuffer:16e6,timeout:20_000});
 if(result.error)throw result.error;
 assert.equal(result.stdout.match(/data-result="([^"]*)"/)?.[1],'PASS',result.stderr+'\n'+result.stdout.slice(0,600));
 console.log('Chromium editor: arrow above/left/below, independent pt spacing, gap text, nested groups, cycle prevention, undo.');
}finally{rmSync(tmp,{recursive:true,force:true});}
