import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { collectionFileSchema, menuFileSchema, recipeFileSchema } from '@kirja/contracts';
import prettier from 'prettier';
import { z } from 'zod';
import { root } from './lib';

/** Writes the JSON Schemas of collection files. With --check it only says whether they are current. */
const check = process.argv.includes('--check');
const schemas = {
  recipe: [recipeFileSchema, 'Kirja recipe'],
  menu: [menuFileSchema, 'Kirja menu'],
  collection: [collectionFileSchema, 'Kirja collection'],
} as const;

let stale = false;
for (const [name, [schema, title]] of Object.entries(schemas)) {
  const file = path.join(root, `collection/schema/${name}.schema.json`);
  const json = { title, ...z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input' }) };
  const options = await prettier.resolveConfig(file);
  const text = await prettier.format(JSON.stringify(json), { ...options, filepath: file });
  const current = (() => {
    try {
      return readFileSync(file, 'utf8');
    } catch {
      return '';
    }
  })();
  if (current === text) continue;
  if (check) {
    stale = true;
    console.error(`${path.relative(root, file)} is out of date, run pnpm collection:schema`);
  } else writeFileSync(file, text);
}
if (stale) process.exit(1);
