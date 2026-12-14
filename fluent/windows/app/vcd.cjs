const fs=require('node:fs');
const {open}=require('node:fs/promises');
const readline=require('node:readline');
const tickLine=/^#(\d+)$/;
const limit=3000;
const lines=(file,start=0)=>{
  const input=fs.createReadStream(file,{start});
  const reader=readline.createInterface({input,crlfDelay:Infinity});
  input.on('error',e=>reader.emit('error',e));
  return {reader,close(){reader.close();input.destroy();}};
};
async function tailTick(file,first) {
  const f=await open(file);
  try {
    const {size}=await f.stat();if(size===0)return first;
    let end=size,carry='';
    const buf=Buffer.allocUnsafe(65536);
    while(end>0) {
      const at=Math.max(0,end-buf.length),len=end-at;
      const {bytesRead}=await f.read(buf,0,len,at);
      if(bytesRead!==len)throw Error('변환 결과의 길이가 달라졌습니다.');
      const parts=(buf.toString('utf8',0,len)+carry).split('\n');
      for(let j=parts.length-1;j>=(at===0?0:1);j--){
        const m=tickLine.exec(parts[j].trim()); if(m)return BigInt(m[1]);
      }
      carry=parts[0];if(carry.length>65536)throw Error('VCD 값 행이 너무 깁니다.');
      end=at;
    }
    return first;
  } finally {await f.close();}
}
async function catalogue(file) {
  const scopes=[],signals=[];
  let offset=0,body,first=0n,timescale='',pending='';
  const inp=lines(file);
  try {
    for await(const raw of inp.reader) {
      // The bundled C writer opens output in binary mode and always uses LF.
      offset+=Buffer.byteLength(raw)+1;
      const s=raw.trim();
      if(body!==undefined) {
        if(!s)continue;
        const m=tickLine.exec(s);if(m)first=BigInt(m[1]);
        break;
      }
      pending+=(pending?' ':'')+s;
      if(pending.length>65536)throw Error('VCD 선언이 너무 깁니다.');
      if(!pending.endsWith('$end'))continue;
      const a=pending.split(/\s+/);pending='';
      if(a[0]==='$timescale')timescale=a.slice(1,-1).join('');
      if(a[0]==='$scope')scopes.push(a[2]);
      if(a[0]==='$upscope')scopes.pop();
      if(a[0]==='$var'&&/^\d+$/.test(a[2])) {
        if(signals.length>=500000)throw Error('신호 선언이 500,000개를 초과했습니다.');
        signals.push({id:a[3],width:Number(a[2]),type:a[1],name:[...scopes,a.slice(4,-1).join(' ')].join('.')});
      }
      if(a[0]==='$enddefinitions')body=offset;
    }
  } finally {inp.close();}
  if(body===undefined||!signals.length||!/^([1-9]\d*)(s|ms|us|ns|ps|fs)$/.test(timescale))throw Error('시간 단위 또는 신호 선언을 읽을 수 없습니다.');
  const last=await tailTick(file,first);
  if(last<first)throw Error('시작과 종료 시간이 올바르지 않습니다.');
  return {body,signals,first:String(first),end:String(last+1n),last:String(last),timescale};
}
function valueLine(s) {
  const kind=s[0]?.toLowerCase();if(!kind)return;
  if('01xz'.includes(kind)&&s.length>1)return [s.slice(1),kind];
  if(kind==='b'||kind==='r'){
    const m=/^\S+\s+(\S+)$/.exec(s);if(m)return [m[1],s.slice(1,s.search(/\s/)).toLowerCase()];
  }
}
async function readWindow(file,meta,indices,start,end,signal,maxEvents=limit) {
  if(start<0n||end<=start||end>BigInt(meta.end))throw Error('보기 범위가 올바르지 않습니다.');
  const ids=new Set(indices.map(i=>meta.signals[i].id));
  const hist=new Map(Array.from(ids,i=>[i,{carry:null,rows:[]}]));
  let tick=0n,count=0;
  const inp=lines(file,meta.body);
  const abort=()=>inp.close();
  if(signal?.aborted){abort();throw Error('취소됨');}
  signal?.addEventListener('abort',abort,{once:true});
  try {
    for await(const raw of inp.reader) {
      const s=raw.trim();
      if(s[0]==='#'){const m=tickLine.exec(s);if(!m)throw Error('유효하지 않은 VCD 시각');tick=BigInt(m[1]);if(tick>=end)break;continue;}
      const val=s.length?valueLine(s):null;
      const h=val&&hist.get(val[0]);if(!h)continue;
      const v=val[1];
      if(tick<start){h.carry=v;continue;}
      const prev=h.rows.at(-1);
      if(prev?.[0]===tick){prev[1]=v;continue;}
      if(v===(prev?.[1]??h.carry))continue;
      if(++count>maxEvents)throw Error('이 구간은 변화가 너무 많습니다. 페이지 폭을 줄이거나 신호를 줄여주세요.');
      h.rows.push([tick,v]);
    }
  } finally {signal?.removeEventListener('abort',abort);inp.close();}
  if(signal?.aborted)throw Error('취소됨');
  return indices.map(i=>{const d=meta.signals[i],h=hist.get(d.id);return {...d,carry:h.carry,events:h.rows.map(([t,v])=>[String(t),v])};});
}
module.exports={catalogue,readWindow};
