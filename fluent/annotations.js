'use strict';
globalThis.ScratchNotes = (() => {
  const ns = 'http://www.w3.org/2000/svg';
  const node = (parent, name, attrs, caption) => {
    const el = parent.ownerDocument.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) if(value!=null) el.setAttribute(key, value);
    if (caption != null) el.textContent = caption;
    parent.append(el);
    return el;
  };
  const lines=value=>String(value??'').split(/\r\n?|\n/);
  function multiline(text,value,x,y,step){
    const rows=lines(value);
    text.setAttribute('x',x);text.setAttribute('y',y);
    text.replaceChildren();
    if(rows.length===1)text.textContent=rows[0];
    else rows.forEach((row,i)=>node(text,'tspan',{x,y:y+(i-(rows.length-1)/2)*step,'data-line':''},row||'\u00a0'));
    return text;
  }
  const color=(v,f)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:f;
  const finite = (...values) => values.every(Number.isFinite);
  const move = p => p.join(' ');
  const level = (x, fallback) => x !== '' && x != null && Number.isFinite(Number(x)) ? Math.min(1, Math.max(0, Number(x))) : fallback;

  const yAt=(lane,offset,g)=>g.y(lane)+(g.offsetY?g.offsetY(offset||0,lane):(offset||0)*(g.rowHeight||30));
  const xy=(p,g)=>[g.x(p.time),yAt(p.lane,p.offset,g)];
  const arrowXY=(ar,p,g)=>xy(ar.waveNodes?{...p,time:p.time+.15}:p,g);
  function measureLabel(ar,g){
    const a=arrowXY(ar,ar.a,g),b=arrowXY(ar,ar.b,g),o=ar.labelOffset;
    return [(a[0]+b[0])/2+g.x(o?.t||0)-g.x(0),(a[1]+b[1])/2+(o?.y||0)*(g.labelHeight||g.rowHeight)];
  }
  function curveFrame(a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
    return {center:[(a[0]+b[0])/2,(a[1]+b[1])/2],normal:[-dy/len,dx/len]};
  }
  // A little pointer drift should not defeat a horizontal arrow. Cap the
  // tolerance so even very long arrows can intentionally connect separate rows.
  function snapAxis(dx,dy,measure){
    const x=Math.abs(dx),y=Math.abs(dy);
    if(measure)return x>=y?'x':'y';
    return x>=5&&y<=Math.min(12,Math.max(4,x*.2))?'x':null;
  }
  const defaultBend=-.45;
  function route(a, b, style, bend, rowHeight=30) {
    const [x, y] = a, [xx, yy] = b;
    // Match the three WaveDrom cubic paths. The 0.7/0.3 variant
    // changes curvature at the center and has flat endpoint tangents.
    if (['curve','curveEnd','curveStart'].includes(style)) {
      const dx=xx-x;
      const c1=[x+dx*(style==='curveStart'?0:.7),y];
      const c2=[x+dx*(style==='curveEnd'?1:.3),yy];
      return {d:'M'+move(a)+' C'+move(c1)+' '+move(c2)+' '+move(b),
        nearA:move(c1)===move(a)?c2:c1,nearB:move(c2)===move(b)?c1:c2,
        label:[x+dx*(style==='curveEnd'?.75:style==='curveStart'?.25:.5),(y+yy)/2]};
    }
    if (style === 'freeCurve') {
      const {center,normal}=curveFrame(a,b),amount=(bend??defaultBend)*rowHeight;
      const handle=center.map((p,i)=>p+normal[i]*amount),control=center.map((p,i)=>p+normal[i]*amount*2);
      return {d:'M'+move(a)+' Q'+move(control)+' '+move(b),nearA:control,nearB:control,label:handle};
    }
    const mid = (x + xx) / 2;
    let stops = style === 'elbowStart' ? [[x,yy]] : style === 'elbow' ? [[xx,y]] : style === 'step' ? [[mid,y],[mid,yy]] : [];
    if (y === yy && (style === 'step' || style === 'elbow')) {
      const d = xx-x, hi=y-16;
      stops = [[x+d/4,y],[x+d/4,hi],[x+d*(style==='step'?.75:1),hi],[x+d*(style==='step'?.75:1),yy]];
    }
    const points = [a, ...stops, b].filter((p,i,arr)=>i===0 || move(p)!==move(arr[i-1]));
    return {
      d: 'M' + points.map(move).join(' L'), nearA: points[1], nearB: points.at(-2),
      label: stops.length && y === yy ? [mid,y-16] : [mid,(y+yy)/2]
    };
  }

  function arrowHead(group, tip, near, ink, maxLength) {
    if (!near) return;
    const dx=tip[0]-near[0],dy=tip[1]-near[1],len=Math.hypot(dx,dy);
    if (!len) return;
    const ux=dx/len, uy=dy/len, l=Math.min(8,len,maxLength), w=3.9*l/8;
    const base=[tip[0]-ux*l,tip[1]-uy*l];
    const points=[tip,[base[0]-uy*w,base[1]+ux*w],[base[0]+uy*w,base[1]-ux*w]].map(move).join(' ');
    node(group,'path',{d:'M'+points+' Z',fill:ink,stroke:'none','data-arrowhead':'true','pointer-events':'none'});
  }

  // Project marks use absolute time even when the rendered diagram is cropped.
  function drawAxis(g,state,{step,count,bottom}){
    const axis=state.display?.axis||'numeric',group=g.querySelector('#gmarks_0');
    if(!group||axis==='numeric')return;
    if(axis==='none'){group.querySelectorAll('text').forEach(text=>text.remove());return;}
    group.replaceChildren();group.removeAttribute('transform');
    group.setAttribute('data-annotations','axis');
    const origin=state.origin||0,end=origin+(state.span??count),used=[];
    const guides=node(group,'g',{'aria-hidden':'true'});
    for(const [name,time] of Object.entries(state.marks||{}).sort((a,b)=>a[1]-b[1])){
      if(time<origin-1e-7||time>end+1e-7)continue;
      const x=(time-origin)*step,half=name.length*3.7+3;
      let stack=used.findIndex(right=>right<=x-half);
      if(stack<0)stack=used.length;
      used[stack]=x+half;
      node(guides,'line',{x1:x,x2:x,y1:-3,y2:bottom,stroke:'#78869a','stroke-width':.7,'stroke-dasharray':'2 3'});
      const item=node(group,'g',{'data-timing-mark':name});
      node(item,'text',{x,y:-6-stack*14,fill:'#334155','text-anchor':'middle','font-size':11,'font-family':globalThis.ScratchTiming?.FONT||'serif'},name);
    }
  }

  function draw(svg, state, g, opts={}) {
    const layer=node(svg,'g',{'data-annotations':opts.layer||'','pointer-events':'none'});
    const item=(id, kind)=>node(layer,'g',{...(id!=null?{'data-item':id}:{}) ,'data-kind':kind});
    const path=(target,d,ink,dash,hit) => {
      if (hit) node(target,'path',{d,stroke:'transparent',fill:'none','stroke-width':15,'pointer-events':'stroke'});
      return node(target,'path',{d,stroke:ink,fill:'none','stroke-width':opts.preview?1.3:1.65,'stroke-linejoin':'round','stroke-linecap':'round',...(dash?{'stroke-dasharray':dash}:{})});
    };
    const label=(target, x, y, value, ink, extra={})=>node(target,'text',{
      x,y,fill:ink,'font-size':opts.preview?11:13,'font-family':opts.preview?(globalThis.ScratchTiming?.FONT||'serif'):'Segoe UI, Arial, sans-serif',
      'text-anchor':'middle','pointer-events':opts.preview?'none':'visiblePainted',...extra
    },value);
    function drawBreak(time,scope,lane,makeGroup,border,editable=false){
      const x=g.x(time);
      if(!finite(time,x)||time<0||time>(opts.preview?(state.span??state.cycles):Infinity)||!g.rowEdges)return;
      const rows=state.lanes.map(l=>({id:l.id,edges:g.rowEdges(l.id),y:g.y(l.id)})).filter(r=>r.edges?.every(Number.isFinite)&&Number.isFinite(r.y));
      if(!rows.length)return;
      const group=makeGroup();group.setAttribute('data-gap-scope',scope);
      rows.forEach(({id,edges,y},i)=>{
        if(scope!=='all'&&id!==lane)return;
        // Keep the stock profile at its original height when there is room.
        // Clamp at each shared boundary so neighbors never touch, even at 0 pt.
        const prev=rows[i-1]?.edges[1],next=rows[i+1]?.edges[0];
        const top=Math.max(y-12,prev==null?-Infinity:(prev+edges[0])/2+.75);
        const bottom=Math.min(y+12,next==null?Infinity:(next+edges[1])/2-.75);
        const edge=dx=>`M${x-7+dx} ${bottom}C${x-2+dx} ${bottom} ${x-2+dx} ${top} ${x+3+dx} ${top}`;
        const mark=node(group,'g',{'data-gap-row':id});
        node(mark,'path',{d:edge(0)+`H${x+7}C${x+2} ${top} ${x+2} ${bottom} ${x-3} ${bottom}Z`,
          fill:opts.preview?'#fff':'var(--control, #fff)'});
        node(mark,'path',{d:edge(0)+edge(4),fill:'none',stroke:color(border,opts.preview?'#000000':'var(--ink, #263141)'),'stroke-width':1});
      });
      if(editable){
        const y=g.y(lane);
        node(group,'rect',{x:x-9,y:y-12,width:18,height:24,fill:'transparent','pointer-events':'all'});
      }
    }
    if(opts.layer!=='back')for(const lane of state.lanes || []) for(const b of lane.blocks || []) {
      if(globalThis.ScratchTiming?.isGapOverlay(b)){
        drawBreak(b.start+(b.phase||0)+b.len/2,b.gapScope,lane.id,()=>{
          const group=item(b.id,'gap');
          if(opts.visio){group.setAttribute('data-visio-group','Time break');group.setAttribute('data-free-note',b.id);}
          return group;
        },b.border,!opts.preview);
        continue;
      }
      if(b.kind!=='pwl' && b.kind!=='text') continue;
      const start=Number(b.start)+Number(b.phase||0), end=start+Number(b.len), a=g.x(start), z=g.x(end), y=yAt(lane.id,b.offset,g);
      if(!finite(a,z,y)||z<=a)continue;
      const ink=b.id!=null&&b.id===opts.selected?'#1768ce':color(b.ink,b.kind==='text'?(opts.preview?'#000000':'#263141'):'#634caa');
      const group=item(b.id,b.kind);
      if(b.kind==='text') {
        const fill=color(b.fill,opts.preview?'none':'#fffbeb');
        const border=color(b.border,opts.preview?'none':ink);
        const height=Math.max(22,lines(b.value).length*(opts.preview?13:15)+6);
        if(!opts.preview||fill!=='none'||border!=='none')node(group,'rect',{x:a+1,y:y-height/2,width:Math.max(1,z-a-2),height,rx:4,fill,stroke:border,'stroke-width':1,'pointer-events':opts.preview?'none':'all'});
        const content=String(b.value||'');
        if(content||!opts.preview||opts.visio){
          const size=opts.preview?11:13,estimate=Math.max(...lines(content||'Aa').map(row=>[...row].reduce((n,c)=>n+(c.codePointAt(0)>127?1:/[WM@]/.test(c)?.9:/[il .]/.test(c)?.34:.61),0)));
          const text=label(group,(a+z)/2,y+4,content||'Aa',ink,{'data-inline':opts.preview?undefined:'value','data-empty':content?undefined:'text','data-visio-empty':!content&&opts.visio?'':undefined});
          multiline(text,content||'Aa',(a+z)/2,y+size*.32,size*1.15);
          let width;try{width=text.getBBox?.().width}catch{}
          const font=Math.max(.1,Math.min(size,size*Math.max(1,z-a-6)/(width||size*estimate)));
          text.style.fontSize=font+'px';multiline(text,content||'Aa',(a+z)/2,y+font*.32,font*1.15);
        }
        continue;
      }
      const h=Math.min(20,(Number(g.rowHeight)||32)*.58);
      const levels=Array.isArray(b.points)&&b.points.length>1 ? b.points.map(p=>level(p,0)) : [level(b.from,0),level(b.to,1)];
      const points=levels.map((v,i)=>[a+(z-a)*i/(levels.length-1), y+h*(.5-v)]);
      path(group,'M'+points.map(move).join(' L'),color(b.border,ink),null,!opts.preview);
      if(!opts.preview) for(const [cx,cy] of points) node(group,'circle',{cx,cy,r:2.3,fill:'#fff',stroke:color(b.border,ink)});
    }
    const annotation=a=>node(layer,'g',{'data-free-note':a.id,'data-kind':a.kind,'data-visio-group':opts.visio?({band:'Don’t Care band',marker:'X marker',text:'Free annotation',gap:'Time break'})[a.kind]:undefined});
    for(const a of state.annotations||[]){
      if(a.kind==='gap'){
        if(opts.layer!=='back'&&a.at)drawBreak(a.at.time,a.scope,a.at.lane,()=>annotation(a));
        continue;
      }
      if(a.kind==='band'){
        if(opts.layer==='front'||!a.a||!a.b)continue;
        const side=g.y(a.a.lane)<=g.y(a.b.lane)?.5:-.5;
        const [ax,ay]=xy({...a.a,offset:a.a.offset??-side},g);
        const [bx,by]=xy({...a.b,offset:a.b.offset??side},g);
        if(!finite(ax,ay,bx,by)||ax===bx||ay===by)continue;
        const x=Math.min(ax,bx),y=Math.min(ay,by),width=Math.abs(ax-bx),height=Math.abs(ay-by);
        const group=annotation(a),fill=color(a.fill,'#eef2f7'),ink=color(a.ink,'#475569');
        node(group,'rect',{x,y,width,height,fill,stroke:color(a.border,'none'),'pointer-events':opts.preview?'none':'all'});
        // Bound hatch density for the editor's long timeline.
        let d='';
        for(let d0=-height,step=Math.max(8,(width+height)/1400);d0<width;d0+=step){
          const left=Math.max(0,d0),right=Math.min(width,d0+height);
          if(right>left)d+='M'+move([x+left,y+height-left+d0])+'L'+move([x+right,y+height-right+d0]);
        }
        if(d)node(group,'path',{d,stroke:'#c4ceda','stroke-width':.65,fill:'none'});
        if(a.label)multiline(label(group,x+width/2,y+height/2+4,'',color(a.ink,opts.preview?'#000000':ink),{stroke:fill,'stroke-width':3,'paint-order':'stroke'}),a.label,x+width/2,y+height/2+4,13);
        continue;
      }
      if(opts.layer==='back'||!a.at)continue;
      const [x,y]=xy(a.at,g);
      if(!finite(x,y))continue;
      const ink=color(a.ink,'#334155');
      if(a.kind==='marker'){
        const group=annotation(a),r=4;
        path(group,`M${x-r} ${y-r}L${x+r} ${y+r}M${x-r} ${y+r}L${x+r} ${y-r}`,ink,null,!opts.preview);
      }else if(a.kind==='text'){
        const group=annotation(a),size=opts.preview?11:13,step=size*1.15;
        const anchor={left:'start',right:'end',center:'middle'}[a.align]||'middle';
        const caption=multiline(label(group,x,y,'',color(a.ink,opts.preview?'#000000':ink),{'text-anchor':anchor}),a.value,x,y+size*.32,step);
        if(a.fill||a.border||!opts.preview){
          let b;try{b=caption.getBBox?.()}catch{}
          const width=Math.max(8,b?.width||Math.max(...lines(a.value).map(t=>[...t].length))*size*.65),height=b?.height||lines(a.value).length*step;
          const bx=b?.width?b.x:x-(anchor==='end'?width:anchor==='middle'?width/2:0);
          const box=node(group,'rect',{x:bx-4,y:(b?.height?b.y:y-height/2)-2,width:width+8,height:height+4,
            fill:color(a.fill,'none'),stroke:color(a.border,'none'),'pointer-events':opts.preview?'none':'all'});
          group.insertBefore(box,caption);
        }
      }
    }
    // WaveDrom's label artwork uses 11 px, black type and an opaque backing.
    // Keep a separate native text representation for editable Visio shapes.
    const stockLabel=(group,x,y,caption,attrs)=>{
      const table=globalThis.ScratchWaveLabelWidths, rows=lines(caption);
      const width=s=>[...s].reduce((n,c)=>n+(table?.chars[c.charCodeAt(0)]??table?.other??60)*.11,2);
      const w=Math.max(...rows.map(width));
      node(group,'rect',{x:x-(w>>1),y:y-5-(rows.length-1)*6,width:w,height:11+(rows.length-1)*12,fill:'#fff','pointer-events':'none'});
      const text=label(group,x,y+3,caption,'#000',{...attrs,style:'font-size:11px;fill:#000'});
      multiline(text,caption,x,y+3,12);
    };
    const named=new Set();
    const add=(ar,draft) => {
      if(!ar?.a||!ar?.b)return;
      const a=arrowXY(ar,ar.a,g),b=arrowXY(ar,ar.b,g);
      if(!finite(...a,...b)||move(a)===move(b))return;
      const selected=ar.id!=null&&ar.id===opts.selected;
      const ink=selected||draft?'#1768ce':(/^#[0-9a-f]{6}$/i.test(ar.ink||'')?ar.ink:ar.heads==='none'?'#0000ff':'#0041c4');
      const border=selected||draft?ink:color(ar.border,ink);
      const group=item(ar.id,'arrow');
      const stock=Boolean(ar.waveNodes&&opts.preview&&!opts.visio);
      const textInk=ar.waveNodes||!ar.ink||ar.ink.toLowerCase()==='#0041c4'?'#000':ink;
      const r=route(a,b,ar.style,ar.bend,g.rowHeight);
      const dash=draft||ar.lineStyle==='dashed'||(!ar.lineStyle&&ar.style==='dashed')?'5 4':ar.lineStyle==='dotted'?'1 4':null;
      const shaft=path(group,r.d,border,dash,!opts.preview&&!draft);
      shaft.setAttribute('stroke-width','1');
      const begin=ar.heads==='both'||ar.heads==='start',end=ar.heads==='both'||ar.heads==='end'||ar.heads==null;
      if(opts.visio){
        // The Visio writer attaches editable line ends to the shaft, not separate triangles.
        shaft.setAttribute('data-visio-arrow',String(+begin)+String(+end));
      }else{
        const maxLength=Math.hypot(b[0]-a[0],b[1]-a[1])*(begin&&end?.45:.8);
        if(begin)arrowHead(group,a,r.nearA,border,maxLength);
        if(end)arrowHead(group,b,r.nearB,border,maxLength);
      }
      for(const [[x,y],name] of [[a,ar.startLabel],[b,ar.endLabel]]){
        if(!name)continue;
        const key=JSON.stringify([x,y,name]);if(ar.waveNodes&&named.has(key))continue;if(ar.waveNodes)named.add(key);
        const attrs={'data-arrow-node':'','pointer-events':'none'};
        if(stock)stockLabel(group,x,y,name,attrs);
        else label(group,x,y+3,name,textInk,{...attrs,style:'font-size:11px',stroke:'#fff','stroke-width':3,'paint-order':'stroke'});
      }
      const measure=ar.style==='measure',caption=ar.label||(measure&&ar.b.time!==ar.a.time?Number(Math.abs(ar.b.time-ar.a.time).toFixed(6))+' T':'');
      if(measure){
        const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),tx=-dy/len*5,ty=dx/len*5;
        for(const [x,y] of [a,b])node(group,'path',{d:`M${x-tx} ${y-ty}L${x+tx} ${y+ty}`,fill:'none',stroke:border,'stroke-width':1,'data-measure-tick':'','pointer-events':'none'});
      }
      if(measure){
        if(!caption&&(opts.preview||draft))return;
        const [x,y]=measureLabel(ar,g),content=caption||'Aa',size=opts.preview?11:13,step=size*1.2,rows=lines(content);
        const attrs=opts.preview?{}:{'data-arrow-label-drag':'','data-inline':'label'};
        const text=label(group,x,y,content,'#000000',{...attrs,'data-arrow-caption':'','data-empty':caption?undefined:'arrow',
          style:'font-size:'+size+'px;dominant-baseline:central'});
        multiline(text,content,x,y,step);
        const taller=rows.length*step;
        let box;try{box=text.getBBox?.()}catch{}
        const width=Math.max(box?.width||0,Math.max(...rows.map(row=>[...row].reduce((n,c)=>n+(c.codePointAt(0)>127?1:.57),0)))*size);
        const backing=node(group,'rect',{...attrs,'data-measure-label-bg':'','data-empty':caption?undefined:'arrow',
          x:x-width/2-4,y:y-taller/2-2,width:width+8,height:taller+4,fill:'#ffffff','pointer-events':opts.preview?'none':'all'});
        group.insertBefore(backing,text);
        return;
      }
      if(caption||(!opts.preview&&!draft)||opts.visio){
        const [x,cy]=r.label;
        if(stock&&caption){stockLabel(group,x,cy,caption,{'data-arrow-caption':''});return;}
        const y=cy-6,step=opts.preview?12:15;
        const text=label(group,x,y,String(caption||'Aa'),textInk,{
        ...(opts.preview?{style:'font-size:11px'}:null),'data-arrow-caption':'',
        'data-inline':opts.preview?undefined:'label','data-empty':caption?undefined:'arrow','data-visio-empty':!caption&&opts.visio?'':undefined,
        stroke:'#fff','stroke-width':3,'stroke-linejoin':'round','paint-order':'stroke'
        });
        multiline(text,caption||'Aa',x,y-step*(lines(caption).length-1)/2,step);
      }
    };
    for(const arrow of state.arrows||[]){
      if(opts.layer&&(arrow.order||'front')!==opts.layer)continue;
      add(opts.replace?.id===arrow.id?opts.replace:arrow,false);
    }
    if(opts.draft&&opts.layer!=='back')add(opts.draft,true);
    return layer;
  }
  function curveHandle(ar,g){return route(xy(ar.a,g),xy(ar.b,g),ar.style,ar.bend,g.rowHeight).label;}
  function bendAt(ar,g,x,y){
    const {center,normal}=curveFrame(xy(ar.a,g),xy(ar.b,g));
    return ((x-center[0])*normal[0]+(y-center[1])*normal[1])/g.rowHeight;
  }
  return {draw,drawAxis,xy,curveHandle,bendAt,lines,multiline,snapAxis,arrowXY,measureLabel};
})();
