import path from 'node:path';
import { root } from '../lib';

/** Folders given on the command line, or the collection of this repository. */
export const foldersFromArgs = (args: readonly string[]) => {
  const given = args.filter((arg) => !arg.startsWith('--'));
  return given.length > 0
    ? given.map((folder) => path.resolve(folder))
    : [path.join(root, 'collection')];
};
