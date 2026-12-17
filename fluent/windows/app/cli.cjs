'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const VERSION = require('./package.json').version;
const MAX = 8_000_000;
const own = (o,k) => Object.hasOwn(o,k);
const obj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const pack = project => ({format:'ScratchDrom',version:1,project});
function need(test,message){if(!test) throw Error(message);}

const commands={
  inspect:'inspect --project diagram.json',
  apply:'apply --request edits.json [--project diagram.json] [--dry-run | --out next.json]',
  export:'export --project diagram.json --out figure.png|figure.svg|figure.vsdx|figure.wave.json [--replace]',
  'fsdb-import':'fsdb-import --fsdb capture.fsdb --start 200ns --clock 2ns --cycles 16 [--signals top.ck,top.dq] --out window.json',
  'fsdb-signals':'fsdb-signals --fsdb capture.fsdb [--filter top.]',
  schema:'schema'
};
const blockOptions={
  clock:{freq:1,duty:50,negative:false,edge:true,clockShape:'square',slew:15,differential:false,dash:'none',diffMode:'clock'},
  signal:{value:'1',slew:0},bus:{value:'',color:5,fill:null,eye:false,subEye:null},special:{value:'x',zStyle:'slope',gapScope:undefined},
  text:{value:'',ink:'#263141',fill:null},pwl:{from:0,to:1,ink:'#634caa',points:null}
};
const arrowDefaults={style:'curve',heads:'end',label:'',startLabel:'',endLabel:'',ink:'#0041c4',lineStyle:'solid',order:'front',magnet:'snap',bend:-.45,labelOffset:null};
const annotationFields=['kind','a','b','at','scope','label','value','align','fill','ink','border'];
const example={protocol:1,name:'Fast clock + delayed DQ',end:4,marks:{READ:1},ops:[
  {op:'row.put',id:'ck',name:'CLK'},{op:'row.put',id:'fast',name:'CLK ×8'},{op:'row.put',id:'dq',name:'DQ'},
  {op:'block.put',id:'clk',row:'ck',kind:'clock',start:0,end:'END'},
  {op:'block.put',id:'clk8',row:'fast',kind:'clock',start:0,end:'END',freq:8,edge:false},
  {op:'block.put',id:'x',row:'dq',kind:'special',start:0,end:'READ+1/8T',value:'x'},
  {op:'block.put',id:'data',row:'dq',kind:'bus',start:'READ+1/8T',end:'END',value:'D0',color:5}
]};
const schema = {
 protocol:1,commands,
 request:{protocol:1,name:'optional ≤120-character title',end:'integer maximum/reference END in T; required for new projects',marks:'optional named times within [0,END], saved in the project; null removes a mark',ops:'ordered array; all edits validated before writing'},
 time:'Numbers in T, or a mark with optional shift e.g. READ+1/8T, END-0.25T. All rows share the axis. Export crops to actual diagram bounds like the GUI. Use an explicit X/Z/hold (= same value) to occupy empty time.',
 operations:{
  'row.put':{required:['id'],options:['name','differentialNames','diffOrder (tc | ct, default tc)','gapAfterPt (0–72 or null)','group ({id,name} or null)','index (0-based)']},
  'row.delete':{required:['id'],note:'also deletes arrows and annotations referencing the row or its blocks'},
  'block.put':{required:['id','row, kind, start, end when inserting'],options:['phase (T, offsets both start/end)','border (#RRGGBB)', 'offset (−3..3 base row heights, text/PWL only)', 'kind-specific fields below'],note:'IDs are stable; editing either end retains the other endpoint unless specified'},
  'block.delete':{required:['id'],note:'requires deleting attached arrows first'},
  'arrow.put':{required:['id','a and b when inserting'],options:{...arrowDefaults,index:'0-based arrow order'},endpoints:[{block:'block id',anchor:'left|right|top|bottom|center'},{row:'row id',time:'time',offset:'optional −3..3 base row heights, independent of added gaps'}]},
  'arrow.delete':{required:['id']},
  'annotation.put':{required:['id','kind when inserting'],kinds:{gap:['at','scope (all | row, default all)'],band:['a','b','label','fill','ink','border'],marker:['at','ink'],text:['at','value','align','ink','fill','border']},endpoint:{row:'row id',time:'number or named expression; text may extend outside 0..END',offset:'optional −3..3 base row heights; band defaults to above a and below b'},gapEndpoint:{time:'number or named expression',row:'required only for scope row'}},
  'annotation.delete':{required:['id']},
  'display.set':{options:{fontPt:'6–24 or null to reset',gapPt:'0–36 or null to reset',axis:'numeric | marks | none; numeric by default'}}
 },
 blockOptions, newFields:{signalSlew:'0–100 percent of reference 1T; 0 is vertical',diffMode:'clock | high | low | mesh; set differential:true',subEye:'Requires eye:true; {start,end,label?} with 0 ≤ start < end ≤ 1 within the bus block'}, clockSlew:"Percent of reference 1T, not the divided clock period; default 15 (0.15T). Narrow pulses cap the visible width.", enumValues:{
   freq:[8,4,2,1,.5,.25,.125],clockShape:['square','slew'],dash:['none','t','c','both'],
   signal:['0','1'],special:['x','z','u','d','|'],zStyle:['slope','step'],gapScope:['row','all'],color:[2,3,4,5,6,7,8,9],
   style:['straight','curve','curveEnd','curveStart','freeCurve','elbow','elbowStart','step','measure'],heads:['start','end','both','none'],
   lineStyle:['solid','dashed','dotted'],order:['front','back'],magnet:['snap','free']
 }, example
};
const help=`ScratchDrom ${VERSION} · local CLI (protocol 1)
${Object.values(commands).map(s=>'  scratchdrom-cli '+s).join('\n')}
  scratchdrom-cli --help | <command> --help
Windows: ScratchDrom.exe --cli <command> or scratchdrom-cli.cmd.
Linux: ./scratchdrom --cli <command> or ./scratchdrom-cli.
Pipe stdout/stderr separately on Linux or the installed Windows app.
Portable Windows: use --cwd DIR --result FILE to write the CLI response to a new file;
the NSIS launcher does not necessarily forward stdout. Default portable cwd is the EXE folder.
Exit 0 on success, 1 on error. Use schema for options and a complete example.
Project and request use UTF-8 JSON files. Relative paths resolve from the caller's cwd.`;

async function json(file){
 const f=await fs.open(path.resolve(file),'r');
 try{
  const buf=Buffer.alloc(MAX+1);
  let n=0;
  while(n<buf.length){
   const {bytesRead}=await f.read(buf,n,buf.length-n,null);
   if(!bytesRead)break;
   n+=bytesRead;
  }
  need(n<=MAX,'JSON file exceeds 8 MB.');
  return JSON.parse(buf.subarray(0,n).toString('utf8').replace(/^\uFEFF/,''));
 }finally{await f.close();}
}
async function output(file, data, replace=false){
 const dst=path.resolve(file),tmp=path.join(path.dirname(dst),'.scratchdrom-'+randomUUID()+'.tmp');
 try{
  await fs.writeFile(tmp,data,{flag:'wx'});
  if(replace) await fs.rename(tmp,dst);
  else await fs.link(tmp,dst); // publish without replacing a concurrent writer
 }finally{await fs.unlink(tmp).catch(()=>{});}
 return dst;
}
function time(v,marks){
 if(typeof v==='number'){need(Number.isFinite(v),'Non-finite time.');return v;}
 const m=typeof v==='string'&&/^([A-Za-z][\w]*)(?:([+-])(\d+(?:\.\d+)?)(?:\/(\d+))?T?)?$/.exec(v);
 need(m&&own(marks,m[1])&&(!m[4]||+m[4]>0),'Invalid time or unknown mark: '+v);
 return marks[m[1]]+(m[2]?(m[2]==='+'?1:-1)*(+m[3])/(m[4]?+m[4]:1):0);
}
const isId=v=>typeof v==='string'&&/^[a-z0-9-]{1,50}$/i.test(v);
function fields(o,keys){need(obj(o),'Expected a JSON object.');for(const k of Object.keys(o))need(keys.includes(k),'Unknown field: '+k);}
const styleOpts=['border','phase'];
function apply(p,r){
 fields(r,['protocol','name','end','marks','ops']);
 need(r.protocol===1 && Array.isArray(r.ops),'Expected protocol:1 and ops array.');
 const end=r.end??p?.cycles;
 need(Number.isInteger(end)&&end>0&&end<=100000,'END must be an integer from 1 to 100000 T.');
 const marks=Object.assign(Object.create(null),p?.marks,{END:end});
 if(own(r,'marks')){
  need(obj(r.marks),'marks must be an object.');
  for(const [k,v] of Object.entries(r.marks)){
   need(/^[A-Za-z]\w*$/.test(k)&&k!=='END'&&(v===null||typeof v==='number'&&v>=0&&v<=end),'Invalid mark: '+k);
   if(v===null)delete marks[k];else marks[k]=v;
  }
 }
 p=p?structuredClone(p):{name:'제목 없는 타이밍도',cycles:end,lanes:[],arrows:[]};
 if(own(r,'name'))p.name=r.name;
 p.cycles=end;
 const savedMarks=Object.fromEntries(Object.entries(marks).filter(([k])=>k!=='END'));
 for(const [k,v] of Object.entries(savedMarks))need(v<=end,'Mark '+k+' is after END.');
 if(Object.keys(savedMarks).length)p.marks=savedMarks;else delete p.marks;
 const row=id=>p.lanes.find(l=>l.id===id);
 const locate=id=>{for(const l of p.lanes){const b=l.blocks.find(x=>x.id===id);if(b)return [l,b];}return [];};
 const values=(o,keys)=>Object.fromEntries(keys.filter(k=>own(o,k)).map(k=>[k,o[k]]));
 const endpoint=e=>{
  if(own(e,'block')){
   fields(e,['block','anchor']);
   need(isId(e.block)&&['left','right','center','top','bottom'].includes(e.anchor),'Expected a block id and valid anchor.');
   return {block:e.block,anchor:e.anchor};
  }
  fields(e,['row','time','offset']);
  return {lane:e.row,time:time(e.time,marks),...(own(e,'offset')?{offset:e.offset}:{})};
 };
 for(const [i,o] of r.ops.entries()){
  try {
   need(obj(o),'Operation must be an object.');
   if(o.op!=='display.set')need(isId(o.id),'Expected a stable id (letters, digits, hyphens).');
   switch(o.op){
    case 'row.put':{
     fields(o,['op','id','name','differentialNames','diffOrder','gapAfterPt','group','index']);
     let l=row(o.id);
     if(!l){l={id:o.id,name:o.id,blocks:[]};p.lanes.push(l);}
     Object.assign(l,values(o,['name','differentialNames','diffOrder','gapAfterPt','group']));
     for(const k of ['group','gapAfterPt','diffOrder'])if(l[k]==null)delete l[k];
     if(own(o,'index')){
      need(Number.isInteger(o.index)&&o.index>=0&&o.index<p.lanes.length,'Row index is out of range.');
      p.lanes.splice(p.lanes.indexOf(l),1);p.lanes.splice(o.index,0,l);
     }
     break;
    }
    case 'row.delete':{
     fields(o,['op','id']);const l=row(o.id);need(l,'Unknown row: '+o.id);
     const gone=new Set(l.blocks.map(b=>b.id));
     p.lanes=p.lanes.filter(x=>x!==l);
     p.arrows=p.arrows.filter(a=>![a.a,a.b].some(e=>e.lane===l.id||gone.has(e.block)));
     if(p.annotations)p.annotations=p.annotations.filter(a=>![a.a,a.b,a.at].some(e=>e?.lane===l.id));
     break;
    }
    case 'block.put':{
     const [old,b]=locate(o.id),l=own(o,'row')?row(o.row):old,kind=o.kind??b?.kind;
     need(l,'Unknown or missing row: '+o.row);
     need(own(blockOptions,kind),'Unknown or missing block kind.');
     const keys=[...Object.keys(blockOptions[kind]),...styleOpts,...(['pwl','text'].includes(kind)?['offset']:[])];
     fields(o,['op','id','row','kind','start','end',...keys]);
     const start=own(o,'start')?time(o.start,marks):b?.start;
     const stop=own(o,'end')?time(o.end,marks):b&&b.start+b.len;
     need(Number.isFinite(start)&&Number.isFinite(stop)&&stop-start>=1/16-1e-9,'Expected start < end and length ≥ 1/16T.');
     const block={value:'',phase:0,...blockOptions[kind],...(b?.kind===kind?b:null),
      ...(kind==='clock'&&o.differential===true&&!b?.differential?{edge:false,dash:'c'}:null),...values(o,keys),kind,id:o.id,start,len:stop-start};
     need(typeof block.phase==='number'&&block.phase>=0&&block.phase<=32,'Phase must be 0–32T.');
     if(kind==='pwl'&&block.points!=null)need(Array.isArray(block.points)&&block.points.length>=2&&block.points.length<=256&&block.points.every(v=>typeof v==='number'&&v>=0&&v<=1),'PWL points must contain 2–256 levels in 0–1.');
     if(old===l)l.blocks.splice(l.blocks.indexOf(b),1,block);
     else {if(old)old.blocks.splice(old.blocks.indexOf(b),1);l.blocks.push(block);}
     break;
    }
    case 'block.delete':{
     fields(o,['op','id']);const [l,b]=locate(o.id);need(l,'Unknown block: '+o.id);
     l.blocks.splice(l.blocks.indexOf(b),1);break;
    }
    case 'arrow.put':{
     fields(o,['op','id','a','b','index',...Object.keys(arrowDefaults)]);
     const a=p.arrows.find(a=>a.id===o.id);
     const arrow={...arrowDefaults,...a,...values(o,Object.keys(arrowDefaults)),id:o.id};
     if(own(o,'a'))arrow.a=endpoint(o.a);
     if(own(o,'b'))arrow.b=endpoint(o.b);
     need(arrow.a&&arrow.b,'Missing arrow endpoints.');
     if(a)p.arrows.splice(p.arrows.indexOf(a),1,arrow);else p.arrows.push(arrow);
     if(own(o,'index')){
      need(Number.isInteger(o.index)&&o.index>=0&&o.index<p.arrows.length,'Arrow index is out of range.');
      p.arrows.splice(p.arrows.indexOf(arrow),1);p.arrows.splice(o.index,0,arrow);
     }
     break;
    }
    case 'arrow.delete':{
     fields(o,['op','id']);need(p.arrows.some(a=>a.id===o.id),'Unknown arrow: '+o.id);
     p.arrows=p.arrows.filter(a=>a.id!==o.id);break;
    }
    case 'annotation.put':{
     fields(o,['op','id',...annotationFields]);const list=p.annotations??=[];
     const i=list.findIndex(a=>a.id===o.id),old=list[i],kind=o.kind??old?.kind;
     if(kind==='gap'){
      fields(o,['op','id','kind','at','scope']);
      const scope=o.scope??old?.scope??'all',at=o.at??(old?.kind==='gap'?{time:old.at.time,...(scope==='row'&&old.at.lane?{row:old.at.lane}:{})}:null);
      need(['all','row'].includes(scope),'Expected gap scope all or row.');
      fields(at,['time','row']);
      need(scope==='all'?at.row==null:row(at.row),'Expected a row only for a row-scoped gap.');
      const annotation={id:o.id,kind,scope,at:{time:time(at.time,marks),...(scope==='row'?{lane:at.row}:{})}};
      if(i<0)list.push(annotation);else list[i]=annotation;
      break;
     }
     need(['band','marker','text'].includes(kind),'Unknown or missing annotation kind.');
     const coords=kind==='band'?['a','b']:['at'];
     const appearance=kind==='band'?['label','fill','ink','border']:kind==='marker'?['ink']:['value','align','fill','ink','border'];
     fields(o,['op','id','kind',...coords,...appearance]);
     const annotation={...(old?.kind===kind?old:null),...values(o,appearance),id:o.id,kind};
     for(const key of coords){
      if(own(o,key)){
       fields(o[key],['row','time','offset']);
       need(row(o[key].row),'Unknown annotation row: '+o[key].row);
       annotation[key]=endpoint(o[key]);
      }
      need(annotation[key],'Missing annotation endpoint: '+key);
     }
     if(i<0)list.push(annotation);else list[i]=annotation;
     break;
    }
    case 'annotation.delete':{
     fields(o,['op','id']);need(p.annotations?.some(a=>a.id===o.id),'Unknown annotation: '+o.id);
     p.annotations=p.annotations.filter(a=>a.id!==o.id);break;
    }
    case 'display.set':{
     fields(o,['op','fontPt','gapPt','axis']);const d={...p.display,...values(o,['fontPt','gapPt','axis'])};
     for(const k of ['fontPt','gapPt','axis'])if(d[k]==null)delete d[k];
     if(Object.keys(d).length)p.display=d;else delete p.display;
     break;
    }
    default:throw Error('Unknown operation: '+o.op);
   }
  }catch(e){throw Error('ops['+i+'] '+e.message);}
 }
 const refs=new Map();
 for(const l of p.lanes){
  let prev=null;
  for(const b of [...l.blocks].sort((a,b)=>a.start+a.phase-b.start-b.phase)){
   const x=b.start+b.phase,y=x+b.len;
   need(b.start>=0&&y<=end+1e-8,'Row '+l.id+' / '+b.id+': '+x+'..'+y+'T is outside 0..'+end+'T.');
   refs.set(b.id,[l,b]);
   if(b.gapScope!=null)need(b.kind==='special'&&b.value==='|'&&['all','row'].includes(b.gapScope),'gapScope requires a special | block and row or all.');
   if(b.kind==='text'||b.kind==='pwl'||b.gapScope!=null)continue;
   need(!prev||x>=prev.stop-1e-8,'Row '+l.id+': '+b.id+' overlaps '+(prev?.id??'')+' at '+x+'T.');
   prev={id:b.id,stop:y};
  }
 }
 for(const a of p.arrows)for(const e of [a.a,a.b])if(e.block){
  const ref=refs.get(e.block);
  need(ref,'Arrow '+a.id+' references a missing block: '+e.block+' (delete or reassign the arrow).');
  e.lane=ref[0].id;e.time=ref[1].start+ref[1].phase;
 }
 return p;
}
const shape=p=>({name:p.name,end:p.cycles,rows:p.lanes.length,blocks:p.lanes.reduce((n,l)=>n+l.blocks.length,0),arrows:p.arrows.length,...(p.annotations?.length?{annotations:p.annotations.length}:{})});
function parse(args,allowed,flags=[]){
 const opts=Object.create(null);
 for(let i=0;i<args.length;i++){
  const arg=args[i];need(allowed.includes(arg)&&!own(opts,arg),'Unexpected or duplicate argument: '+arg);
  opts[arg]=flags.includes(arg)?true:args[++i];
  need(opts[arg]&&(opts[arg]===true||!opts[arg].startsWith('--')),'Missing value: '+arg);
 }
 return opts;
}
async function run(argv,render,engine){
 const [cmd,...args]=argv;
 if(!cmd||cmd==='--help'||args.includes('--help'))return {help:cmd&&own(commands,cmd)?commands[cmd]+'\n\n'+help:help};
 if(cmd==='schema'){parse(args,[]);return {data:schema};}
 if(cmd==='fsdb-import'||cmd==='fsdb-signals'){
  const list=cmd==='fsdb-signals';
  const o=parse(args,list?['--fsdb','--filter']:['--fsdb','--start','--clock','--cycles','--signals','--out']);
  need(engine,'Native FSDB converter is not installed.');
  need(o['--fsdb'],commands[cmd]);
  if(!list){
   need(o['--start']&&o['--clock']&&o['--out']&&/^[1-9]\d{0,5}$/.test(o['--cycles']||'')&&+o['--cycles']<=512,commands[cmd]+' (1–512 T)');
   need(path.extname(o['--out']).toLowerCase()==='.json','FSDB output must end in .json.');
  }
  const data=await require('./fsdb.cjs').importFsdb(engine,o['--fsdb'],{
   list,start:o['--start'],clock:o['--clock'],cycles:o['--cycles'],signals:o[list?'--filter':'--signals']
  });
  if(list)return {data};
  await render('validate',data);
  const serialized=JSON.stringify(data)+'\n';
  need(Buffer.byteLength(serialized)<=MAX,'Project exceeds 8 MB; choose fewer signals or a shorter window.');
  return {path:await output(o['--out'],serialized),...shape(data.project),sourceTime:data.project.sourceTime};
 }
 if(cmd==='inspect'){
  const o=parse(args,['--project']);need(o['--project'],commands.inspect);
  const file=path.resolve(o['--project']),p=await render('validate',await json(file));
  return {path:file,...shape(p),project:pack(p)};
 }
 if(cmd==='apply'){
  const o=parse(args,['--project','--request','--out','--dry-run'],['--dry-run']);
  need(o['--request']&&Boolean(o['--out'])!==Boolean(o['--dry-run']),commands.apply);
  if(o['--out'])need(path.extname(o['--out']).toLowerCase()==='.json','Apply output must be .json.');
  const p=o['--project']?await render('validate',await json(o['--project'])):null;
  const next=await render('validate',pack(apply(p,await json(o['--request']))));
  const data=JSON.stringify(pack(next));
  need(Buffer.byteLength(data)<=MAX,'Project exceeds 8 MB.');
  return {...(o['--dry-run']?{dryRun:true}:{path:await output(o['--out'],data+'\n')}),...shape(next)};
 }
 if(cmd==='export'){
  const o=parse(args,['--project','--out','--replace'],['--replace']);need(o['--project']&&o['--out'],commands.export);
  const format=o['--out'].toLowerCase().endsWith('.wave.json')?'wavejson':path.extname(o['--out']).toLowerCase().slice(1);
  need(['png','svg','vsdx','wavejson'].includes(format),'Output must end in .png, .svg, .vsdx, or .wave.json.');
  const d=await render('export',await json(o['--project']),format);
  const data=Buffer.from(d,['png','vsdx'].includes(format)?'base64':'utf8');
  return {path:await output(o['--out'],data,o['--replace']),format,bytes:data.length};
 }
 throw Error('Unknown command: '+cmd+'. Use --help.');
}
module.exports={VERSION,run,apply,example};
