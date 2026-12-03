// Local WaveDrom 3.5.0 renderer patch: preserve the reference-cycle width.
// Data labels may use a smaller font, but their glyphs keep their natural aspect ratio.
export function compactWaveDrom(source) {
  const patches = [
    ['l:"000",L:"000",0:"000",h:"111",H:"111",1:"111"', 'l:"000",L:["Nclk","000"],0:"000",h:"111",H:["Pclk","111"],1:"111"'],
    ['parseConfig(source,lane);const ret=rec(source.signal', 'parseConfig(source,lane);lane.baseXs=lane.xs;lane.brickScale=source.config?.scratchCompact?1/lane.hscale:1;lane.xs*=lane.brickScale;lane.xlabel*=lane.brickScale;const ret=rec(source.signal'],
    ['lane.xg=Math.ceil((xmax-lane.tgo)/lane.xs)*lane.xs','lane.xg=Math.ceil((xmax-lane.tgo)/lane.baseXs)*lane.baseXs'],
    ['width=lane.xg+lane.xs*(lane.xmax+1)','width=lane.xg+lane.xs*lane.xmax+(lane.baseXs||lane.xs)'],
    ['res.push(["use",tt(i*lane.xs,0,{"xlink:href":"#"+ref})])','const attrs=tt(i*lane.xs,0,{"xlink:href":"#"+ref});if(lane.brickScale!==1)attrs.transform=(attrs.transform||"translate(0)")+" scale("+lane.brickScale+" 1)";res.push(["use",attrs])'],
    ['cont[2]&&void 0!==cont[2][i]&&res.push(["text",{x:label*lane.xs+lane.xlabel,y:lane.ym,"text-anchor":"middle","xml:space":"preserve"}].concat(tspan.parse(cont[2][i])))', 'const value=cont[2][i];if(value===void 0)return;const attrs={x:label*lane.xs+lane.xlabel,y:lane.ym,"text-anchor":"middle","xml:space":"preserve"};if(lane.brickScale!==1&&typeof value==="string"){let a=Math.floor(label),b=a;while(a>=0&&/^vvv-/.test(cont[1][a]))a--;while(b<cont[1].length&&/^vvv-/.test(cont[1][b]))b++;const room=(b-a-1)*lane.xs-2;attrs.x=(a+1+b)*lane.xs/2;if(room<5)return;const size=Math.min(11,11*room/Math.max(1,textWidth(value,11)));if(size<5)return;if(size<11){attrs.style="font-size:"+size.toFixed(2)+"pt";attrs.y=lane.ym-(11-size)*.45}}res.push(["text",attrs].concat(tspan.parse(value)))']
  ];
  for (const [before,after] of patches) {
    if (source.split(before).length!==2) throw Error('WaveDrom bundle changed; review compact renderer patch: '+before);
    source=source.replace(before,after);
  }
  return source;
}
