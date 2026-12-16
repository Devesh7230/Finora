import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const files = ['./', 'manifest.webmanifest', 'finora-icon.svg', 'finora-192.png', 'finora-512.png',
  ...readdirSync('dist/assets').filter(name => /\.(css|js)$/.test(name)).map(name => 'assets/' + name)];
const worker = readFileSync('public/sw.js', 'utf8').replace('/* BUILD_FILES */ []', JSON.stringify(files));
const hash = createHash('sha256').update(worker);
for (const file of files) hash.update(readFileSync('dist/' + (file === './' ? 'index.html' : file)));
writeFileSync('dist/sw.js', worker.replace('__REVISION__', hash.digest('hex').slice(0, 16)));
