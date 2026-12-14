'use strict';
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {catalogue,readWindow}=require('./vcd.cjs');
const {fromWindow}=require('./project.js');
const units={s:1000000000000000n,ms:1000000000000n,us:1000000000n,ns:1000000n,ps:1000n,fs:1n};
function ticks(raw,scale) {
 const m=/^(\d{1,22})(?:\.(\d{1,15}))?(s|ms|us|ns|ps|fs|ticks)?$/.exec(raw);
 if(!m)throw Error('Expected a nonnegative time, e.g. 200ns or 20000ticks: '+raw);
 const [,integer,frac,unit]=m;
 if(!unit||unit==='ticks'){
  if(frac)throw Error('Ticks must be integers.');
  return BigInt(integer);
 }
 const [,factor,base]=/^(\d+)(s|ms|us|ns|ps|fs)$/.exec(scale);
 const numerator=BigInt(integer+(frac||''))*units[unit];
 const denominator=10n**BigInt(frac?.length||0)*BigInt(factor)*units[base];
 if(numerator%denominator)throw Error('Time is not an exact multiple of the VCD tick ('+scale+'): '+raw);
 return numerator/denominator;
}
function convert(engine,input,dir) {
 const file=path.join(dir,'capture.vcd');
 return new Promise((resolve,reject)=>{
  const resources=path.dirname(engine);
  const child=spawn(engine,[input,'-o',file],{cwd:dir,windowsHide:true,stdio:['ignore','ignore','pipe'],
    env:{...process.env,TMPDIR:dir,TEMP:dir,TMP:dir,...(process.platform==='linux'?{LD_LIBRARY_PATH:resources}:{})}});
  let err='';
  child.stderr.on('data',b=>{if(err.length<4096)err+=b.toString().slice(0,4096-err.length);});
  child.on('error',reject);
  child.on('close',(code,signal)=>code===0?resolve(file):reject(Error(err.trim()||'FSDB conversion failed: '+(signal||code))));
 });
}
async function importFsdb(engine,input,options){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'scratchdrom-fsdb-'));
 try{
  const vcd=await convert(engine,path.resolve(input),dir);
  return await importVcd(vcd,options,path.basename(input));
 }finally{await fs.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}
}
async function importVcd(file,{start,clock,cycles,signals,list},label){
 const meta=await catalogue(file);
 if(list)return {timescale:meta.timescale,firstTick:meta.first,lastTick:meta.last,
   totalSignals:meta.signals.length,signals:meta.signals.filter(s=>!signals||s.name.includes(signals)).slice(0,200)
     .map(({name,width,type})=>({name,width,type}))};
 const base=ticks(clock,meta.timescale), first=ticks(start,meta.timescale),length=BigInt(cycles);
 if(base<1n||first>=BigInt(meta.end))throw Error('Clock must be positive and start must not be after the last VCD tick.');
 const end=first+base*length;
 if(end>BigInt(meta.end))throw Error('Requested window exceeds the recorded range; use a shorter window.');
 const requested=signals?.split(',').map(s=>s.trim());
 if(requested&&(!requested.length||requested.some(s=>!s)||new Set(requested).size!==requested.length||requested.length>32))
  throw Error('Select up to 32 distinct signal paths.');
 if(!requested&&meta.signals.length>32)throw Error('Specify up to 32 signal paths using --signals; use fsdb-signals to find paths.');
 const indices=requested?requested.map(name=>{
  const matches=[];meta.signals.forEach((s,i)=>{if(s.name===name)matches.push(i)});
  if(matches.length!==1)throw Error((matches.length?'Ambiguous signal: ':'Unknown signal: ')+name);
  return matches[0];
 }):meta.signals.map((_,i)=>i);
 const wave=await readWindow(file,meta,indices,first,end,undefined,20000);
 const result=fromWindow(wave,first,end,base,meta.timescale,label);
 result.project.cycles=Number(length);
 for(const lane of result.project.lanes){
  if(lane.name.length>48)lane.name=lane.name.slice(0,32)+'…'+lane.name.slice(-15);
  for(const b of lane.blocks){
   if(b.kind==='bus'&&b.value.length>120)b.value=b.value.slice(0,58)+'…'+b.value.slice(-61);
   if(!(b.len>0)||b.start+b.len===b.start)throw Error('A pulse is too narrow for the editor coordinates; use a shorter window or a smaller 1T.');
  }
 }
 return result;
}
module.exports={importFsdb,importVcd,ticks};
