(() => {
  'use strict';
  const NS='http://www.w3.org/2000/svg', XLINK='http://www.w3.org/1999/xlink';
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
  const clocksym=b=>b.negative?(b.edge?'N':'n'):(b.edge?'P':'p');
  const dial=b=>Math.min(32,Math.max(1/32,num(b.freq,1)));
  const ratio=b=>Math.min(99,Math.max(1,num(b.duty,50)))/100;
  const firstRatio=b=>b.negative?1-ratio(b):ratio(b);
  const styledClock=b=>b?.kind==='clock'&&(b.clockShape==='slew'||b.differential||b.dash==='t'||b.dash==='both');
  const instantZ=b=>b?.kind==='special'&&b.value==='z'&&b.zStyle==='step';
  const customBus=b=>b?.kind==='bus'&&typeof b.fill==='string'&&/^#[a-f0-9]{6}$/i.test(b.fill)?b.fill:null;
  const outer=b=>b.kind==='pwl'||b.kind==='text';
  function differentialNames(lane){
    if(!lane?.blocks.some(b=>b.kind==='clock'&&b.differential))return null;
    const parts=String(lane.name||'').split('/').map(s=>s.trim());
    const legacy=parts.length===2&&parts.every(Boolean)?parts:null;
    return lane.differentialNames||legacy||['CK_t','CK_c'];
  }
  const waveName=lane=>differentialNames(lane)?.join(' / ')||String(lane.name||' ');
  const blocksOf=l=>[...l.blocks].filter(b=>end(b)>begin(b)).sort((a,b)=>begin(a)-begin(b));
  const justStock=blocks=>blocks.every(b=>!outer(b)&&!instantZ(b)&&Number.isInteger(begin(b))&&Number.isInteger(end(b))&&
      (b.kind!=='clock'||(dial(b)===1&&ratio(b)===.5&&!styledClock(b)))&&!(blockValue(b)==='|'&&begin(b)===0));
  const at=(blocks,t)=>blocks.findLast(b=>begin(b)<=t+EPS&&t<end(b)-EPS);
  function standardLane(lane, count) {
    const blocks=blocksOf(lane).filter(b=>!outer(b));
    let wave='',data=[],prev=null;
    for(let i=0;i<count;i++){
      const b=at(blocks,i);
      if(i&&b===prev)wave+='.';
      else if(b?.kind==='clock')wave+=clocksym(b);
      else {
        const v=blockValue(b);
        wave+=v==='|'?(i?'|':'x'):v;
        if(b?.kind==='bus')data.push(String(b.value??''));
      }
      prev=b;
    }
    return {name:waveName(lane),wave,...(data.length?{data}:{})};
  }
  function events(lane, count) {
    const blocks=blocksOf(lane).filter(b=>!outer(b));
    const points=[0,count];
    for(const b of blocks){
      const start=begin(b),stop=end(b);
      if(start>0&&start<count)points.push(start);
      if(stop>0&&stop<count)points.push(stop);
      if(b.kind==='clock'){
        const period=1/dial(b);
        for(let i=0;start+i*period<Math.min(stop,count)-EPS;i++){
          const up=start+i*period, down=up+period*firstRatio(b);
          if(up>0&&up<count) points.push(up);
          if(down>0&&down<Math.min(stop,count)-EPS) points.push(down);
        }
      }
    }
    const ordered=[...new Set(points.map(p=>Math.round(p*1e8)/1e8))].sort((a,b)=>a-b);
    return ordered.slice(0,-1).map((start,i)=>{
      const stop=ordered[i+1],b=at(blocks,(start+stop)/2);
      if(b?.kind!=='clock') return {start,stop,b,value:blockValue(b)};
      const n=(start-begin(b))*dial(b);
      const active=(n-Math.floor(n+EPS))<firstRatio(b)-EPS;
      const value=(active!==!!b.negative)?'1':'0';
      const edge=active&&b.edge&&Math.abs(n-Math.round(n))<EPS;
      return {start,stop,b,value,clock:true,edge};
    });
  }
  function coarseLane(lane,count,scale){
    const spans=events(lane,count);
    const data=[], wave=[];
    let j=0,prev=-1;
    for(let i=0;i<count*scale;i++){
      const t=i/scale+EPS;
      while(j+1<spans.length&&spans[j].stop<=t)j++;
      const s=spans[j];
      if(j===prev)wave.push('.');
      else {
        wave.push(s.value==='|'?(i?'|':'x'):s.clock?(s.edge?(s.value==='1'?'H':'L'):s.value==='1'?'h':'l'):s.value);
        if(s.b?.kind==='bus')data.push(String(s.b.value??''));
      }
      prev=j;
    }
    return {name:waveName(lane),wave:wave.join(''),period:1/scale,...(data.length?{data}:{})};
  }
  function waveJSON(state){
    const count=Math.max(1,Math.min(512,Math.ceil(num(state.cycles,12))));
    const lanes=state.lanes?.length?state.lanes:[{id:'blank',name:' ',blocks:[]}];
    const arrows=state.arrows||[];
    const needsResolution=lanes.some(l=>!justStock(l.blocks.filter(b=>!outer(b))))||
      arrows.some(a=>[a.a,a.b].some(p=>p&&!Number.isInteger(p.time)));
    const extended=needsResolution||arrows.length||lanes.some(l=>l.blocks.some(outer));
    const scale=needsResolution?16:1;
    const signal=lanes.map(l=>needsResolution?coarseLane(l,count,scale):standardLane(l,count));
    const edge=stockArrows(signal,lanes,arrows,scale);
    return {head:{tick:count===1?Math.ceil(state.origin||0)+' 1':Math.ceil(state.origin||0)},...(needsResolution?{config:{hscale:scale}}:{}),signal,...(edge.length?{edge}:{}),
      ...(extended?{scratchdrom:{version:1,cycles:count,lanes,arrows}}:{})};
  }
  function stockArrows(signal,lanes,arrows,scale){
    if(!arrows.length)return [];
    const chars='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const nodes=signal.map(s=>Array(s.wave.length).fill('.'));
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
      const id=([r,i])=>nodes[r][i]==='.'?(nodes[r][i]=chars[used++]):nodes[r][i];
      const reverse=arrow.heads==='start';
      const shape=({curve:'~',elbow:'-|',step:'-|-'}[arrow.style]||'-');
      const stem=(arrow.heads==='both'?'<':'')+shape+(arrow.heads==='none'?'':'>');
      const caption=arrow.label||(arrow.style==='measure'?Number(Math.abs(arrow.b.time-arrow.a.time).toFixed(6))+' T':'');
      edge.push(id(reverse?b:a)+stem+id(reverse?a:b)+(caption?' '+String(caption).replace(/\s+/g,' '):''));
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
  const visioCap=w=>Math.min(6,Math.max(0,w)*.35);
  function drawBusLabels(drawing,spans,tag=false){
    const doc=drawing.ownerDocument;
    const fontPx=44/3,byBus=new Map();
    let held=null;
    spans.forEach((s,i)=>{
      if(s.b?.kind==='bus'){
        if(!byBus.has(s.b))byBus.set(s.b,[i,i,held]);else byBus.get(s.b)[1]=i;
      }
      held=s.value==='|'?holdGap(s,held):s;
    });
    for(const [b,[i,j,prior]] of byBus){
      if(!b.value&&!tag)continue;
      const caption=b.value||'Aa';
      const first=spans[i],last=spans[j],next=spans[j+1];
      const start=first.start*T,end=last.stop*T,w=end-start;
      const shoulder=tag?visioCap(w):prior&&!stepAcross(prior,first)?Math.min(9,w*.35):0;
      const tail=tag?-visioCap(w):next&&next.value!=='|'&&!stepAcross(last,next)?Math.min(3,(next.stop-next.start)*T/3):0;
      const left=start+shoulder,right=end+tail,center=(left+right)/2;
      const pad=Math.min(2,(right-left)*.15),inner=right-left-2*pad;
      if(inner<=0)continue;
      const x=left+pad,frame=el(doc,'svg',{x,y:0,width:inner,height:20,viewBox:`${x} 0 ${inner} 20`,overflow:'hidden','data-bus-label':''});
      const text=el(doc,'text',{x:center,y:10,'text-anchor':'middle','dominant-baseline':'central',style:'text-anchor:middle;dominant-baseline:central',...(tag&&!b.value?{'data-visio-empty':''}:{})},caption);
      if(tag)frame.setAttribute("data-item",b.id);
      frame.append(text);drawing.append(frame);
      const est=[...caption].reduce((n,c)=>n+(/[MW@]/.test(c)?.92:/[A-Z]/.test(c)?.69:/[0-9]/.test(c)?.58:/[iIl/ .]/.test(c)?.35:c.codePointAt(0)>127?1:.56),0);
      let size=fontPx;
      for(let attempt=0;attempt<4;attempt++){
        let box;try{box=text.getBBox?.()}catch{}
        const width=box?.width>0?box.width:text.getComputedTextLength?.()||est*size;
        if(width<=inner+.01){
          if(box?.width>0)text.setAttribute('x',center+(center-box.x-box.width/2));
          break;
        }
        size=Math.max(.1,size*inner/width*.98);text.style.fontSize=size+'px';
      }
    }
  }
  function drawStyledClock(svg,drawing,b,spans,fromUnknown){
    const doc=svg.ownerDocument,p=1/dial(b);
    // Slew uses reference T. Keep a 10% plateau if it cannot fit in a narrow pulse.
    const half=b.clockShape==='slew'?Math.min(num(b.slew,DEFAULT_SLEW)/100,p*Math.min(ratio(b),1-ratio(b))*.9)/2:0;
    const first=spans[0],last=spans.at(-1),y=s=>s.value==='1'?0:BRICK;
    const points=[[first.start,half&&!fromUnknown?BRICK/2:y(first)]];
    if(half&&!fromUnknown)points.push([Math.min(first.start+half,first.stop),y(first)]);
    for(let i=1;i<spans.length;i++){
      const s=spans[i],prior=spans[i-1],lo=Math.max(prior.start,s.start-half),hi=Math.min(s.stop,s.start+half);
      points.push([lo,y(prior)],[hi,y(s)]);
    }
    points.push([last.stop,y(last)]);
    for(const line of b.differential?['t','c']:['t']){
      const d=points.map(([x,v],i)=>(i?'L':'M')+Number((x*T).toFixed(6))+' '+(line==='c'?BRICK-v:v)).join(' ');
      const dashed=b.dash===line||b.dash==='both';
      drawing.append(el(doc,'path',{d,class:'s1','data-clock-line':line,
        'data-clock-shape':half?'slew':'square',...(dashed?{style:'stroke-dasharray:4 3'}:{})}));
    }
    for(const s of spans)if(s.edge){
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
    const paint=(b,start)=>tag?drawing.appendChild(el(doc,'g',b?{'data-item':b.id}:
      {'data-visio-unknown':lane.id+' at '+Number(((origin||0)+start).toFixed(6))+'T'})):drawing;
    let previous=null;
    const styled=new Map();
    for(const [i,s] of spans.entries()){
      if(styledClock(s.b)){
        if(!styled.has(s.b))styled.set(s.b,{pieces:[],fromUnknown:s.b.differential&&previous?.value==='x'});
        styled.get(s.b).pieces.push(s);previous=s;continue;
      }
      const x=s.start*T,w=(s.stop-s.start)*T, prior=previous?.value;
      const group=paint(s.b,s.start);
      // The preview SVG skin draws a complete X at the next tile. Visio instead
      // gives each placed bus its own closed silhouette on its own timestamps.
      if(tag&&s.b?.kind==='bus'){
        const end=x+w,a=visioCap(w);
        const d=`M${x} 10L${x+a} 0H${end-a}L${end} 10L${end-a} 20H${x+a}Z`;
        group.append(el(doc,'path',{d,class:'s'+(+s.value+5),...(customBus(s.b)?{style:'fill:'+customBus(s.b)}:{})}));
        group.append(el(doc,'path',{d,class:'s1'}));
        previous=s;continue;
      }
      let offset=0;
      let tail=0;
      const xAfter=s.value==='x'&&previous?.clock&&previous.b.differential;
      const next=spans[i+1];
      const xBefore=s.value==='x'&&next?.clock&&next.b.differential;
      // Put the 6px X caps inside the unknown interval so CK_t/CK_c retain
      // their original edge times. Share the width if X is between two pairs.
      const xCap=Math.min(6,w/(xAfter&&xBefore?2:1));
      const cross=(left,side)=>group.append(el(doc,'path',{
        d:`M${left} 0L${left+xCap} ${BRICK}M${left} ${BRICK}L${left+xCap} 0`,
        class:'s1','data-diff-x-boundary':side
      }));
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
      if(tag&&!s.clock&&next?.b?.kind==='bus'&&!instantZ(s.b)){
        tail=visioCap(w);
        busJoin(x+w,x+w-tail);
      }
      if(entering){
        if(!instantZ(s.b)){offset=visioCap(w);busJoin(x,x+offset);}
      }else if(s.clock&&(prior!==s.value||s.edge)){
        const yy=s.value==='1'?0:BRICK;
        group.append(el(doc,'path',{d:`M${x} ${BRICK-yy}V${yy}`,class:'s1',
          'data-clock-edge':s.start,'data-polarity':s.value==='1'?'rise':'fall'}));
        if(s.edge){
          const marker=svg.querySelector(s.value==='1'?'#Pclk path':'#Nclk path')?.cloneNode();
          if(marker){marker.setAttribute('transform',`translate(${x} 0)`);group.append(marker);}
        }
      }else if(xAfter){
        cross(x,'after');
        offset=xCap;
      }else if(prior&&prior!=='|'&&(prior!==s.value||(isBus(s.value)&&s.b!==previous?.b))){
        if(stepAcross(previous,s)){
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
      if(xBefore)cross(x+w-xCap,'before');
      previous=s;
    }
    for(const [b,{pieces,fromUnknown}] of styled)drawStyledClock(svg,paint(b),b,pieces,fromUnknown);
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
  function signalLayout(svg,g,lanes,pairs,display){
    if(!display)return {pitch:30,top:5};
    const fontPt=Number.isFinite(display.fontPt)?Math.max(6,Math.min(24,display.fontPt)):null, fontPx=fontPt*4/3;
    const pairOffset=fontPt==null?8:Math.max(8,(fontPx+1)/2);
    const labelHeight=fontPt==null?(pairs.some(Boolean)?27:20):pairs.some(Boolean)?2*pairOffset+fontPx:fontPx;
    const extra=Math.max(0,labelHeight-BRICK);
    const gap=(Number.isFinite(display.gapPt)?Math.max(0,Math.min(36,display.gapPt)):7.5)*4/3;
    const pitch=BRICK+extra+gap,top=(extra+gap)/2;
    const deltaY=(pitch-30)*lanes.length;
    let nameWidth=0;
    lanes.forEach((lane,i)=>{
      const y=top+i*pitch,group=g.querySelector('#wavelane_'+i+'_0');
      group.setAttribute('transform',`translate(0,${y})`);
      g.querySelector('#wavegap_'+i+'_0')?.setAttribute('transform',`translate(0,${y})`);
      for(const label of group.querySelectorAll(':scope > text')){
        if(fontPt!=null){
          label.style.fontSize=fontPt+'pt';
          label.style.dominantBaseline='central';
          label.setAttribute('y',BRICK/2+(label.dataset.diffLabel?pairOffset*(label.dataset.diffLabel==='t'?-1:1):0));
          let measured;try{measured=label.getComputedTextLength?.()}catch{}
          nameWidth=Math.max(nameWidth,measured||[...label.textContent].reduce((w,c)=>w+(c.codePointAt(0)>127||/[MW]/.test(c)?1:/[il .]/.test(c)?.32:.66)*fontPx,0));
        }
      }
    });
    for(const line of g.querySelectorAll('#gmarks_0 line'))line.setAttribute('y2',lanes.length*pitch);
    const [x,y]=g.getAttribute('transform').match(/-?[\d.]+/g).map(Number);
    const deltaX=fontPt==null?0:Math.max(0,Math.ceil(nameWidth+16-x));
    if(deltaX)g.setAttribute('transform',`translate(${x+deltaX},${y})`);
    const width=+svg.getAttribute('width')+deltaX,height=+svg.getAttribute('height')+deltaY;
    svg.setAttribute('width',width);svg.setAttribute('height',height);
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
    const bg=svg.querySelector('#waves_0 > rect');
    if(bg){bg.setAttribute('width',width);bg.setAttribute('height',height);}
    return {pitch,top};
  }
  function render(mount,state,visio=false){
    const doc=mount.ownerDocument;
    const count=Math.max(1,Math.min(512,Math.ceil(num(state.cycles,12))));
    const lanes=state.lanes?.length?state.lanes:[{id:'blank',name:' ',blocks:[]}];
    const flags=lanes.map(l=>!visio&&justStock(l.blocks.filter(b=>!outer(b)))&&!l.blocks.some(customBus));
    const target=doc.createElement('div');
    const prefix=visio?'ScratchDrom_Visio_':'ScratchDrom_WaveDrom_';
    target.id=prefix+'0';
    mount.replaceChildren(target);
    const pairs=lanes.map(differentialNames);
    const nameWidth=s=>[...s].reduce((a,c)=>a+(c.codePointAt(0)>127||/[WM]/.test(c)?1:/[il .]/.test(c)?.32:.66),0);
    const data=lanes.map((l,i)=>{
      const signal=flags[i]?standardLane(l,count):{name:String(l.name||' '),wave:'x'+'.'.repeat(count-1)};
      if(pairs[i])signal.name=pairs[i].reduce((a,b)=>nameWidth(a)>nameWidth(b)?a:b);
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
            const label=original.cloneNode(false);label.setAttribute('data-diff-label',k?'c':'t');
            label.setAttribute('y',k?18:2);label.style.fontSize='11px';label.style.dominantBaseline='central';
            label.textContent=name;return label;
          });
          original.replaceWith(...labels);
        }
      }
      const annotationOnly=lane.blocks.length&&lane.blocks.every(outer);
      if(annotationOnly||!flags[i])drawing.replaceChildren();
      if(!flags[i]&&!annotationOnly)customLane(svg,drawing,lane,count,visio,state.origin);
      else if(!annotationOnly&&lane.blocks.some(b=>b.kind==='bus')){
        drawing.querySelectorAll('text').forEach(t=>t.remove());
        drawBusLabels(drawing,events(lane,count));
      }
    });
    const layout=signalLayout(svg,g,lanes,pairs,state.display);
    if(globalThis.ScratchNotes){
      const rowY=i=>i*layout.pitch+layout.top+BRICK/2;
      const yById=new Map(lanes.map((l,i)=>[String(l.id),rowY(i)]));
      const geo={x:t=>num(t,NaN)*T,y:id=>yById.get(String(id))??(Number.isInteger(id)&&id>=0&&id<lanes.length?rowY(id):NaN),rowHeight:layout.pitch};
      const back=globalThis.ScratchNotes.draw(g,state,geo,{preview:true,layer:'back'});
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
      svg.setAttribute('width',width);svg.setAttribute('viewBox','0 0 '+width+' '+svg.getAttribute('height'));
      svg.setAttribute('data-time-origin',origin);svg.setAttribute('data-time-span',span);
    }
    return svg;
  }
  globalThis.ScratchTiming={render,waveJSON,events,differentialNames,DEFAULT_SLEW};
})();
