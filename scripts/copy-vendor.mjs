import {copyFile, mkdir} from 'node:fs/promises';

await mkdir('dist/vendor', {recursive: true});
await Promise.all([
  copyFile('node_modules/wavedrom/skins/default.js', 'dist/vendor/default.js'),
  copyFile('node_modules/wavedrom/wavedrom.min.js', 'dist/vendor/wavedrom.min.js'),
  copyFile('node_modules/wavedrom/LICENSE', 'dist/vendor/WaveDrom-LICENSE.txt')
]);
