(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg', XLINK='http://www.w3.org/1999/xlink';
  const FONT="'Times New Roman', 'Liberation Serif', serif";
  const T=40, BRICK=20, EPS=1e-7, DEFAULT_SLEW=15;
  const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
  const begin=b=>num(b.start)+num(b.phase);
  const end=b=>begin(b)+Math.max(0,num(b.len,1));
  const blockValue=b=>{
    if(!b) return 'x';
    if(b.kind==='bus') return String(Math.min(9,Math.max(2,Math.trunc(num(b.color,2)))));
    const v=String(b.value??'1').toLowerCase();
    if(b.kind==='special') return v==='gap'||v==='|'?'|':(['x','z','u','d'].includes(v)?v:'x');
    return v==='0'||v==='low'?'0':'1';
  };
  const clockDelay=b=>b.kind==='clock'&&num(b.phase)>0;
  const clocksym=b=>b.negative?(b.edge?'N':'n'):(b.edge?'P':'p');
  const dial=b=>Math.min(32,Math.max(1/32,num(b.freq,1)));
  const ratio=b=>Math.min(99,Math.max(1,num(b.duty,50)))/100;
  const firstRatio=b=>b.negative?1-ratio(b):ratio(b);
  const styledClock=b=>b?.kind==='clock'&&(b.clockShape==='slew'||b.differential||b.dash==='t'||b.dash==='both');
  const clockHalf=b=>b.clockShape==='slew'?Math.min(num(b.slew,DEFAULT_SLEW)/100,Math.min(ratio(b),1-ratio(b))/dial(b)*.9)/2:0;
  const diffMode=b=>b?.kind==='clock'&&b.differential&&['high','low','mesh'].includes(b.diffMode)?b.diffMode:'clock';
  const eyeBus=b=>b?.kind==='bus'&&b.eye===true;
  const signalSlew=b=>b?.kind==='signal'?Math.min(100,Math.max(0,num(b.slew))):0;
  const instantZ=b=>b?.kind==='special'&&b.value==='z'&&b.zStyle==='step';
  const borderPaint=b=>typeof b?.border==='string'&&/^#[a-f0-9]{6}$/i.test(b.border)?b.border:null;
  const customBus=b=>b?.kind==='bus'&&typeof b.fill==='string'&&/^#[a-f0-9]{6}$/i.test(b.fill)?b.fill:null;
  const gapBlock=b=>b?.kind==='special'&&b.value==='|'&&['row','all'].includes(b.gapScope);
  const outer=b=>b.kind==='pwl'||b.kind==='text'||gapBlock(b);
  function differentialNames(lane){
    if(!lane?.blocks.some(b=>b.kind==='clock'&&b.differential))return null;
    const parts=String(lane.name||'').split('/').map(s=>s.trim());
    const legacy=parts.length===2&&parts.every(Boolean)?parts:null;
    const names=lane.differentialNames||legacy||['CK_t','CK_c'];
    return lane.diffOrder==='ct'?[names[1],names[0]]:names;
  }
  const waveName=lane=>differentialNames(lane)?.join(' / ')||String(lane.name||' ');
  const blocksOf=l=>[...l.blocks].filter(b=>end(b)>begin(b)).sort((a,b)=>begin(a)-begin(b));
  const justStock=blocks=>blocks.every(b=>!clockDelay(b)&&!outer(b)&&!instantZ(b)&&!eyeBus(b)&&!signalSlew(b)&&Number.isInteger(begin(b))&&Number.isInteger(end(b))&&
      (b.kind!=='clock'||(dial(b)===1&&ratio(b)===.5&&!styledClock(b)))&&!(blockValue(b)==='|'&&begin(b)===0));
  const at=(blocks,t)=>blocks.findLast(b=>begin(b)<=t+EPS&&t<end(b)-EPS);
  function carriesGap(held,next){
    if(!held||!next||held.kind!==next.kind||next.waveContinue===false)return false;
    if(next.kind==='bus')return next.waveContinue===true&&blockValue(held)===blockValue(next)&&held.value===next.value;
    if(next.kind==='clock')return clocksym(held)===clocksym(next);
    return blockValue(held)===blockValue(next);
  }
  function standardLane(lane, count, flatGapLevels=false) {
    if(lane.waveSpacer&&!lane.blocks.length)return {};
    const blocks=blocksOf(lane).filter(b=>!outer(b));
    let wave='',data=[],prev=null,held=null,gap=false;
    for(let i=0;i<count;i++){
      const b=at(blocks,i),v=blockValue(b);
      if(v==='|'){
        wave+=i&&b===prev?'.':i?'|':'x';
        gap=true;
      }else{
        // A same-level reassertion after a gap has no visible edge. Preserve the token in WaveJSON export.
        const levelHeld=flatGapLevels&&held?.kind==='signal'&&b?.kind==='signal'&&blockValue(held)===v;
        if(i&&(b===prev||(gap&&(levelHeld||carriesGap(held,b)))))wave+='.';
        else if(b?.kind==='clock')wave+=clocksym(b);
        else {
          wave+=v;
          if(b?.kind==='bus')data.push(String(b.value??''));
        }
        gap=false;held=b;
      }
      prev=b;
    }
    return {name:waveName(lane),wave,...(data.length?{data}:{})};
  }
  function events(lane, count) {
    const blocks=blocksOf(lane).filter(b=>!outer(b));
    const points=[0,count],delays=[];
    const imported=blocks.length>0&&blocks.every(b=>b.source&&b.kind!=='clock');
    for(const b of blocks){
      const start=begin(b),stop=end(b);
      if(clockDelay(b)){
        const base=num(b.start);delays.push([base,start]);
        if(base>0&&base<count&&!at(blocks,base))points.push(base);
      }
      if(start>0&&start<count)points.push(start);
      if(stop>0&&stop<count)points.push(stop);
      if(b.kind==='clock'&&diffMode(b)==='clock'){
        const period=1/dial(b);
        for(let i=0;start+i*period<Math.min(stop,count)-EPS;i++){
          const up=start+i*period, down=up+period*firstRatio(b);
          if(up>0&&up<count) points.push(up);
          if(down>0&&down<Math.min(stop,count)-EPS) points.push(down);
        }
      }
    }
    const ordered=[...new Set(imported?points:points.map(p=>Math.round(p*1e8)/1e8))].sort((a,b)=>a-b);
    return ordered.slice(0,-1).map((start,i)=>{
      const stop=ordered[i+1],mid=start+(stop-start)/2;
      const b=imported?blocks.findLast(b=>begin(b)<=start&&start<end(b)):at(blocks,mid);
      if(!b&&delays.some(([a,z])=>mid>=a&&mid<z))return {start,stop,blank:true,value:'x'};
      if(b?.kind!=='clock') return {start,stop,b,value:blockValue(b)};
      const mode=diffMode(b);
      if(mode!=='clock')return {start,stop,b,value:mode==='high'?'1':mode==='low'?'0':'x',clock:true};
      const n=(start-begin(b))*dial(b);
      const active=(n-Math.floor(n+EPS))<firstRatio(b)-EPS;
      const value=(active!==!!b.negative)?'1':'0';
      const edge=active&&b.edge&&Math.abs(n-Math.round(n))<EPS;
      return {start,stop,b,value,clock:true,edge};
    });
  }
  function coarseLane(lane,count,scale){
    if(lane.waveSpacer&&!lane.blocks.length)return {};
    const spans=events(lane,count);
    const data=[], wave=[];
    let j=0,prev=-1,held=null,gap=false;
    for(let i=0;i<count*scale;i++){
      const t=i/scale+EPS;
      while(j+1<spans.length&&spans[j].stop<=t)j++;
      const s=spans[j];
      if(j===prev)wave.push('.');
      else {
        const continued=gap&&held&&held.value===s.value&&carriesGap(held.b,s.b)&&(!s.clock||!s.edge);
        wave.push(continued?'.':s.value==='|'?(i?'|':'x'):s.clock&&diffMode(s.b)==='clock'?(s.edge?(s.value==='1'?'H':'L'):s.value==='1'?'h':'l'):s.value);
        if(!continued&&s.b?.kind==='bus')data.push(String(s.b.value??''));
        gap=s.value==='|';
        if(!gap)held=s;
      }
      prev=j;
    }
    return {name:waveName(lane),wave:wave.join(''),period:1/scale,...(data.length?{data}:{})};
  }
  function groupCatalog(state){
    const groups=new Map();
    for(const l of state.lanes||[])if(l?.group?.id&&!groups.has(l.group.id))groups.set(l.group.id,l.group);
    for(const g of [...(state.emptyGroups||[]),...(state.groups||[])])groups.set(g.id,g);
    return groups;
  }
  function groupChain(key,catalog){
    const path=[], seen=new Set();
    for(let g=catalog.get(key);g&&!seen.has(g.id);g=catalog.get(g.parent)){
      path.push(g);seen.add(g.id);
    }
    return path.reverse();
  }
  function groupRuns(lanes,catalog){
    const tree=[], stack=[];
    lanes.forEach((lane,i)=>{
      const path=groupChain(lane.group?.id,catalog);
      while(stack.length&&stack.some((run,k)=>run.group!==path[k]))stack.pop();
      for(let depth=stack.length;depth<path.length;depth++){
        const node={group:path[depth],first:i,last:i,depth,children:[]};
        (stack.at(-1)?.children||tree).push(node);stack.push(node);
      }
      for(const run of stack)run.last=i;
      (stack.at(-1)?.children||tree).push({first:i,last:i});
    });
    return tree;
  }
  function waveJSON(state){
    const count=Math.max(1,Math.min(512,Math.ceil(num(state.cycles,12))));
    const lanes=state.lanes?.length?state.lanes:[{id:'blank',name:' ',blocks:[]}];
    const arrows=state.arrows||[];
    const needsResolution=lanes.some(l=>!justStock(l.blocks.filter(b=>!outer(b))))||
      arrows.some(a=>[a.a,a.b].some(p=>p&&!Number.isInteger(p.time)));
    const extended=needsResolution||arrows.length||state.groups?.length||lanes.some(l=>l.blocks.some(outer)||l.group||l.gapAfterPt!=null||l.blocks.some(b=>b.border));
    const scale=needsResolution?16:1;
    const signal=lanes.map(l=>needsResolution?coarseLane(l,count,scale):standardLane(l,count));
    const edge=stockArrows(signal,lanes,arrows,scale);
    const groupSignal=nodes=>nodes.map(({group,first,children})=>group?[group.name,...groupSignal(children)]:signal[first]);
    const grouped=groupSignal(groupRuns(lanes,groupCatalog(state)));
    return {...((state.display?.axis??'numeric')==='numeric'?{head:{tick:count===1?Math.ceil(state.origin||0)+' 1':Math.ceil(state.origin||0)}}:{}),...(needsResolution?{config:{hscale:scale}}:{}),signal:grouped,...(edge.length?{edge}:{}),
      ...(extended?{scratchdrom:{version:1,cycles:count,lanes,arrows,...(state.groups?.length?{groups:state.groups}:{})}}:{})};
  }
  function stockArrows(signal,lanes,arrows,scale){
    if(!arrows.length)return [];
    const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const assigned=new Set();
    const nodes=signal.map(s=>Array(s.wave?.length||0).fill('.'));
    const point=p=>{
      let row=lanes.findIndex(l=>String(l.id)===String(p?.lane));
      if(row<0&&Number.isInteger(p?.lane))row=p.lane;
      const i=Math.round(num(p?.time,-1)*scale);
      return nodes[row]&&i>=0&&i<nodes[row].length?[row,i]:null;
    };
    const edge=[];
    let used=0;
    for(const arrow of arrows){
      const a=point(arrow.a),b=point(arrow.b);
      if(!a||!b||a.join()===b.join())continue;
      const fresh=[a,b].filter(([r,i])=>nodes[r][i]==='.').length;
      if(used+fresh>chars.length)continue; // Out-of-range nodes remain in the lossless extension.
      const id=([r,i],label)=>{
        if(nodes[r][i]!=='.')return nodes[r][i];
        const name=/^[a-zA-Z]$/.test(label||'')&&!assigned.has(label)?label:[...chars].find(ch=>!assigned.has(ch));
        if(!name)return null;
        assigned.add(name);used++;nodes[r][i]=name;return name;
      };
      const reverse=arrow.heads==='start';
      const shape=({curve:'~',curveEnd:'-~',curveStart:'~-',freeCurve:'~',elbow:'-|',elbowStart:'|-',step:'-|-',measure:'+'}[arrow.style]||'-');
      const stem=(arrow.heads==='both'?'<':'')+shape+(arrow.heads==='none'?'':'>');
      const caption=arrow.label||(arrow.style==='measure'?Number(Math.abs(arrow.b.time-arrow.a.time).toFixed(6))+' T':'');
      const preferred=(title,node)=>title|| (/^[A-Z]$/.test(node||'')?node:'');
      const start=id(a,preferred(arrow.startLabel,arrow.a.waveNode)),stop=id(b,preferred(arrow.endLabel,arrow.b.waveNode));
      if(!start||!stop)continue;
      edge.push((reverse?stop:start)+(arrow.style==='measure'?'+' : stem)+(reverse?start:stop)+(caption?' '+String(caption).replace(/\s+/g,' '):''));

    }
    signal.forEach((s,i)=>{if(nodes[i].some(n=>n!=='.'))s.node=nodes[i].join('');});
    return edge;
  }
  function el(doc, tag, attrs={}, label){
    const n=doc.createElementNS(NS,tag);
    for(const [k,v] of Object.entries(attrs))if(v!=null)n.setAttribute(k,String(v));
    if(label!=null)n.textContent=label;
    return n;
  }
  function use(doc, id, attrs={}){
    const n=el(doc,'use',attrs);
    n.setAttributeNS(XLINK,'xlink:href','#'+id);
    return n;
  }
  const isBus=v=>/^[2-9]$/.test(v);
  const solid=v=>isBus(v)?'vvv-'+v:({0:'000',1:'111',x:'xxx',z:'zzz',u:'uuu',d:'ddd'}[v]||'xxx');
  const transition=(a,b)=>(isBus(a)?'v':a)+'m'+(isBus(b)?'v':b)+(isBus(a)?'-'+a:'')+(isBus(b)?'-'+b:'');
  const stepAcross=(a,b)=>a&&b&&(a.value==='z'||b.value==='z')&&(instantZ(a.b)||instantZ(b.b));
  // A gap draws a break over the held level; it is not a new waveform level.
  const holdGap=(span,prior)=>({...span,value:prior?.value||'x'});
  // WaveDrom's X runs from (3,0) to (9,20): 3 px for each 10 px half.
  const visioCap=w=>Math.min(3,Math.max(0,w)*.35);
  const eyeJoinCap=w=>Math.min(6,Math.max(0,w)*.35);
  const notes=()=>globalThis.ScratchNotes;
  const lines=value=>notes()?.lines(value)||String(value??'').split(/\r\n?|\n/);
  const multiline=(text,value,x,y,step)=>notes()?.multiline(text,value,x,y,step);
  const eyePath=(left,right,top,bottom)=> {
    const mid=(top+bottom)/2,cap=Math.min(9,(right-left)*.34);
    return `M${left} ${mid}L${left+cap} ${top}H${right-cap}L${right} ${mid}L${right-cap} ${bottom}H${left+cap}Z`;
  };
  const subEye=b=>{
    const sub=b.subEye;
    if(!sub||!Number.isFinite(sub.start)||!Number.isFinite(sub.end)||sub.start<0||sub.end>1||sub.end<=sub.start)return null;
    return sub;
  };
  function drawEye(group,span){
    const doc=group.ownerDocument,b=span.b,left=span.start*T,right=span.stop*T,w=right-left;
    const d=eyePath(left,right,0,BRICK);
    group.append(el(doc,'path',{d,class:'s'+(+span.value+5),'data-bus-eye':'',...(customBus(b)?{style:'fill:'+customBus(b)}:{})}));
    group.append(el(doc,'path',{d,class:'s1'}));
    const sub=subEye(b);
    if(!sub)return;
    const a=left+w*sub.start,z=left+w*sub.end,shoulder=Math.min(9,w*.34);
    const y=10, cap=Math.min(4,(z-a)/4), color='#b45309';
    // Keep the inner hexagon inside the outer cap, without moving the requested times.
    const top=x=>Math.max(6,10*(1-Math.min((x-left)/shoulder,(right-x)/shoulder)));
    const p=a+cap,q=z-cap,ap=top(p),aq=top(q);
    const shape=el(doc,'g',{'data-sub-eye':'',...(group.hasAttribute('data-item')?{'data-visio-group':'Sub-eye'}:{})});
    shape.append(el(doc,'path',{d:`M${a} ${y}L${p} ${ap}L${q} ${aq}L${z} ${y}L${q} ${20-aq}L${p} ${20-ap}Z`,stroke:color,fill:'#fef3c7','stroke-width':.8}));
    if(sub.label){
      const caption=String(sub.label).replace(/\s+/g,' ').trim();
      const size=Math.min(8,(z-a-cap*2)*1.45/Math.max(1,[...caption].length));
      shape.append(el(doc,'path',{d:`M${a+cap} ${y}H${z-cap}M${a+cap*2} ${y-cap/2}L${a+cap} ${y}L${a+cap*2} ${y+cap/2}M${z-cap*2} ${y-cap/2}L${z-cap} ${y}L${z-cap*2} ${y+cap/2}`,stroke:color,fill:'none','stroke-width':.8}));
      if(size>=2){
        const x=(a+z)/2;
        shape.append(el(doc,'text',{x,y,'text-anchor':'middle','dominant-baseline':'central',style:`font-family:${FONT};font-size:${size}px;fill:#000;stroke:#fef3c7;stroke-width:1.5;paint-order:stroke;text-anchor:middle;dominant-baseline:central`},caption));
      }
    }
    group.append(shape);
  }
  function drawBusLabels(drawing,spans,tag=false){
    const doc=drawing.ownerDocument;
    const fontPx=44/3,byBus=new Map();
    let held=null;
    spans.forEach((s,i)=>{
      if(s.b?.kind==='bus'){
        if(!byBus.has(s.b))byBus.set(s.b,[i,i,held]);else byBus.get(s.b)[1]=i;
      }
      held=s.blank?null:s.value==='|'?holdGap(s,held):s;
    });
    for(const [b,[i,j,prior]] of byBus){
      if(!b.value&&!tag)continue;
      const caption=b.value||'Aa';
      const first=spans[i],last=spans[j],next=spans[j+1];
      const start=first.start*T,end=last.stop*T,w=end-start;
      const eye=eyeBus(b), cap=Math.min(9,w*.34), cy=eye&&subEye(b)?3:10;
      const shoulder=eye?cap:tag?visioCap(w):prior&&!stepAcross(prior,first)?Math.min(9,w*.35):0;
      const tail=eye?-cap:tag?-visioCap(w):next&&!next.blank&&next.value!=='|'&&!stepAcross(last,next)?Math.min(3,(next.stop-next.start)*T/3):0;
      const left=start+shoulder,right=end+tail,center=(left+right)/2;
      const pad=Math.min(2,(right-left)*.15),inner=right-left-2*pad;
      if(inner<=0)continue;
      const x=left+pad,frame=el(doc,'svg',{x,y:0,width:inner,height:20,viewBox:`${x} 0 ${inner} 20`,overflow:'hidden','data-bus-label':''});
      const text=el(doc,'text',{x:center,y:cy,'text-anchor':'middle','dominant-baseline':'central',style:'font-family:'+FONT+';fill:#000;text-anchor:middle;dominant-baseline:central',...(tag&&!b.value?{'data-visio-empty':''}:{})},caption);
      if(tag)frame.setAttribute("data-item",b.id);
      frame.append(text);drawing.append(frame);
      const rows=lines(caption);
      const est=Math.max(...rows.map(row=>[...row].reduce((n,c)=>n+(/[MW@]/.test(c)?.92:/[A-Z]/.test(c)?.69:/[0-9]/.test(c)?.58:/[iIl/ .]/.test(c)?.35:c.codePointAt(0)>127?1:.56),0)));
      let size=Math.min(fontPx,(cy===3?6:19)/(1.05*rows.length));
      if(rows.length>1||cy!==10)text.style.fontSize=size+'px';
      for(let attempt=0;attempt<4;attempt++){
        if(rows.length>1)multiline(text,caption,center,cy,size*1.05);
        let box;try{box=text.getBBox?.()}catch{}
        const width=box?.width>0?box.width:text.getComputedTextLength?.()||est*size;
        if(width<=inner+.01){
          if(box?.width>0){const x=center+(center-box.x-box.width/2);if(rows.length>1)multiline(text,caption,x,cy,size*1.05);else text.setAttribute('x',x);}
          break;
        }
        size=Math.max(.1,size*inner/width*.98);text.style.fontSize=size+'px';
      }
    }
  }
  const flatY=(mode,line)=>mode==='high'?(line==='c'?3:0):(line==='c'?BRICK-3:BRICK);
  const traceY=(span,line)=>{
    const mode=diffMode(span.b);
    if(mode==='high'||mode==='low')return flatY(mode,line);
    const y=span.value==='1'?0:BRICK;
    return line==='c'?BRICK-y:y;
  };
  function drawStyledClock(svg,drawing,b,spans,prior){
    const doc=svg.ownerDocument,mode=diffMode(b);
    const first=spans[0],last=spans.at(-1);
    const priorPair=prior?.b?.differential&&prior.b!==b&&diffMode(prior.b)!=='mesh'&&Math.abs(prior.stop-first.start)<EPS;
    if(mode!=='clock'){
      const a=first.start*T,z=last.stop*T;
      if(mode==='mesh'){
        let d=`M${a} 0H${z}M${a} ${BRICK}H${z}`;
        for(let x=a;x<z-EPS;x+=8){
          const next=Math.min(z,x+8);
          d+=`M${x} 0L${next} ${BRICK}M${x} ${BRICK}L${next} 0`;
        }
        drawing.append(el(doc,'path',{d,class:'s1','data-diff-mode':mode}));
      }else for(const line of ['t','c']){
        const y=flatY(mode,line),before=priorPair||(line==='t'&&/^[01]$/.test(prior?.value))?traceY(prior,line):y;
        const run=before!==y&&b.clockShape==='slew'?Math.min((z-a)*.45,num(b.slew,DEFAULT_SLEW)*T/100):0;
        const dash=b.dash??'c';
        drawing.append(el(doc,'path',{d:`M${a} ${before}L${a+run} ${y}H${z}`,class:'s1','data-clock-line':line,'data-diff-mode':mode,
          ...(dash===line||dash==='both'?{style:'stroke-dasharray:4 3'}:{})}));
      }
      return;
    }
    // Slew uses reference T. Keep a 10% plateau if it cannot fit in a narrow pulse.
    const half=clockHalf(b);
    const y=s=>s.value==='1'?0:BRICK;
    const fromUnknown=prior?.value==='x';
    const fromLevel=/^[01]$/.test(prior?.value);
    const startsAtMid=half&&!fromUnknown&&!fromLevel&&!priorPair;
    const points=[[first.start,startsAtMid?BRICK/2:y(first)]];
    const slopes=new Map();
    if(startsAtMid){
      const next=[Math.min(first.start+half,first.stop),y(first)];points.push(next);slopes.set(first,[points[0],next]);
    }
    for(let i=1;i<spans.length;i++){
      const s=spans[i],prior=spans[i-1],lo=Math.max(prior.start,s.start-half),hi=Math.min(s.stop,s.start+half);
      const slope=[[lo,y(prior)],[hi,y(s)]];points.push(...slope);slopes.set(s,slope);
    }
    points.push([last.stop,y(last)]);
    for(const line of b.differential?['t','c']:['t']){
      const mapped=points.map(([x,v])=>[x,line==='c'?BRICK-v:v]);
      if(priorPair||(line==='t'&&fromLevel)){
        const before=traceY(prior,line), [x,y]=mapped[0];
        if(before!==y){
          const slope=[[x,before],[Math.min(x+half,first.stop),y]];
          mapped.splice(0,1,...slope);
          if(line==='t')slopes.set(first,slope);
        }
      }
      const d=mapped.map(([x,v],i)=>(i?'L':'M')+Number((x*T).toFixed(6))+' '+v).join(' ');
      const dash=b.dash??(b.differential?'c':'none'),dashed=dash===line||dash==='both';
      drawing.append(el(doc,'path',{d,class:'s1','data-clock-line':line,
        'data-clock-shape':half?'slew':'square',...(dashed?{style:'stroke-dasharray:4 3'}:{})}));
    }
    for(const s of spans)if(s.edge&&(s!==first||(!fromUnknown&&(!fromLevel||traceY(prior,'t')!==y(first))))){
      if(b.differential&&half){
        const slope=slopes.get(s);if(!slope)continue;
        const [[x0,y0],[x1,y1]]=slope,dx=(x1-x0)*T,dy=y1-y0,len=Math.hypot(dx,dy);
        if(len<EPS)continue;
        const ux=dx/len,uy=dy/len,tip=[x0*T+dx*.72,y0+dy*.72],length=Math.min(6,len*.55),cx=tip[0]-ux*length,cy=tip[1]-uy*length;
        const pt=(x,y)=>Number(x.toFixed(6))+' '+Number(y.toFixed(6));
        drawing.append(el(doc,'path',{d:'M'+pt(cx-uy*2.3,cy+ux*2.3)+'L'+pt(...tip)+'L'+pt(cx+uy*2.3,cy-ux*2.3)+'Z',class:'s6','data-diff-edge':s.value==='1'?'rise':'fall'}));
        continue;
      }
      const marker=svg.querySelector(s.value==='1'?'#Pclk path':'#Nclk path')?.cloneNode();
      if(marker){marker.setAttribute('transform','translate('+(s.start*T)+' 0)');drawing.append(marker);}
    }
  }
  function customLane(svg,drawing,lane,count,tag=false,origin=0){
    const doc=svg.ownerDocument, spans=events(lane,count);
    const refs=new Set(Array.from(svg.querySelectorAll('defs [id]'),el=>el.id));
    // Repaint just the native fill paths, never the stroke or the cap geometry.
    const glyph=(id,prior,next)=>{
      const before=customBus(prior),after=customBus(next);
      if(!before&&!after)return id;
      const key=id+'-rgb-'+(before?.slice(1)||'stock')+'-'+(after?.slice(1)||'stock');
      if(!refs.has(key)){
        const clone=svg.querySelector('[id="'+id+'"]')?.cloneNode(true);
        if(!clone)return id;
        const fills=[...clone.children].filter(e=>/^s(?:[7-9]|1[0-4])$/.test(e.getAttribute('class')||''));
        const paints=id.startsWith('vmv-')?[after,before]:[after||before];
        fills.forEach((p,i)=>{if(paints[i])p.style.fill=paints[i]});
        clone.id=key;svg.querySelector('defs').append(clone);refs.add(key);
      }
      return key;
    };
    const clip=(p,id,x,w,y=-2,h=24)=>{
      if(w<EPS||!refs.has(id))return;
      const n=el(doc,'svg',{x,y,width:w,height:h,viewBox:`0 ${y} ${w} ${h}`,overflow:'hidden'});
      n.append(use(doc,id));
      p.append(n);
    };
    function level(p,value,x,w,block){
      if(w<EPS)return;
      if(value==='0'||value==='1'){
        const y=value==='1'?0:BRICK;
        p.append(el(doc,'path',{d:`M${x} ${y}h${w}`,class:'s1'}));return;
      }
      const id=glyph(solid(value),null,block);
      // Keep the original fill and hatch geometry at 20px, clipping only the last tile.
      for(let offset=0;offset<w-EPS;offset+=BRICK)clip(p,id,x+offset,Math.min(BRICK,w-offset));
    }
    // Unplaced intervals are distinct shapes, even on the same signal row.
    const paint=(b,start)=>tag||borderPaint(b)?drawing.appendChild(el(doc,'g',b?
      {'data-item':tag?b.id:null,'data-wave-border':borderPaint(b)}:
      {'data-visio-unknown':lane.id+' at '+Number(((origin||0)+start).toFixed(6))+'T'})):drawing;
    let previous=null;
    const styled=new Map();
    for(const [i,s] of spans.entries()){
      if(s.blank){previous=null;continue;}
      if(styledClock(s.b)){
        if(!styled.has(s.b))styled.set(s.b,{pieces:[],prior:previous});
        styled.get(s.b).pieces.push(s);previous=s;continue;
      }
      const x=s.start*T,w=(s.stop-s.start)*T, prior=previous?.value;
      const group=paint(s.b,s.start);
      // The preview SVG skin draws a complete X at the next tile. Visio instead
      // gives each placed bus its own closed silhouette on its own timestamps.
      if(eyeBus(s.b)){drawEye(group,s);previous=s;continue;}
      if(tag&&s.b?.kind==='bus'){
        const end=x+w,a=visioCap(w);
        const d=`M${x} 10L${x+a} 0H${end-a}L${end} 10L${end-a} 20H${x+a}Z`;
        group.append(el(doc,'path',{d,class:'s'+(+s.value+5),...(customBus(s.b)?{style:'fill:'+customBus(s.b)}:{})}));
        group.append(el(doc,'path',{d,class:'s1'}));
        previous=s;continue;
      }
      let offset=0;
      let tail=0;
      const xAfter=s.value==='x'&&previous?.clock;
      const next=spans[i+1];
      const xBefore=s.value==='x'&&next?.clock;
      // Put the 6px X caps inside the unknown interval so CK_t/CK_c retain
      // their original edge times. Share the width if X is between two pairs.
      const xCap=Math.min(6,w/(xAfter&&xBefore?2:1));
      const cross=(left,after)=>{
        const clock=after?previous:next;
        const mode=diffMode(clock.b),pair=clock.b.differential;
        const y=mode==='mesh'?[BRICK,0]:pair?
          [traceY(clock,'t'),traceY(clock,'c')].sort((a,b)=>b-a):[traceY(clock,'t'),traceY(clock,'t')];
        const a=after?[y[1],y[0]]:[0,BRICK],z=after?[BRICK,0]:y;
        group.append(el(doc,'path',{
          d:`M${left} ${a[0]}L${left+xCap} ${z[0]}M${left} ${a[1]}L${left+xCap} ${z[1]}`,
          class:'s1',[pair?'data-diff-x-boundary':'data-clock-x-boundary']:after?'after':'before'
        }));
      };
      const busJoin=(mid,rail,value=s.value)=>group.append(el(doc,'path',{
        d:(value==='z'?[10]:value==='1'?[0]:value==='0'?[20]:[0,20]).map(y=>`M${mid} 10L${rail} ${y}`).join(''),
        class:'s1'
      }));
      if(s.value==='|'){
        const held=prior||'x';
        if(tag){
          const left=previous?.b?.kind==='bus'?visioCap(w):0,right=next?.b?.kind==='bus'?visioCap(w):0;
          for(const [mid,rail] of [[x,x+left],[x+w,x+w-right]]){
            if(mid===rail)continue;
            if(isBus(held))group.append(el(doc,'path',{d:`M${mid} 10L${rail} 0V20Z`,class:'s'+(+held+5),
              ...(customBus(previous?.b)?{style:'fill:'+customBus(previous.b)}:{})}));
            busJoin(mid,rail,held);
          }
          level(group,held,x+left,w-left-right,previous?.b);
          // The gap glyph masks the held stroke. Keep it above the base geometry in Visio.
          group.appendChild(el(doc,'g',{'data-visio-cut':''})).append(use(doc,'gap',{x:x+w/2}));
        }else{
          level(group,held,x,w,previous?.b);group.append(use(doc,'gap',{x:x+w/2}));
        }
        previous=holdGap(s,previous);continue;
      }
      const entering=tag&&!s.clock&&previous?.b?.kind==='bus';
      if((tag||eyeBus(next?.b))&&!s.clock&&next?.b?.kind==='bus'&&!instantZ(s.b)){
        tail=(tag?visioCap:eyeJoinCap)(w);
        busJoin(x+w,x+w-tail);
      }
      if(entering||(!s.clock&&eyeBus(previous?.b))){
        if(!instantZ(s.b)){offset=(tag?visioCap:eyeJoinCap)(w);busJoin(x,x+offset);}
      }else if(s.clock){
        const yy=traceY(s,'t'),before=/^[01]$/.test(prior)?traceY(previous,'t'):BRICK-yy;
        if(prior!=='x'&&before!==yy)group.append(el(doc,'path',{d:`M${x} ${before}V${yy}`,class:'s1',
          'data-clock-edge':s.start,'data-polarity':s.value==='1'?'rise':'fall'}));
        if(s.edge&&prior!=='x'&&before!==yy){
          const marker=svg.querySelector(s.value==='1'?'#Pclk path':'#Nclk path')?.cloneNode();
          if(marker){marker.setAttribute('transform',`translate(${x} 0)`);group.append(marker);}
        }
      }else if(xAfter){
        cross(x,true);
        offset=xCap;
      }else if(s.b?.kind==='signal'&&previous?.clock&&/^[01]$/.test(prior)){
        const before=traceY(previous,'t'),y=traceY(s,'t');
        if(before!==y){
          offset=Math.min((signalSlew(s.b)/100||clockHalf(previous.b))*T,w-tail);
          group.append(el(doc,'path',{d:`M${x} ${before}L${x+offset} ${y}`,class:'s1','data-clock-level-join':''}));
        }
      }else if(prior&&prior!=='|'&&(prior!==s.value||(isBus(s.value)&&s.b!==previous?.b))){
        const slew=/^[01]$/.test(prior)&&/^[01]$/.test(s.value)?signalSlew(s.b):0;
        if(slew){
          offset=Math.min(slew*T/100,Math.max(0,w-tail));
          group.append(el(doc,'path',{d:`M${x} ${prior==='1'?0:BRICK}L${x+offset} ${s.value==='1'?0:BRICK}`,class:'s1','data-signal-slew':slew}));
        }else if(stepAcross(previous,s)){
          const other=s.value==='z'?prior:s.value;
          const lo=other==='0'?10:0,hi=other==='1'?10:20;
          group.append(el(doc,'path',{d:`M${x} ${lo}V${hi}`,class:'s1','data-z-step':''}));
        }else{
        const cap=glyph(transition(prior,s.value),previous?.b,s.b);
        if(refs.has(cap)) {
          offset=Math.min(9,w-(xBefore?xCap:0));
          if(offset>=9||prior==='z'||s.value==='z')clip(group,cap,x,offset);
          else if(offset>EPS){
            // ponytail: dense neighboring events cannot both retain a 9px cap; compress only this transition.
            const n=el(doc,'svg',{x,y:-2,width:offset,height:24,viewBox:'0 -2 9 24',preserveAspectRatio:'none',overflow:'hidden'});
            n.append(use(doc,cap));group.append(n);
          }
        }
        }
      }
      level(group,s.value,x+offset,w-offset-tail-(xBefore?xCap:0),s.b);
      if(xBefore)cross(x+w-xCap,false);
      previous=s;
    }
    for(const [b,{pieces,prior}] of styled)drawStyledClock(svg,paint(b),b,pieces,prior);
    const tint=(n,ink)=>{
      if(['s1','s2','s3','s4'].some(c=>n.classList.contains(c)))n.style.stroke=ink;
      else if(n.classList.contains('s6'))n.style.fill=ink;
    };
    for(const group of drawing.querySelectorAll('[data-wave-border]')){
      const ink=group.getAttribute('data-wave-border');
      for(const path of group.querySelectorAll('path'))tint(path,ink);
      for(const ref of group.querySelectorAll('use')){
        const id=(ref.getAttribute('href')||ref.getAttribute('xlink:href')||'').slice(1);
        const key=id+'-border-'+ink.slice(1);
        if(!refs.has(key)){
          const clone=svg.querySelector('[id="'+id+'"]')?.cloneNode(true);
          if(!clone)continue;
          for(const path of clone.querySelectorAll('path'))tint(path,ink);
          clone.id=key;svg.querySelector('defs').append(clone);refs.add(key);
        }
        ref.setAttribute('href','#'+key);ref.setAttributeNS(XLINK,'xlink:href','#'+key);
      }
    }
    drawBusLabels(drawing,spans,tag);
  }
  function straightenHighZ(svg){
    // Match the existing transition width; custom lanes clip these glyphs after 9 px.
    const variants={
      vmz:['M0 0H3L6 10L3 20H0Z','M0 0H3L6 10H20','M0 20H3L6 10'],
      '0mz':['M0 20H3L6 10H20'],
      '1mz':['M0 0H3L6 10H20'],
      dmz:['M0 20H3L6 10H20'],
      umz:['M0 0H3L6 10H20'],
      zmd:['M0 10H6L9 20H20'],
      zmu:['M0 10H6L9 0H20']
    };
    const set=(id,paths)=>svg.querySelectorAll('[id="'+id+'"] > path').forEach((p,i)=>{if(paths[i])p.setAttribute('d',paths[i])});
    // Bus X corners are (3,0), (6,10), (9,20). Keep the native Z-to-bus half.
    for(let c=2;c<=9;c++)set('vmz-'+c,variants.vmz);
    for(const id of ['0mz','1mz','dmz','umz','zmd','zmu'])set(id,variants[id]);
    // Shorten the unknown hatches to stay inside the new taper.
    set('xmz',['M0 0H3L6 10H20','M0 20H3L6 10','M0 5L3.46 1.54','M0 10L4.61 5.39','M0 15L5.76 9.24','M0 20L4.28 15.72']);
  }
  const estimateName=(row,px)=>[...row].reduce((w,c)=>w+(c.codePointAt(0)>127||/[MW]/.test(c)?1:/[il .]/.test(c)?.32:.66)*px,0);
  function resize(svg,g,dx,dy,left=dx,top=0){
    const width=+svg.getAttribute('width')+dx,height=+svg.getAttribute('height')+dy;
    if(left||top){
      const [x,y]=g.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
      g.setAttribute('transform',`translate(${x+left},${y+top})`);
    }
    svg.setAttribute('width',width);svg.setAttribute('height',height);
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    const bg=svg.querySelector('#waves_0 > rect');
    if(bg){bg.setAttribute('width',width);bg.setAttribute('height',height);}
  }
  function signalLayout(svg,g,lanes,pairs,display={},catalog){
    const fontPt=Number.isFinite(display.fontPt)?Math.max(6,Math.min(24,display.fontPt)):11, fontPx=fontPt*4/3;
    const font=s=>lines(s).length;
    const step=fontPx+1;
    const gap=(Number.isFinite(display.gapPt)?Math.max(0,Math.min(36,display.gapPt)):7.5)*4/3;
    const collect=nodes=>nodes.flatMap(node=>node.group?[node,...collect(node.children)]:[]);
    const groups=collect(groupRuns(lanes,catalog)), names=lanes.map((lane,i)=>pairs[i]||[lane.name||' ']);
    const heights=names.map(parts=>Math.max(BRICK,parts.reduce((h,s)=>h+font(s)*step,0)-1+(parts.length>1?2:0)));
    const gapAfter=(lane,i)=>i<lanes.length-1&&lane.gapAfterPt!=null?Math.max(0,Math.min(72,num(lane.gapAfterPt)))*4/3:gap;
    const yByIndex=[];let y=gap/2,nameWidth=0;
    lanes.forEach((lane,i)=>{
      const h=heights[i],drawY=y+(h-BRICK)/2,group=g.querySelector('#wavelane_'+i+'_0');
      yByIndex.push(drawY+BRICK/2);
      group.setAttribute('transform',`translate(0,${drawY})`);
      g.querySelector('#wavegap_'+i+'_0')?.setAttribute('transform',`translate(0,${drawY})`);
      let labelY=(BRICK-names[i].reduce((a,n)=>a+font(n)*step,0)-(pairs[i]?2:0))/2;
      for(const [index,label] of [...group.querySelectorAll(':scope > text')].entries()){
        const value=names[i][index],n=font(value);
        label.style.fontFamily=FONT;label.style.fill='#000';label.style.fontSize=fontPt+'pt';label.style.dominantBaseline='central';
        const center=labelY+n*step/2,x=+label.getAttribute('x');
        if(!multiline(label,value,x,center,step)){label.textContent=value;label.setAttribute('y',center);}
        labelY+=n*step+(pairs[i]?2:0);
        let measured;try{measured=label.getBBox?.().width}catch{}
        nameWidth=Math.max(nameWidth,measured||Math.max(...lines(value).map(r=>estimateName(r,fontPx))));
      }
      y+=h+gapAfter(lane,i);
    });
    const total=y-gap/2;
    for(const line of g.querySelectorAll('#gmarks_0 line'))line.setAttribute('y2',total);
    const x=+g.getAttribute('transform').match(/-?[\d.]+/g)[0];
    const closestBrace=-Math.ceil(nameWidth)-19;
    const widths=[], offsets=[];
    for(const {group,depth} of groups)widths[depth]=Math.max(widths[depth]||0,...lines(group.name).map(r=>estimateName(r,fontPx)));
    for(let i=widths.length-1;i>=0;i--)offsets[i]=(offsets[i+1]||0)+(widths[i+1]!=null?Math.ceil(widths[i+1])+24:0);
    let groupWidth=0;
    for(const {group,first,last,depth} of groups){
      const braceX=closestBrace-offsets[depth];
      const item=el(svg.ownerDocument,'g',{'data-visio-group':group.name});
      const hi=yByIndex[first]-heights[first]/2,lo=yByIndex[last]+heights[last]/2,mid=(hi+lo)/2,m=4;
      const d=`M${braceX+6} ${hi}Q${braceX} ${hi} ${braceX} ${hi+m}V${mid-m}Q${braceX} ${mid} ${braceX-6} ${mid}Q${braceX} ${mid} ${braceX} ${mid+m}V${lo-m}Q${braceX} ${lo} ${braceX+6} ${lo}`;
      item.append(el(svg.ownerDocument,'path',{d,fill:'none',stroke:'#334155','stroke-width':1.15}));
      const label=el(svg.ownerDocument,'text',{'text-anchor':'end',fill:'#000',style:'font-family:'+FONT+';font-size:'+fontPt+'pt;dominant-baseline:central'});
      item.append(label);g.append(item);
      const lx=braceX-11;
      if(!multiline(label,group.name,lx,mid,step)){label.textContent=group.name;label.setAttribute('x',lx);label.setAttribute('y',mid);}
      let w;try{w=label.getBBox?.().width}catch{}
      groupWidth=Math.max(groupWidth,offsets[depth]+(w||Math.max(...lines(group.name).map(r=>estimateName(r,fontPx)))));
    }
    const extraLeft=Math.max(0,Math.ceil((groups.length?groupWidth-closestBrace+23:nameWidth+16)-x));
    resize(svg,g,extraLeft,total-30*lanes.length);
    return {pitch:BRICK+gap,yByIndex,heights};
  }
  function padAnnotations(svg,g){
    const [x,y]=g.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
    const width=+svg.getAttribute('width'),height=+svg.getAttribute('height'),pad=5;
    let left=0,right=0,top=0,bottom=0;
    for(const item of g.querySelectorAll('[data-annotations] > g,[data-visio-group]')){
      let box;try{box=item.getBBox?.()}catch{}
      if(!box||!(box.width||box.height))continue;
      left=Math.max(left,pad-x-box.x);right=Math.max(right,x+box.x+box.width+pad-width);
      top=Math.max(top,pad-y-box.y);bottom=Math.max(bottom,y+box.y+box.height+pad-height);
    }
    if(left||right||top||bottom)resize(svg,g,Math.ceil(left)+Math.ceil(right),Math.ceil(top)+Math.ceil(bottom),Math.ceil(left),Math.ceil(top));
  }
  function render(mount,state,visio=false){
    const doc=mount.ownerDocument;
    const count=Math.max(1,Math.min(512,Math.ceil(num(state.cycles,12))));
    const lanes=state.lanes?.length?state.lanes:[{id:'blank',name:' ',blocks:[]}];
    const flags=lanes.map(l=>{
      const blocks=l.blocks.filter(b=>!outer(b));
      // Keep stock WaveJSON glyphs for unedited imports; use shared boundary geometry for native mixed clocks.
      const nativeClock=blocks.some(b=>b.kind==='clock'&&b.waveContinue===undefined);
      return !visio&&justStock(blocks)&&!blocks.some(b=>customBus(b)||borderPaint(b))&&
        !(nativeClock&&blocks.some(b=>b.kind==='signal'||b.kind==='special'&&blockValue(b)==='x'));
    });
    const target=doc.createElement('div');
    const prefix=visio?'ScratchDrom_Visio_':'ScratchDrom_WaveDrom_';
    target.id=prefix+'0';
    mount.replaceChildren(target);
    const pairs=lanes.map(differentialNames);
    const widest=values=>values.flatMap(lines).reduce((a,b)=>estimateName(a,1)>estimateName(b,1)?a:b,' ');
    const data=lanes.map((l,i)=>{
      const signal=flags[i]&&!(l.waveSpacer&&!l.blocks.length)?standardLane(l,count,true):{name:String(l.name||' '),wave:'x'+'.'.repeat(count-1)};
      signal.name=widest(pairs[i]||[signal.name]);
      return signal;
    });
    window.WaveDrom.RenderWaveForm(0,{signal:data,head:{tick:count===1?'0 1':0}},prefix);
    const svg=target.querySelector('svg');
    if(!svg)throw Error('WaveDrom did not produce SVG');
    straightenHighZ(svg);
    const g=svg.querySelector('#lanes_0');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','ScratchDrom timing diagram');
    svg.setAttribute('data-reference-step',T);
    lanes.forEach((lane,i)=>{
      const drawing=g.querySelector('#wavelane_draw_'+i+'_0');
      if(pairs[i]){
        const original=drawing.parentElement.querySelector(':scope > text');
        if(original){
          const labels=pairs[i].map((name,k)=>{
            const label=original.cloneNode(false);label.setAttribute('data-diff-label',lane.diffOrder==='ct'?(k?'t':'c'):(k?'c':'t'));
            label.setAttribute('y',k?18:2);
            label.textContent=name;return label;
          });
          original.replaceWith(...labels);
        }
      }
      const annotationOnly=lane.waveSpacer&&!lane.blocks.length||lane.blocks.length&&lane.blocks.every(outer);
      if(annotationOnly||!flags[i])drawing.replaceChildren();
      if(!flags[i]&&!annotationOnly)customLane(svg,drawing,lane,count,visio,state.origin);
      else if(!annotationOnly&&lane.blocks.some(b=>b.kind==='bus')){
        drawing.querySelectorAll('text').forEach(t=>t.remove());
        drawBusLabels(drawing,events(lane,count));
      }
    });
    const layout=signalLayout(svg,g,lanes,pairs,state.display,groupCatalog(state));
    if(globalThis.ScratchNotes){
      const rowY=i=>layout.yByIndex[i];
      const laneIndex=new Map(lanes.map((l,i)=>[String(l.id),i]));
      const indexOf=id=>laneIndex.get(String(id))??(Number.isInteger(id)?id:-1);
      const geo={x:t=>num(t,NaN)*T,y:id=>rowY(indexOf(id)),rowHeight:layout.pitch,labelHeight:BRICK,
        rowEdges:id=>{
          const i=indexOf(id),y=rowY(i),half=Math.max(BRICK,layout.heights[i]||0)/2;
          return Number.isFinite(y)?[y-half,y+half]:null;
        },
        offsetY:(offset,id)=>{
          const i=indexOf(id),m=Math.abs(offset),side=Math.sign(offset);
          if(m<=.5){
            // Half a row ends at the rendered row edge. Beyond that point,
            // editor and preview use the same physical distance in the pt gap.
            return offset*(layout.heights[i]??20);
          }
          return side*((layout.heights[i]??20)/2+(m-.5)*54);
        }};

      const back=globalThis.ScratchNotes.draw(g,state,geo,{preview:true,visio,layer:'back'});
      g.insertBefore(back,g.querySelector('[id^="wavelane_"]')||null);
      globalThis.ScratchNotes.draw(g,state,geo,{preview:true,visio,layer:'front'});
    }
    if(state.span!=null){
      const span=state.span, origin=state.origin||0, shift=(Math.ceil(origin)-origin)*T;
      const marks=g.querySelector('#gmarks_0');
      if(shift)marks.setAttribute('transform','translate('+shift+',0)');
      marks.querySelectorAll('text').forEach((t,i)=>{
        if(i*T+shift>span*T+EPS)t.remove();else t.textContent=Math.ceil(origin)+i;
      });
      if(shift||span<count){
        const clip=el(doc,'clipPath',{id:'scratchdrom-time-frame'});
        clip.append(el(doc,'rect',{x:0,y:-100,width:span*T,height:100+Number(svg.getAttribute('height'))}));
        svg.append(clip);
        for(const group of [marks,...g.querySelectorAll('[id^="wavelane_draw_"]'),g.querySelector('#wavegaps_0')]){
          if(group===marks){
            const lines=marks.querySelector('g');
            if(lines)for(const line of [...lines.children]){
              if(Number(line.getAttribute('x1'))+shift>span*T+EPS)line.remove();
            }
          }else group?.setAttribute('clip-path','url(#scratchdrom-time-frame)');
        }
      }
      const width=Number(svg.getAttribute('width'))-(count-span)*T;
      resize(svg,g,width-+svg.getAttribute('width'),0,0);
      svg.setAttribute('data-time-origin',origin);svg.setAttribute('data-time-span',span);
    }
    globalThis.ScratchNotes?.drawAxis?.(g,state,{step:T,count,bottom:layout.yByIndex.at(-1)+layout.heights.at(-1)/2});
    for(const text of g.querySelectorAll('#gmarks_0 text')){text.style.fontFamily=FONT;text.style.fill='#000';}
    padAnnotations(svg,g);
    return svg;
  }
  globalThis.ScratchTiming={FONT,render,waveJSON,events,isGapOverlay:gapBlock,differentialNames,groupCatalog,groupChain,DEFAULT_SLEW};
})();
