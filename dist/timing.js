// ScratchDrom uses base cycles (T). Binary fractions keep 1/8 T edits exact.
(function (root) {
  const frequencies = [.125,.25,.5,1,2,4,8,16,32];
  const isClock = type => type === 'pulse' || type === 'negclock';
  const mod = (n, d) => ((n % d) + d) % d;
  const settings = block => block[5] || {divide:1, phase:0, first:.5};
  // first is the duration of the first polarity (high for P, low for N).
  function rephase(block, delta) {
    if (!isClock(block[0]) || !delta) return;
    const c = settings(block);
    const phase = mod(c.phase - delta, c.divide);
    if (phase !== c.phase) {
      block[4] ??= null;
      block[5] = {...c, phase};
    }
  }

  function resolution(lanes, arrows) {
    let scale = 1, custom = false;
    const include = n => {
      while (scale < 64 && !Number.isInteger(n * scale)) scale *= 2;
    };
    for (const {blocks} of lanes) for (const block of blocks) {
      include(block[1]); include(block[2]);
      if (isClock(block[0]) && block[5]) {
        const {divide, phase, first} = settings(block);
        if(divide!==1||phase!==0||first!==.5){
          custom=true;include(divide);include(phase);include(first);
        }
      }
    }
    for (const {from,to} of arrows) {include(from[1]); include(to[1]);}
    return custom || scale > 1 ? Math.max(2, scale) : 1;
  }

  function compileLane(blocks, wave, data, scale, types, colors) {
    let previousLevel, previousEnd;
    for (const block of [...blocks].sort((a,b) => a[1]-b[1])) {
      const [type,start,duration,text,color] = block, t = types[type];
      const at = Math.round(start * scale), size = Math.round(duration * scale);
      if (scale > 1 && isClock(type)) {
        const {divide, phase, first} = settings(block);
        let last = at === previousEnd ? previousLevel : undefined;
        for (let i = 0; i < size && at + i < wave.length; i++) {
          const active = mod(i / scale - phase, divide) < first;
          const level = active === (type === 'pulse') ? 'h' : 'l';
          const marked=block[5]?.marker && active && mod(i/scale-phase,divide)===0;
          wave[at+i] = level === last ? '.' : marked ? level.toUpperCase() : level;
          last = level;
        }
        previousLevel = last;
      } else {
        const level = type === 'low' ? 'l' : type === 'high' ? 'h' : undefined;
        wave[at] = scale > 1 && level && at === previousEnd && level === previousLevel ? '.' : t.hasData && Object.hasOwn(colors,color) ? color : type === 'gap' && at === 0 && scale > 1 ? 'x' : block[5]?.marker && isClock(type) ? t.wave.toUpperCase() : t.wave;
        for (let i = 1; i < size && at+i < wave.length; i++) wave[at+i] = '.';
        if (t.hasData) data.push(text || 'data');
        previousLevel = level;
      }
      previousEnd = at + size;
    }
  }

  function ddrExample(write) {
    const phase = write ? .25 : 0, begin = 3, beats = 8;
    const cmd = write ? 'WRITE' : 'READ';
    const prefix = write ? 'W' : 'R';
    return [
      {name:'CK', blocks:[['pulse',0,9,'']]},
      {name:'CMD', blocks:[['data',0,1,'–','2'],['data',1,1,cmd,'8'],['data',2,7,'–','2']]},
      {name:'DQSₜ', blocks:[['low',2,1,'Preamble'],['pulse',begin,4,write?'DQS +¼T':'DDR strobe',null,{divide:1,phase,first:.5}],['low',7,.5+phase,'Postamble'],['highz',7.5+phase,1.5-phase,'']]},
      {name:'DQ', blocks:[
        ...Array.from({length:beats},(_,i) => ['data',begin+i/2,.5,prefix+i,i%2?'6':'5']),
        ['highz',7,2,'']
      ]}
    ];
  }
  function phyExample() {
    const pin = (type,t,length,text='')=>[type,t,length,text];
    const bits='10100110',start=4.5;
    return [
      {name:'PCLK (1×)',blocks:[['pulse',0,14,'',null,{divide:4,phase:0,first:2,marker:true}]]},
      {name:'SCLK (4×)',blocks:[['pulse',0,14,'',null,{divide:1,phase:.5,first:.5}]]},
      {name:'PAR_IN[3:0]',blocks:[pin('unknown',0,2,'X'),['data',2,4,'A = 1010','5'],['data',6,4,'B = 0110','6'],pin('unknown',10,4,'X')]},
      {name:'TX_VALID',blocks:[pin('low',0,start),pin('high',start,8),pin('low',12.5,1.5)]},
      {name:'Bit order',blocks:Array.from(bits,(_,i)=>['data',start+i,1,(i<4?'A':'B')+(3-i%4),i<4?'5':'6'])},
      {name:'TXD',blocks:[pin('unknown',0,start,'X'),...Array.from(bits,(bit,i)=>pin(bit==='1'?'high':'low',start+i,1)),pin('unknown',12.5,1.5,'X')]}
    ];
  }
  root.ScratchTiming = {frequencies,isClock,settings,rephase,resolution,compileLane,ddrExample,phyExample};
})(globalThis);
