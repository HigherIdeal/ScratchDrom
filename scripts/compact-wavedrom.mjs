// Local WaveDrom 3.5.0 renderer patch: preserve the reference-cycle width.
// Data labels may use a smaller font, but their glyphs keep their natural aspect ratio.
// This helper is embedded in WaveDrom's browser bundle, so it has no external dependencies.
function appendWaveBricks(res, refs, lane, tt) {
  const busCaps = new Map();
  let drawnTo = 0;
  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i], pos = i * lane.xs;
    const raw = {'xlink:href': '#' + ref};
    if (lane.brickScale === 1) {
      res.push(['use', tt(pos, 0, raw)]);
      continue;
    }
    if (/^(?:[01xzud]mv-[2-9]|vm[01xzud]-[2-9]|vmv-[2-9]-[2-9])$/.test(ref)) {
      // Use the original skin geometry. Its straight caps end at x=9;
      // a few transitions to a curved level use the rest of the native brick.
      const nativeCap = /^vm[zud]-/.test(ref) ? lane.baseXs : 9;
      let end = i + 1;
      const next = refs[end];
      if (/^(?:vvv-[2-9]|000|111|xxx|zzz|ddd|uuu)$/.test(next)) {
        while (refs[end] === next) end++;
      }
      const width = Math.min((end - i) * lane.xs, Math.max(lane.xs, nativeCap));
      const scale = Math.min(1, width / nativeCap);
      // Clip the native glyph's flat tail so it cannot obscure the next event.
      // The viewport starts at the same timing coordinate as the former brick.
      res.push(['svg', {
        x: pos, y: -1, width, height: lane.ys + 2, overflow: 'hidden',
        viewBox: '0 -1 ' + width / scale + ' ' + (lane.ys + 2), preserveAspectRatio: 'none',
        'data-bus-edge': ref
      }, ['use', raw]]);
      drawnTo = pos + width;
      busCaps.set(i, {end: pos + nativeCap * scale, lead: 3 * scale});
      continue;
    }
    const start = Math.max(pos, drawnTo), width = pos + lane.xs - start;
    if (width <= 0) continue;
    const attrs = tt(start, 0, raw);
    attrs.transform = (attrs.transform || 'translate(0)') + ' scale(' + width / lane.baseXs + ' 1)';
    res.push(['use', attrs]);
  }
  return busCaps;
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
