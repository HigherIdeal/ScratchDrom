// Local WaveDrom 3.5.0 renderer patch: preserve the reference-cycle width.
// Data labels may use a smaller font, but their glyphs keep their natural aspect ratio.
// This helper is embedded in WaveDrom's browser bundle, so it has no external dependencies.
function appendWaveBricks(res, refs, lane, tt) {
  const caps = new Map();
  const flatName = ref => ({zmz:'zzz',xmx:'xxx',ddd:'ddd',uuu:'uuu'}[ref] || ref);
  const flat = ref => /^(?:vvv-[2-9]|000|111|xxx|zzz|ddd|uuu)$/.test(flatName(ref));
  const lineY = ref => ({'000':20,'111':0,zzz:10}[ref]);
  const prefix = (ref, x, width, sourceWidth = width, attr = {}) => {
    res.push(['svg', {
      x, y:-1, width, height:lane.ys+2, overflow:'hidden',
      viewBox:'0 -1 '+sourceWidth+' '+(lane.ys+2), preserveAspectRatio:'none', ...attr
    }, ['use', {'xlink:href':'#'+ref}]]);
  };
  let drawnTo = 0;
  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i], pos = i*lane.xs;
    if (lane.brickScale === 1) {
      res.push(['use', tt(pos,0,{'xlink:href':'#'+ref})]);
      continue;
    }
    if (/^[pPnN]clk$/.test(ref)) {
      const positive = ref[0].toLowerCase()==='p', y = positive?0:20;
      const paths = [['path',{d:'M0,'+(20-y)+' V'+y+' H'+lane.xs,class:'s1'}]];
      if (ref==='Pclk'||ref==='Nclk') paths.unshift(['path',{
        d:positive?'M-3,12 0,3 3,12 C 1,11 -1,11 -3,12 z':'M-3,8 0,17 3,8 C 1,9 -1,9 -3,8 z',class:'s6'
      }]);
      res.push(['g', tt(pos,0,{'data-clock-edge':ref}), ...paths]);
      continue;
    }
    if (flat(ref)) {
      let end=i+1;
      const symbol=flatName(ref);
      while(flatName(refs[end])===symbol)end++;
      const start=Math.max(pos,drawnTo), stop=end*lane.xs, y=lineY(symbol);
      if (start<stop) {
        if (y!==undefined) res.push(['path',{d:'M'+start+','+y+' H'+stop,class:'s1'}]);
        else {
          // Native-width tiles maintain the slope, pitch and stroke of UNKNOWN hatching.
          for(let x=start;x<stop;x+=lane.baseXs)
            prefix(symbol,x,Math.min(lane.baseXs,stop-x));
        }
      }
      i=end-1;
      continue;
    }
    if (/^[01xzudv]m[01xzudv](?:-[2-9]){0,2}$/.test(ref)) {
      // The stock straight bevel ends at x=9. Rounded or hatched tails use a full brick.
      const nativeCap=/^[01xzudv]m[zxud](?:-|$)/.test(ref)?lane.baseXs:9;
      let end=i+1;
      const next=flatName(refs[end]);
      if(flat(next))while(flatName(refs[end])===next)end++;
      const width=Math.min((end-i)*lane.xs,Math.max(lane.xs,nativeCap));
      const viewWidth=Math.max(width,nativeCap);
      const ratio=width/viewWidth;
      const dataEdge=ref[0]==='v'||ref[2]==='v';
      prefix(ref,pos,width,viewWidth,{[dataEdge?'data-bus-edge':'data-signal-edge']:ref});
      drawnTo=pos+width;
      if(dataEdge)caps.set(i,{end:pos+nativeCap*ratio,lead:3*ratio});
      continue;
    }
    // Rare skin bricks still use their original shape with a viewport clip.
    const start=Math.max(pos,drawnTo), width=pos+lane.xs-start;
    if(width>0)prefix(ref,start,width);
  }
  return caps;
}

export function compactWaveDrom(source) {
  const patches = [
    ['l:"000",L:"000",0:"000",h:"111",H:"111",1:"111"', 'l:"000",L:["Nclk","000"],0:"000",h:"111",H:["Pclk","111"],1:"111"'],
    ['parseConfig(source,lane);const ret=rec(source.signal', 'parseConfig(source,lane);lane.baseXs=lane.xs;lane.brickScale=source.config?.scratchCompact?1/lane.hscale:1;lane.xs*=lane.brickScale;lane.xlabel*=lane.brickScale;const ret=rec(source.signal'],
    ['lane.xg=Math.ceil((xmax-lane.tgo)/lane.xs)*lane.xs','lane.xg=Math.ceil((xmax-lane.tgo)/lane.baseXs)*lane.baseXs'],
    ['width=lane.xg+lane.xs*(lane.xmax+1)','width=lane.xg+lane.xs*lane.xmax+(lane.baseXs||lane.xs)'],
    ['function renderLaneUses(cont,lane)', appendWaveBricks.toString() + '\nfunction renderLaneUses(cont,lane)'],
    ['const res=[];if(cont[1]&&(cont[1].map((function(ref,i){res.push(["use",tt(i*lane.xs,0,{"xlink:href":"#"+ref})])})),cont[2]&&cont[2].length))', 'const res=[];const busCaps=cont[1]?appendWaveBricks(res,cont[1],lane,tt):new Map;if(cont[1]&&cont[2]&&cont[2].length)'],
    ['cont[2]&&void 0!==cont[2][i]&&res.push(["text",{x:label*lane.xs+lane.xlabel,y:lane.ym,"text-anchor":"middle","xml:space":"preserve"}].concat(tspan.parse(cont[2][i])))', 'const value=cont[2][i];if(value===void 0)return;const attrs={x:label*lane.xs+lane.xlabel,y:lane.ym,"text-anchor":"middle","xml:space":"preserve"};if(lane.brickScale!==1&&typeof value==="string"){let a=Math.floor(label),b=a;while(a>=0&&/^vvv-/.test(cont[1][a]))a--;while(b<cont[1].length&&/^vvv-/.test(cont[1][b]))b++;const left=Math.max((a+1)*lane.xs,busCaps.get(a)?.end||0),right=b*lane.xs+(busCaps.get(b)?.lead||0);const room=right-left-2;attrs.x=(left+right)/2;if(room<5)return;const size=Math.min(11,11*room/Math.max(1,textWidth(value,11)));if(size<5)return;if(size<11){attrs.style="font-size:"+size.toFixed(2)+"pt";attrs.y=lane.ym-(11-size)*.45}}res.push(["text",attrs].concat(tspan.parse(value)))']
  ];
  for (const [before,after] of patches) {
    if (source.split(before).length!==2) throw Error('WaveDrom bundle changed; review compact renderer patch: '+before);
    source=source.replace(before,after);
  }
  return source;
}

export {appendWaveBricks};
