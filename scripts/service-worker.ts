import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { listFiles, root } from './lib';

/** Writes the service worker for an exported web app, with the list of its files. */
const dist = path.join(root, 'apps/app/dist');
const template = readFileSync(path.join(root, 'apps/app/service-worker.js'), 'utf8');

const files = listFiles('apps/app/dist', /\.(?!map$|LICENSE)\w+$/, false)
  .map((file) => path.relative(dist, file).split(path.sep).join('/'))
  .filter((file) => file !== 'sw.js' && file !== 'metadata.json')
  .sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(path.join(dist, file)));

const worker = template
  .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 16)))
  .replace("['__FILES__']", JSON.stringify(files.map((file) => `/${file}`)));
writeFileSync(path.join(dist, 'sw.js'), worker);
console.log(`service worker for ${files.length} files`);
