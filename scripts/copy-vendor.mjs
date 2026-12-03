import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {compactWaveDrom} from './compact-wavedrom.mjs';

await mkdir('dist/vendor', {recursive: true});
const vendor='node_modules/wavedrom';
const engine=await readFile(vendor+'/wavedrom.min.js','utf8');
await Promise.all([
  copyFile(vendor+'/skins/default.js','dist/vendor/default.js'),
  writeFile('dist/vendor/wavedrom.min.js',compactWaveDrom(engine)),
  copyFile(vendor+'/LICENSE','dist/vendor/WaveDrom-LICENSE.txt')
]);
