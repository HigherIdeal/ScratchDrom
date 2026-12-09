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
  function curveFrame(a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
    return {center:[(a[0]+b[0])/2,(a[1]+b[1])/2],normal:[-dy/len,dx/len]};
  }
  const defaultBend=-.45;
  function route(a, b, style, bend, rowHeight=30) {
    const [x, y] = a, [xx, yy] = b;
    if (style === 'curve') {
      const {center,normal}=curveFrame(a,b),amount=(bend??defaultBend)*rowHeight;
      const handle=center.map((p,i)=>p+normal[i]*amount),control=center.map((p,i)=>p+normal[i]*amount*2);
      return {d:'M'+move(a)+' Q'+move(control)+' '+move(b),nearA:control,nearB:control,label:handle};
    }
    const mid = (x + xx) / 2;
    let stops = style === 'elbow' ? [[xx,y]] : style === 'step' ? [[mid,y],[mid,yy]] : [];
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

  function arrowHead(group, tip, near, ink) {
    if (!near) return;
    const dx=tip[0]-near[0],dy=tip[1]-near[1],len=Math.hypot(dx,dy);
    if (!len) return;
    const ux=dx/len, uy=dy/len, l=Math.min(8,len), w=3.9;
    const base=[tip[0]-ux*l,tip[1]-uy*l];
    const points=[tip,[base[0]-uy*w,base[1]+ux*w],[base[0]+uy*w,base[1]-ux*w]].map(move).join(' ');
    node(group,'path',{d:'M'+points+' Z',fill:ink,stroke:'none','data-arrowhead':'true','pointer-events':'none'});
  }

  function draw(svg, state, g, opts={}) {
    const layer=node(svg,'g',{'data-annotations':opts.layer||'','pointer-events':'none'});
    const item=(id, kind)=>node(layer,'g',{...(id!=null?{'data-item':id}:{}) ,'data-kind':kind});
    const path=(target,d,ink,dash,hit) => {
      if (hit) node(target,'path',{d,stroke:'transparent',fill:'none','stroke-width':15,'pointer-events':'stroke'});
      return node(target,'path',{d,stroke:ink,fill:'none','stroke-width':opts.preview?1.3:1.65,'stroke-linejoin':'round','stroke-linecap':'round',...(dash?{'stroke-dasharray':dash}:{})});
    };
    const label=(target, x, y, value, ink, extra={})=>node(target,'text',{
      x,y,fill:ink,'font-size':opts.preview?11:13,'font-family':'Segoe UI, Arial, sans-serif',
      'text-anchor':'middle','pointer-events':opts.preview?'none':'visiblePainted',...extra
    },value);
    if(opts.layer!=='back')for(const lane of state.lanes || []) for(const b of lane.blocks || []) {
      if(b.kind!=='pwl' && b.kind!=='text') continue;
      const start=Number(b.start)+Number(b.phase||0), end=start+Number(b.len), a=g.x(start), z=g.x(end), y=yAt(lane.id,b.offset,g);
      if(!finite(a,z,y)||z<=a)continue;
      const ink=b.id!=null&&b.id===opts.selected?'#1768ce':color(b.ink,b.kind==='text'?'#263141':'#634caa');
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
    const add=(ar,draft) => {
      if(!ar?.a||!ar?.b)return;
      const a=xy(ar.a,g),b=xy(ar.b,g);
      if(!finite(...a,...b)||move(a)===move(b))return;
      const selected=ar.id!=null&&ar.id===opts.selected;
      const ink=selected||draft?'#1768ce':(/^#[0-9a-f]{6}$/i.test(ar.ink||'')?ar.ink:'#344b66');
      const border=selected||draft?ink:color(ar.border,ink);
      const group=item(ar.id,'arrow');
      const r=route(a,b,ar.style,ar.bend,g.rowHeight);
      const dash=draft||ar.lineStyle==='dashed'||(!ar.lineStyle&&ar.style==='dashed')?'5 4':ar.lineStyle==='dotted'?'1 4':null;
      path(group,r.d,border,dash,!opts.preview&&!draft);
      if(ar.heads==='both'||ar.heads==='start')arrowHead(group,a,r.nearA,border);
      if(ar.heads==='both'||ar.heads==='end'||ar.heads==null)arrowHead(group,b,r.nearB,border);
      const measure=ar.style==='measure',caption=ar.label||(measure?Number(Math.abs(ar.b.time-ar.a.time).toFixed(6))+' T':'');
      if(measure){
        const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),tx=-dy/len*5,ty=dx/len*5;
        for(const [x,y] of [a,b])node(group,'path',{d:`M${x-tx} ${y-ty}L${x+tx} ${y+ty}`,stroke:border,'stroke-width':1.25,'data-measure-tick':'','pointer-events':'none'});
      }
      if(caption||(!opts.preview&&!draft)||opts.visio){
        const [x,cy]=r.label,y=cy-(measure?9:6),step=opts.preview?13:15;
        const text=label(group,x,y,String(caption||'Aa'),ink,{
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
  function curveHandle(ar,g){return route(xy(ar.a,g),xy(ar.b,g),'curve',ar.bend,g.rowHeight).label;}
  function bendAt(ar,g,x,y){
    const {center,normal}=curveFrame(xy(ar.a,g),xy(ar.b,g));
    return ((x-center[0])*normal[0]+(y-center[1])*normal[1])/g.rowHeight;
  }
  return {draw,xy,curveHandle,bendAt,lines,multiline};
})();
