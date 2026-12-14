'use strict';
((root)=>{
  // Viewport coordinates use floats; source timestamps use exact integer ticks.
  const UNIT8={eighth:1,quarter:2,half:4,one:8,two:16,four:32,eight:64};
  const scale=k=>{if(!Object.hasOwn(UNIT8,k))throw Error('지원하지 않는 격자 간격입니다.');return BigInt(UNIT8[k]);};
  const spanFor=(reference,k)=>16n*reference*scale(k)/8n;
  const ratio=(n,d)=>Number(n)/Number(d);
  function fromWindow(signals,start,stop,reference,timescale,name){
    if(stop<=start||reference<=0n)throw Error('시간 범위 또는 1T 기준이 올바르지 않습니다.');
    const pos=t=>ratio(t-start,reference);
    const lanes=signals.map((s,i)=>{
      let blockId=0;
      function block(v,a,b){
        const original=v;
        let kind='bus',value=String(v??'');
        if(v==null||/^x+$/i.test(v)){kind='special';value='x';}
        else if(/^z+$/i.test(v)){kind='special';value='z';}
        else if(s.width===1&&s.type!=='real'&&/^[01]$/.test(v)){kind='signal';value=v;}
        else if(s.type!=='real')value=value.toUpperCase();
        return {id:'block-'+i+'-'+blockId++,kind,value,
          start:pos(a),len:ratio(b-a,reference),phase:0,
          ...(kind==='bus'?{color:2}:kind==='special'&&value==='z'?{zStyle:'step'}:{}),
          source:{startTick:String(a),endTick:String(b),value:original}};
      }
      let at=start,v=s.carry;const blocks=[];
      for(const [raw,w] of s.events){
        const t=BigInt(raw);
        if(t<at||t>=stop)throw Error('파형 이벤트가 시간 창의 범위를 벗어났습니다.');
        if(t>at)blocks.push(block(v,at,t));
        v=w;at=t;
      }
      if(at<stop)blocks.push(block(v,at,stop));
      return {id:'lane-'+i,name:s.name,blocks,source:{name:s.name,width:s.width,type:s.type}};
    });
    return {format:'ScratchDrom',version:1,project:{name:String(name||'FSDB').slice(0,120),
      cycles:Math.max(1,Math.ceil(pos(stop))),lanes,arrows:[],groups:[],
      sourceTime:{format:'VCD',timescale,startTick:String(start),endTickExclusive:String(stop),ticksPerT:String(reference)}}};
  }
  function viewport(file,k){
    const p=file.project,time=p.sourceTime,base=BigInt(time.startTick),den=BigInt(time.ticksPerT)*scale(k);
    const size=t=>ratio(t*8n,den);
    const span=size(BigInt(time.endTickExclusive)-base);
    // Grid zoom is display-only. Recalculate from the exact ticks for very short pulses.
    const lanes=p.lanes.map(l=>({...l,blocks:l.blocks.map(b=>({...b,start:size(BigInt(b.source.startTick)-base),
      len:size(BigInt(b.source.endTick)-BigInt(b.source.startTick))}))}));
    return {...p,lanes,cycles:Math.max(1,Math.ceil(span-1e-12)),span};
  }
  const api={fromWindow,viewport,scale,spanFor};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.VcdScratchProject=api;
})(globalThis);
