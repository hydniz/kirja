import { readdir } from 'node:fs/promises';
import path from 'node:path';

/** Addresses of the typefaces, empty when this server does not serve the web app. */
export interface WebFonts {
  heading?: string;
  text?: string;
  bold?: string;
}

const FOLDER = 'assets';
const files = {
  heading: 'Newsreader_500Medium.',
  text: 'AtkinsonHyperlegibleNext_400Regular.',
  bold: 'AtkinsonHyperlegibleNext_700Bold.',
};

/** The web app brings its typefaces along, under names with a hash. */
export async function webFonts(root: string | undefined): Promise<WebFonts> {
  if (!root) return {};
  const names = await readdir(path.join(root, FOLDER), { recursive: true }).catch(() => []);
  const find = (start: string) => {
    const name = names.find((file) => path.basename(file).startsWith(start));
    return name && encodeURI(`/${FOLDER}/${name.split(path.sep).join('/')}`);
  };
  return { heading: find(files.heading), text: find(files.text), bold: find(files.bold) };
}
