import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  collectionFileSchema,
  menuFileSchema,
  recipeFileSchema,
  type MenuFile,
} from '@kirja/contracts';
import { checkMenuFile, readRecipeFile, type CollectionRecipe } from '@kirja/core';
import { parse } from 'yaml';
import type { z } from 'zod';

export interface CollectionProblem {
  /** Relative to the collection folder. */
  file: string;
  path: string;
  message: string;
}

export interface RecipeSource {
  slug: string;
  hash: string;
  imageHash: string;
  images: string[];
  recipe: CollectionRecipe;
}

export interface CollectionSource {
  key: string;
  name: string;
  recipes: RecipeSource[];
  menus: { slug: string; menu: MenuFile }[];
  /** Files that exist but could not be read. Their recipes are left as they are. */
  skipped: Set<string>;
  problems: CollectionProblem[];
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE = /\.(jpe?g|png|webp)$/i;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');

async function list(folder: string): Promise<string[]> {
  return readdir(folder).then(
    (names) => names.filter((name) => !name.startsWith('.')).sort(),
    (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    },
  );
}

/** YAML first, then the schema. Problems name the place in the file. */
function parseFile<T>(
  text: string,
  schema: z.ZodType<T>,
  file: string,
  problems: CollectionProblem[],
): T | null {
  let data: unknown;
  try {
    data = parse(text, { uniqueKeys: true, prettyErrors: false });
  } catch (error) {
    problems.push({ file, path: '', message: (error as Error).message.split('\n')[0]! });
    return null;
  }
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    problems.push({ file, path: issue.path.join('.'), message: issue.message });
  }
  return null;
}

/** Reads and checks every file of a collection folder. Never throws for bad content. */
export async function readCollection(folder: string): Promise<CollectionSource> {
  const problems: CollectionProblem[] = [];
  const skipped = new Set<string>();
  const about = parseFile(
    await readFile(path.join(folder, 'collection.yaml'), 'utf8').catch(() => ''),
    collectionFileSchema,
    'collection.yaml',
    problems,
  );

  const recipes: RecipeSource[] = [];
  const recipeNames = await list(path.join(folder, 'recipes'));
  for (const name of recipeNames) {
    const file = `recipes/${name}`;
    const slug = name.replace(/\.yaml$/, '');
    if (!name.endsWith('.yaml') || !SLUG.test(slug) || slug.length > 120) {
      problems.push({ file, path: '', message: 'name must be lower-case-with-dashes.yaml' });
      continue;
    }
    const text = await readFile(path.join(folder, file), 'utf8');
    const parsed = parseFile(text, recipeFileSchema, file, problems);
    const { recipe, problems: found } = parsed
      ? readRecipeFile(parsed, slug)
      : { recipe: null, problems: [] };
    problems.push(...found.map((problem) => ({ file, ...problem })));

    const imageFolder = path.join(folder, 'images', slug);
    const images: string[] = [];
    const imageHash = createHash('sha256');
    for (const image of await list(imageFolder)) {
      const data = await readFile(path.join(imageFolder, image));
      if (!IMAGE.test(image) || data.byteLength > MAX_IMAGE_BYTES) {
        problems.push({
          file: `images/${slug}/${image}`,
          path: '',
          message: 'only .jpg, .png or .webp up to 15 MB',
        });
        continue;
      }
      images.push(path.join(imageFolder, image));
      imageHash.update(`${image}\n${sha256(data)}\n`);
    }

    if (recipe) {
      recipes.push({
        slug,
        hash: sha256(text),
        imageHash: imageHash.digest('hex'),
        images,
        recipe,
      });
    } else skipped.add(slug);
  }

  const known = new Set(recipeNames.map((name) => name.replace(/\.yaml$/, '')));
  for (const slug of await list(path.join(folder, 'images'))) {
    if (!known.has(slug)) {
      problems.push({ file: `images/${slug}`, path: '', message: 'has no recipe file' });
    }
  }

  const bySlug = new Map(recipes.map((source) => [source.slug, source.recipe]));
  const menus: CollectionSource['menus'] = [];
  for (const name of await list(path.join(folder, 'menus'))) {
    const file = `menus/${name}`;
    const slug = name.replace(/\.yaml$/, '');
    if (!name.endsWith('.yaml') || !SLUG.test(slug)) {
      problems.push({ file, path: '', message: 'name must be lower-case-with-dashes.yaml' });
      continue;
    }
    const menu = parseFile(
      await readFile(path.join(folder, file), 'utf8'),
      menuFileSchema,
      file,
      problems,
    );
    if (!menu) continue;
    const found = checkMenuFile(menu, bySlug);
    problems.push(...found.map((problem) => ({ file, ...problem })));
    if (found.length === 0) menus.push({ slug, menu });
  }

  return {
    key: about?.key ?? '',
    name: about?.name ?? '',
    recipes,
    menus,
    skipped,
    problems,
  };
}
