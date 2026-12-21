import path from 'node:path';
import { readCollection } from '../apps/server/src/collection/files';
import { foldersFromArgs } from './collection/folders';

/** Checks every file of the collection against the schema and the rules of the importer. */
let failed = false;
for (const folder of foldersFromArgs(process.argv.slice(2))) {
  const source = await readCollection(folder);
  for (const { file, path: where, message } of source.problems) {
    failed = true;
    console.error(
      `${path.join(path.relative(process.cwd(), folder), file)}: ${where ? `${where}: ` : ''}${message}`,
    );
  }
  console.log(
    `${source.key || folder}: ${source.recipes.length} recipes, ${source.menus.length} menus`,
  );
}
if (failed) process.exit(1);
