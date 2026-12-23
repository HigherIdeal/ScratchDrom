'use strict';
globalThis.ScratchVisio=(()=>{
 const NS='http://schemas.microsoft.com/office/visio/2012/main';
 const REL='http://schemas.openxmlformats.org/package/2006/relationships';
 const VR='http://schemas.microsoft.com/visio/2010/relationships/';
 const VRID='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const documentAttrs=' xmlns="'+NS+'" xmlns:r="'+VRID+'" xml:space="preserve"';
 const baseStyle=' LineStyle="0" FillStyle="0" TextStyle="0"';
 const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const f=n=>Number(n.toFixed(6));
 const cell=(n,v,u='',formula='')=>'<Cell N="'+n+'" V="'+xml(v)+'"'+(u?' U="'+u+'"':'')+(formula?' F="'+xml(formula)+'"':'')+'/>';
 const prop=(n,v)=>'<Row N="'+n+'">'+cell('Value',v,'STR')+'</Row>';
 const bbox=pts=>{
   let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
   for(const [x,y] of pts){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
   return [l,t,Math.max(l+.1,r),Math.max(t+.1,b)];
 };
 const V=px=>f(px/96);
 // Native Visio resize updates Width/Height, not fixed Geometry coordinates.
 const proportional=(name,px,total,dimension)=>cell(name,V(px),'',px&&total?dimension+'*'+Number((px/total).toFixed(12)):'');
 function paths(d){
   // Supported commands are those emitted by ScratchDrom and its bundled default skin.
   const a=d.match(/[A-Za-z]|[+-]?(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?/gi)||[];
   let x=0,y=0,m=[0,0],op='',p=[],out=[];
   for(let i=0;i<a.length;){
     if(/[a-z]/i.test(a[i])&&!Number.isFinite(Number(a[i])))op=a[i++];
     const rel=op===op.toLowerCase(),cmd=op.toUpperCase(),ox=x,oy=y;
     const take=delta=>{const n=Number(a[i++]);if(!Number.isFinite(n))throw Error('Invalid SVG geometry');return n+delta;};
     const point=()=>[take(rel?ox:0),take(rel?oy:0)];
     if(cmd==='Z'){p.push(m);[x,y]=m;op='';continue;}
     if(cmd==='M'){if(p.length)out.push(p);m=point();p=[m];[x,y]=m;op=rel?'l':'L';continue;}
     if(cmd==='H')x=take(rel?ox:0);
     else if(cmd==='V')y=take(rel?oy:0);
     else if(cmd==='L')[x,y]=point();
     else if(cmd==='C'||cmd==='Q'){
       const [a,b]=point(),second=cmd==='C'?point():null;
       [x,y]=point();
       // ponytail: subpixel-small bezier tessellation; keep corners and endpoints exact.
       for(let j=1;j<16;j++){
         const t=j/16,u=1-t;
         p.push(second?[u**3*ox+3*u*u*t*a+3*u*t*t*second[0]+t**3*x,u**3*oy+3*u*u*t*b+3*u*t*t*second[1]+t**3*y]:
           [u*u*ox+2*u*t*a+t*t*x,u*u*oy+2*u*t*b+t*t*y]);
       }
     }else throw Error('Unsupported SVG command: '+op);
     p.push([x,y]);
   }
   if(p.length)out.push(p);
   return out;
 }
 function intersection(a,b,axis,x){
   const q=(x-a[axis])/(b[axis]-a[axis]);
   const p=a.map((v,i)=>v+q*(b[i]-v));p[axis]=x;return p;
 }
 function crop(poly,box,filled){
   if(!box)return [poly];
   const bounds=[[0,box[0],1],[0,box[2],-1],[1,box[1],1],[1,box[3],-1]];
   if(filled){
     for(const [axis,v,sign] of bounds){
       const inside=p=>(p[axis]-v)*sign>=0;
       poly=poly.flatMap((b,i,arr)=>{
         const a=arr[(i+arr.length-1)%arr.length],ai=inside(a),bi=inside(b);
         return ai===bi?(bi?[b]:[]):bi?[intersection(a,b,axis,v),b]:[intersection(a,b,axis,v)];
       });
     }
     return poly.length>2?[[...poly,poly[0]]]:[];
   }
   const segments=[];
   for(let i=1;i<poly.length;i++){
     let a=poly[i-1],b=poly[i],ok=true;
     for(const [axis,v,s] of bounds){
       const ai=(a[axis]-v)*s>=0,bi=(b[axis]-v)*s>=0;
       if(!ai&&!bi){ok=false;break;}
       if(ai!==bi){const p=intersection(a,b,axis,v);if(ai)b=p;else a=p;}
     }
     if(ok){
       const last=segments.at(-1);
       if(last&&Math.hypot(last.at(-1)[0]-a[0],last.at(-1)[1]-a[1])<.00001)last.push(b);
       else segments.push([a,b]);
     }
   }
   return segments;
 }
 const intersectBoxes=(a,b)=>!a?b:[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];
 function extract(svg,state){
   const doc=svg.ownerDocument,view=doc.defaultView, root=svg.getScreenCTM().inverse();
   const grid=Symbol('Time grid');
   const out=new Map(),defs=new Map([...svg.querySelectorAll('defs [id]')].map(n=>[n.id,n]));
   const models=new Map(state.lanes.flatMap(l=>l.blocks).map(b=>[b.id,b]));
   const put=(key,value)=>{
     if(!out.has(key))out.set(key,[]);
     out.get(key).push(value);
   };
   const xy=(matrix,x,y)=>{const p=new DOMPoint(x,y).matrixTransform(matrix);return [p.x,p.y];};
   const matrix=n=>root.multiply(n.getScreenCTM());
   const color=s=>{
     const m=/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\)/.exec(s);
     return m?'#'+m.slice(1).map(n=>(+n).toString(16).padStart(2,'0')).join(''):null;
   };
   function visit(n,key=null,clip=null,cut=false){
     cut||=n.hasAttribute('data-visio-cut');
     const id=n.getAttribute('data-item');
     if(id!=null)key=id;
     const group=n.getAttribute('data-visio-group');
     if(group!=null)key=Symbol(n.hasAttribute('data-free-note')?group:'Signal group '+group);
     const unknown=n.getAttribute('data-visio-unknown');
     if(unknown!=null)key=Symbol('Unknown '+unknown);
     const m=()=>matrix(n);
     const num=k=>+n.getAttribute(k);
     const tag=n.localName;
     if(n.hasAttribute('clip-path')){
       const rect=svg.querySelector('#scratchdrom-time-frame > rect');
       if(rect){const t=m();clip=intersectBoxes(clip,bbox([xy(t,+rect.getAttribute('x'),+rect.getAttribute('y')),xy(t,+rect.getAttribute('width'),+rect.getAttribute('y')+ +rect.getAttribute('height'))]));}
     }
     if(tag==='svg'&&n!==svg){
       const vb=n.viewBox.baseVal,t=m();
       clip=intersectBoxes(clip,bbox([xy(t,vb.x,vb.y),xy(t,vb.x+vb.width,vb.y+vb.height)]));
     }
     if(tag==='use'){
       const ref=defs.get((n.getAttribute('href')||n.getAttribute('xlink:href')||'').slice(1));
       if(!ref)return;
       const c=ref.cloneNode(true),g=doc.createElementNS(svg.namespaceURI,'g');
       c.removeAttribute('id');g.setAttribute('transform',(n.getAttribute('transform')||'')+' translate('+num('x')+' '+num('y')+')');
       g.append(c);n.replaceWith(g);
       visit(c,key,clip,cut);return;
     }
     if(n.parentElement?.id==='waves_0'&&tag==='rect')return; // the Visio page itself is white
     if(tag==='text'){
       if(!n.textContent)return;
       const lines=[...n.querySelectorAll('tspan[data-line]')];
       const caption=lines.length?lines.map(t=>t.textContent==='\u00a0'?'':t.textContent).join('\n'):n.textContent;
       const b=n.getBBox(),t=m(),s=view.getComputedStyle(n),pad=Math.max(1,b.width*.15);
       put(key??Symbol('Text'),{text:n.hasAttribute('data-visio-empty')?'':caption,box:bbox([xy(t,b.x-pad,b.y),xy(t,b.x+b.width+pad,b.y+b.height)]),
         ink:color(s.fill)||'#000000',font:parseFloat(s.fontSize),bold:+s.fontWeight>=600,endpoint:n.hasAttribute('data-arrow-node')});
       return;
     }
     if(['path','rect','line','polyline','polygon'].includes(tag)){
       const t=m(),s=view.getComputedStyle(n),p=(x,y)=>xy(t,x,y);
       const fill=color(s.fill), ink=color(s.stroke);
       if(!fill&&!ink)return;
       let pp;
       if(tag==='path')pp=paths(n.getAttribute('d')||'').map(a=>a.map(([x,y])=>p(x,y)));
       else if(tag==='line')pp=[[p(num('x1'),num('y1')),p(num('x2'),num('y2'))]];
       else if(tag==='rect'){
         const x=num('x'),y=num('y'),w=num('width'),h=num('height');
         const rx=Math.min(w/2,num('rx')),ry=Math.min(h/2,n.hasAttribute('ry')?num('ry'):rx);
         if(rx>0&&ry>0){
           const arcs=[[x+w-rx,y+ry,-Math.PI/2],[x+w-rx,y+h-ry,0],[x+rx,y+h-ry,Math.PI/2],[x+rx,y+ry,Math.PI]];
           const points=arcs.flatMap(([a,b,start])=>Array.from({length:6},(_,i)=>{
             const t=start+i*Math.PI/10;return p(a+rx*Math.cos(t),b+ry*Math.sin(t));
           }));
           pp=[[...points,points[0]]];
         }else pp=[[p(x,y),p(x+w,y),p(x+w,y+h),p(x,y+h),p(x,y)]];
       }else{
         const a=[...n.points].map(q=>p(q.x,q.y));pp=[tag==='polygon'?[...a,a[0]]:a];
       }
       const border=models.get(key)?.border;
       const paint=(area,outline)=>{
         const points=pp.flatMap(poly=>crop(poly,clip,!!area)).filter(a=>a.length>=2);
         if(points.length)put(key??grid,{points,fill:area,ink:outline&&(/^#[a-f0-9]{6}$/i.test(border||'')?border:outline),
           box:bbox(points.flat()),cut,arrow:n.getAttribute('data-visio-arrow'),tick:n.hasAttribute('data-measure-tick'),labelBg:n.hasAttribute('data-measure-label-bg'),width:parseFloat(s.strokeWidth)||1,dash:s.strokeDasharray==='none'?0:parseFloat(s.strokeDasharray)<=1.1?3:2});
       };
       // Clip fills and outlines separately: don't invent strokes on a tile's cut edge.
       if(fill)paint(fill,null);
       if(ink)paint(null,ink);
       return;
     }
     if(['svg','g'].includes(tag))for(const c of [...n.children])visit(c,key,clip,cut);
   }
   visit(svg);
   return {out,models};
 }
 // SVG uses many clipped glyphs to render each block. A glyph is not an
 // editor object: use one Visio shape per paint style, not one per glyph.
 const busPaint=['#ffffff','#ffffb4','#ffe0b9','#b9e0ff','#ccfdfe','#cdfdc5','#f0c1fb','#f5c2c0'];
 function blockShapes(items,model){
   const pieces=items;
   const shapes=new Map(),merge=(key,style,field,points)=>{
     if(!shapes.has(key))shapes.set(key,{...style,fills:[],strokes:[]});
     const dst=shapes.get(key);
     for(const path of points)dst[field].push(path);
   };
   if(model.kind==='bus'){
     const stroke=pieces.find(o=>o.ink);
     const style={fill:model.fill??busPaint[model.color-2]??busPaint[0],ink:stroke?.ink,width:stroke?.width??1,dash:0};
     for(const o of pieces){
       if(o.fill)merge('bus',style,'fills',o.points);
       if(o.ink)merge('bus',style,'strokes',o.points);
     }
   }else if(model.kind==='text'||model.kind==='arrow'){
     const fill=pieces.find(o=>o.fill),stroke=pieces.find(o=>o.ink);
     const style={fill:fill?.fill,ink:stroke?.ink,width:stroke?.width??1,dash:stroke?.dash??0};
     // Text boxes and arrows each have at most one fill and one line style.
     for(const o of pieces){
       if(o.fill)merge('annotation',style,'fills',o.points);
       if(o.ink)merge('annotation',style,'strokes',o.points);
     }
   }else{
     for(const o of [...pieces.filter(o=>!o.cut),...pieces.filter(o=>o.cut&&o.fill),...pieces.filter(o=>o.cut&&o.ink)]){
       if(o.fill)merge((o.cut?'cut:':'')+'fill:'+o.fill,{fill:o.fill,width:1,dash:0},'fills',o.points);
       if(o.ink)merge((o.cut?'cut:':'')+'stroke:'+o.ink+':'+o.width+':'+o.dash,{ink:o.ink,width:o.width,dash:o.dash},'strokes',o.points);
     }
   }
   return [...shapes.values()].map(o=>({...o,box:bbox([...o.fills,...o.strokes].flat())}));
 }
 function page(svg,state){
   const {out,models}=extract(svg,state),height=+svg.getAttribute('height');
   let next=0;
   const transform=([x,y,r,b],l,h,parent=null)=>{
     const w=r-x,ht=b-y,px=(x+r)/2-l,py=h-(y+b)/2;
     const dim=(name,v,axis)=>parent?proportional(name,v,parent[axis],parent.ref+(axis==='w'?'Width':'Height')):cell(name,V(v));
     return dim('PinX',px,'w')+dim('PinY',py,'h')+dim('Width',w,'w')+dim('Height',ht,'h')+
       proportional('LocPinX',w/2,w,'Width')+proportional('LocPinY',ht/2,ht,'Height')+cell('Angle',0);
   };
   const parentDimensions=box=>({ref:'Sheet.'+next+'!',w:box[2]-box[0],h:box[3]-box[1]});
   const shape=(type,name,body)=>'<Shape ID="'+(++next)+'" NameU="'+xml(name)+'" Type="'+type+'"'+baseStyle+'>'+body()+'</Shape>';
   const blockData=model=>model?'<Section N="Property">'+prop('BlockId',model.id)+prop('BlockType',model.kind)+'</Section>':'';
   function nativeText(caption,box,inset=0){
     if(!caption)return ['','',''];
     const [x,y,r,b]=caption.box,w=Math.max(r-x,box[2]-box[0]-inset),h=b-y;
     const cells=['LeftMargin','RightMargin','TopMargin','BottomMargin'].map(k=>cell(k,0)).join('')+
       cell('VerticalAlign',1)+proportional('TxtWidth',w,box[2]-box[0],'Width')+proportional('TxtHeight',h,box[3]-box[1],'Height')+
       proportional('TxtPinX',(x+r)/2-box[0],box[2]-box[0],'Width')+proportional('TxtPinY',box[3]-(y+b)/2,box[3]-box[1],'Height')+
       proportional('TxtLocPinX',w/2,w,'TxtWidth')+proportional('TxtLocPinY',h/2,h,'TxtHeight');
     const sections='<Section N="Character"><Row IX="0">'+cell('Font',0)+cell('Size',V(caption.font),'PT')+cell('Color',caption.ink)+cell('Style',caption.bold?1:0)+'</Row></Section>'+
       '<Section N="Paragraph"><Row IX="0">'+cell('HorzAlign',1)+'</Row></Section>';
     return [cells,sections,'<Text><cp IX="0"/><pp IX="0"/>'+xml(caption.text).replace(/\r\n?|\n/g,'&#10;')+'</Text>'];
   }
   function leaf(o,l,h,name=null,caption=null,model=null,parent=null){
     const box=o.box,[x,y,r,b]=box;
     const fills=o.fills??(o.fill&&o.points||[]),strokes=o.strokes??(o.ink&&o.points||[]);
     const inset=model?.kind==='bus'?12:model?.kind==='text'?4:Infinity;
     const [textCells,textSections,text]=nativeText(caption,box,inset);
     return shape('Shape',name??((caption?'Label.':'Path.')+(next+1)),()=>{
       let s=transform(box,l,h,parent)+cell('LinePattern',strokes.length?(o.dash||1):0)+
         (strokes.length?cell('LineColor',o.ink)+cell('LineWeight',V(o.width),'PT'):'')+
         cell('FillPattern',fills.length?1:0)+(fills.length?cell('FillForegnd',o.fill):'')+textCells;
       let section=0;
       const geometry=(items,filled)=>{
         if(!items.length)return '';
         let g='<Section N="Geometry" IX="'+section+++'">'+cell('NoFill',filled?0:1)+cell('NoLine',filled?1:0);
         let k=0;
         for(const line of items)for(const [i,[px,py]] of line.entries())g+='<Row IX="'+(++k)+'" T="'+(i?'LineTo':'MoveTo')+'">'+proportional('X',px-x,r-x,'Width')+proportional('Y',b-py,b-y,'Height')+'</Row>';
         return g+'</Section>';
       };
       return s+geometry(fills,true)+geometry(strokes,false)+textSections+blockData(model)+text;
     });
   }
   function line(o,l,h,name,parent=null){
     const path=o.points[0], [x,y]=path[0], [r,b]=path.at(-1);
     const dx=r-x,dy=y-b,len=Math.hypot(dx,dy);
     if(len<1e-7)return leaf(o,l,h,name,null,null,parent);
     const c=dx/len,s=dy/len,visio=(n,v,formula)=>cell(n,V(v),'',formula);
     const geom=path.map(([px,py],i)=>{
       const k=((px-x)*c+(y-py)*s)/len, j=(-(px-x)*s+(y-py)*c)/len;
       const fx=i===path.length-1?'Width':k?'Width*'+Number(k.toFixed(9)):'';
       const fy=i>0&&i<path.length-1&&Math.abs(j)>1e-9?'Width*'+Number(j.toFixed(9)):'';
       return '<Row IX="'+(i+1)+'" T="'+(i?'LineTo':'MoveTo')+'">'+visio('X',i===path.length-1?len:k*len,fx)+visio('Y',fy?j*len:0,fy)+'</Row>';
     }).join('');
     const endpoint=(n,v,axis)=>parent?proportional(n,v,parent[axis],parent.ref+(axis==='w'?'Width':'Height')):visio(n,v);
     return shape('Shape',name,()=>endpoint('BeginX',x-l,'w')+endpoint('BeginY',h-y,'h')+endpoint('EndX',r-l,'w')+endpoint('EndY',h-b,'h')+
       visio('PinX',x-l,'BeginX')+visio('PinY',h-y,'BeginY')+visio('Width',len,'SQRT((EndX-BeginX)^2+(EndY-BeginY)^2)')+
       cell('Height',0)+cell('LocPinX',0)+cell('LocPinY',0)+cell('Angle',f(Math.atan2(dy,dx)),'RAD','ATAN2(EndY-BeginY,EndX-BeginX)')+
       cell('LinePattern',o.dash||1)+cell('LineColor',o.ink)+cell('LineWeight',V(o.width),'PT')+cell('FillPattern',0)+
       cell('BeginArrow',o.arrow?.[0]==='1'?13:0)+cell('EndArrow',o.arrow?.[1]==='1'?13:0)+
       cell('BeginArrowSize',0)+cell('EndArrowSize',0)+
       '<Section N="Geometry" IX="0">'+cell('NoFill',1)+geom+'</Section>');
   }
   let content='';
   for(const [key,items] of out){
     const model=models.get(key),name=key.description||((model?.kind||'Arrow')+' '+key);
     const caption=items.find(o=>o.text!=null&&!o.endpoint),pieces=items.filter(o=>o.text==null);
     const shaft=pieces.find(o=>o.arrow!=null&&o.ink);
     if(shaft){
       const extra=items.filter(o=>o.endpoint||o.tick&&o.ink);
       if(!caption&&!extra.length){content+=line(shaft,0,height,name);continue;}
       const box=bbox(items.flatMap(o=>[[o.box[0],o.box[1]],[o.box[2],o.box[3]]]));
       const background=pieces.find(o=>o.labelBg&&o.fill);
       const [textCells,textSections,text]=nativeText(background?null:caption,box,Infinity);
       content+=shape('Group',name,()=>{
         const parent=parentDimensions(box);
         return transform(box,0,height)+cell('SelectMode',1)+(caption&&!background?cell('IsTextEditTarget',1):'')+
           textCells+textSections+text+'<Shapes>'+line(shaft,box[0],box[3],'Arrow shaft',parent)+
           extra.map(o=>o.endpoint?leaf(o,box[0],box[3],null,o,null,parent):line(o,box[0],box[3],'Measure tick',parent)).join('')+
           (background&&caption?leaf(background,box[0],box[3],'Measure label',caption,null,parent):'')+'</Shapes>';
       });
       continue;
     }
     const isImplicit=name.startsWith('Unknown ')&&typeof key==='symbol';
     const geometry=model||isImplicit||typeof key!=='symbol'?blockShapes(pieces,model??{kind:isImplicit?'special':'arrow'}):pieces;
     if(caption&&geometry.length<=1){
       content+=leaf(geometry[0]??caption,0,height,typeof key==='symbol'&&!pieces.length?null:name,caption,model);
       continue;
     }
     if(typeof key==='symbol'&&items.length===1){content+=leaf(items[0],0,height);continue;}
     const box=bbox(items.flatMap(o=>[[o.box[0],o.box[1]],[o.box[2],o.box[3]]]));
     const [textCells,textSections,text]=nativeText(caption,box,Infinity);
     content+=shape('Group',name,()=>{
       const parent=parentDimensions(box);
       return transform(box,0,height)+cell('SelectMode',1)+(caption?cell('IsTextEditTarget',1):'')+
         textCells+textSections+blockData(model)+text+
         '<Shapes>'+geometry.map(o=>leaf(o,box[0],box[3],null,null,null,parent)).join('')+'</Shapes>';
     });
   }
   return '<PageContents'+documentAttrs+'><Shapes>'+content+'</Shapes></PageContents>';
 }
 // VSDX uses ordinary OPC parts. Store mode keeps this exporter dependency-free.
 function zip(parts){
   const encoder=new TextEncoder(),table=Uint32Array.from({length:256},(_,i)=>{
     for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i;
   });
   const chunks=[],central=[];
   let offset=0,cs=0;const push=(list,n,write)=>{const a=new Uint8Array(n);write(new DataView(a.buffer));list.push(a);};
   for(const [key,value] of Object.entries(parts)){
     const name=encoder.encode(key),data=encoder.encode('<?xml version="1.0" encoding="UTF-8"?>'+value);
     let crc=0xffffffff;
     for(const b of data)crc=(crc>>>8)^table[(crc^b)&255];
     crc^=0xffffffff;
     push(chunks,30,v=>{v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);});
     chunks.push(name,data);
     push(central,46,v=>{v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);});
     central.push(name);offset+=30+name.length+data.length;cs+=46+name.length;
   }
   const count=central.length/2;
   chunks.push(...central);
   push(chunks,22,v=>{v.setUint32(0,0x06054b50,true);v.setUint16(8,count,true);v.setUint16(10,count,true);v.setUint32(12,cs,true);v.setUint32(16,offset,true);});
   const result=new Uint8Array(offset+cs+22);let i=0;
   for(const c of chunks){result.set(c,i);i+=c.length;}
   return result;
 }
 const rel=(i,type,target)=>'<Relationship Id="rId'+i+'" Type="'+type+'" Target="'+target+'"/>';
 const relationships=(...links)=>'<Relationships xmlns="'+REL+'">'+links.join('')+'</Relationships>';
 function exportFile(svg,state){
   const w=V(+svg.getAttribute('width')),h=V(+svg.getAttribute('height')),
     view=' ViewScale="1" ViewCenterX="'+f(w/2)+'" ViewCenterY="'+f(h/2)+'"';
   const parts={
    '/visio/document.xml':'application/vnd.ms-visio.drawing.main+xml',
    '/visio/pages/pages.xml':'application/vnd.ms-visio.pages+xml',
    '/visio/pages/page1.xml':'application/vnd.ms-visio.page+xml',
    '/visio/windows.xml':'application/vnd.ms-visio.windows+xml',
    '/docProps/core.xml':'application/vnd.openxmlformats-package.core-properties+xml',
    '/docProps/app.xml':'application/vnd.openxmlformats-officedocument.extended-properties+xml'
   };
   return zip({
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
     Object.entries(parts).map(([path,type])=>'<Override PartName="'+path+'" ContentType="'+type+'"/>').join('')+'</Types>',
    '_rels/.rels':relationships(rel(1,VR+'document','visio/document.xml'),rel(2,REL+'/metadata/core-properties','docProps/core.xml'),rel(3,VRID+'/extended-properties','docProps/app.xml')),
    'docProps/core.xml':'<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>'+xml(state.name||'ScratchDrom')+'</dc:title></cp:coreProperties>',
    'docProps/app.xml':'<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>ScratchDrom</Application></Properties>',
    'visio/document.xml':'<VisioDocument'+documentAttrs+'><DocumentSettings TopPage="0" DefaultTextStyle="0" DefaultLineStyle="0" DefaultFillStyle="0" DefaultGuideStyle="0"/>'+
      '<FaceNames><FaceName NameU="Times New Roman"/></FaceNames><StyleSheets><StyleSheet ID="0" NameU="No Style" Name="No Style">'+
      cell('EnableLineProps',1)+cell('EnableFillProps',1)+cell('EnableTextProps',1)+
      '</StyleSheet></StyleSheets><DocumentSheet'+baseStyle+'/></VisioDocument>',
    'visio/_rels/document.xml.rels':relationships(rel(1,VR+'pages','pages/pages.xml'),rel(2,VR+'windows','windows.xml')),
    'visio/windows.xml':'<Windows'+documentAttrs+' ClientWidth="1024" ClientHeight="768"><Window ID="0" WindowType="Drawing" WindowState="1073741824" ContainerType="Page" Page="0"'+view+'><ShowRulers>1</ShowRulers><ShowGrid>0</ShowGrid></Window></Windows>',
    'visio/pages/pages.xml':'<Pages'+documentAttrs+'><Page ID="0" NameU="Timing Diagram" Name="Timing Diagram"'+view+'><PageSheet'+baseStyle+'>'+
      cell('PageWidth',w)+cell('PageHeight',h)+cell('DrawingScale',1)+cell('PageScale',1)+
      '</PageSheet><Rel r:id="rId1"/></Page></Pages>',
    'visio/pages/_rels/pages.xml.rels':relationships(rel(1,VR+'page','page1.xml')),
    'visio/pages/page1.xml':page(svg,state)
   });
 }
 return {export:exportFile};
})();
