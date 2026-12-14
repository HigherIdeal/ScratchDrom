const fs=require('node:fs'),path=require('node:path');
const from=name=>fs.readFileSync(path.resolve(__dirname,name),'utf8');
const version=require('./windows/app/package.json').version;
const upstream=path.dirname(require.resolve('wavedrom/package.json'))+'/';
const json5=require.resolve('json5/dist/index.min.js');
const labelWidths=from(upstream+'lib/char-width.json');
const code='<script>globalThis.ScratchWaveLabelWidths='+labelWidths+';</script>\n'+[json5,upstream+'skins/default.js',upstream+'wavedrom.min.js','annotations.js','timing.js','visio.js','editor.js'].map(p=>{
 const s=from(p);if(/<\/script/i.test(s))throw Error('Unsafe inline script: '+p);
 return '<script>\n'+s+'\n</script>';
}).join('\n');
const notice=from('LICENSE.txt')+'\n\nWaveDrom:\n'+from(upstream+'LICENSE')+'\n\nJSON5:\n'+from(path.resolve(path.dirname(json5),'../LICENSE.md'));
const html=from('index.html').replaceAll('__APP_VERSION__',version).replace('</html>',()=>'<!--\n'+notice+'\n-->\n'+code+'\n</html>');
fs.writeFileSync(path.join(__dirname,'ScratchDrom-Fluent-Prototype.html'),html);
fs.writeFileSync(path.join(__dirname,'windows/app/index.html'),html);
if(process.argv.includes('--candidate'))fs.writeFileSync(path.join(__dirname,'ScratchDrom-v'+version+'-Candidate.html'),html);
console.log('v'+version+' · '+Buffer.byteLength(html)+' bytes, single offline HTML file');
