import { collectionStats, isMet } from '@kirja/core';
import { readCollection } from '../apps/server/src/collection/files';
import { foldersFromArgs } from './collection/folders';

/** Prints what the collection covers and fails when a target of the full collection is missed. */
const recipes = [];
let menus = 0;
for (const folder of foldersFromArgs(process.argv.slice(2))) {
  const source = await readCollection(folder);
  recipes.push(...source.recipes.map((entry) => entry.recipe));
  menus += source.menus.length;
}
const targets = collectionStats(recipes, menus);
const width = Math.max(...targets.map((target) => target.label.length));
for (const target of targets) {
  const range = target.max === undefined ? `${target.min}+` : `${target.min} to ${target.max}`;
  const mark = isMet(target) ? '  ' : 'x ';
  console.log(
    `${mark}${target.label.padEnd(width)}  ${String(target.count).padStart(4)}  (${range})`,
  );
}
const missed = targets.filter((target) => !isMet(target)).length;
if (missed > 0) {
  console.error(`\n${missed} of ${targets.length} targets missed`);
  process.exit(1);
}
console.log(`\nall ${targets.length} targets met`);
