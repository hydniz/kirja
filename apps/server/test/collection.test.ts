import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { recipeFileSchema } from '@kirja/contracts';
import sharp from 'sharp';
import { afterEach, describe, expect, test } from 'vitest';
import { parse, stringify } from 'yaml';
import { readCollection } from '../src/collection/files';
import { importCollection, importCollections } from '../src/collection/import';
import { DiskStorage } from '../src/media/storage';
import { createTestServer } from './support';

const repository = path.join(import.meta.dirname, '../../../collection');
const folders: string[] = [];

afterEach(async () => {
  for (const folder of folders.splice(0)) await rm(folder, { recursive: true, force: true });
});

/** A collection folder with the Käsespätzle of the real collection. */
async function collectionFolder() {
  const folder = await mkdtemp(path.join(tmpdir(), 'kirja-collection-'));
  folders.push(folder);
  await mkdir(path.join(folder, 'recipes'));
  await writeFile(path.join(folder, 'collection.yaml'), 'key: test\nname: Test\n');
  const recipe = await readFile(path.join(repository, 'recipes/kaesespaetzle.yaml'), 'utf8');
  const write = (slug: string, data: unknown) =>
    writeFile(path.join(folder, 'recipes', `${slug}.yaml`), stringify(data));
  const original = recipeFileSchema.parse(parse(recipe));
  await write('kaesespaetzle', original);
  return { folder, original, write };
}

async function setUp() {
  const server = await createTestServer();
  const storage = new DiskStorage(server.mediaRoot);
  const { folder, original, write } = await collectionFolder();
  const run = async () => importCollection(server.db, storage, await readCollection(folder));
  const reader = await server.signUp('Reader');
  return { server, folder, original, write, run, reader };
}

describe('menus', () => {
  test('follow their files and point at the imported recipes', async () => {
    const { run, folder, reader } = await setUp();
    const file = path.join(folder, 'menus', 'abend.yaml');
    const menu = {
      origin: 'ai',
      authors: [{ name: 'AI (test-model)' }],
      license: 'CC-BY-4.0',
      serve_at: '19:00',
      servings: 4,
      courses: [{ recipe: 'kaesespaetzle' }, { recipe: 'salat' }],
      texts: { de: { title: 'Abend' }, en: { title: 'Evening' } },
    };
    await mkdir(path.dirname(file));
    // The second recipe does not exist, so the whole menu is left out.
    await writeFile(file, stringify(menu));
    expect(await run()).toMatchObject({ created: 1, problems: 1 });
    expect(await reader.rows('menus')).toEqual([]);

    const recipe = await readFile(path.join(folder, 'recipes/kaesespaetzle.yaml'), 'utf8');
    await writeFile(path.join(folder, 'recipes/salat.yaml'), recipe);
    await run();
    const [row] = await reader.rows('menus');
    const recipes = await reader.rows('recipes');
    expect(row).toMatchObject({
      slug: 'abend',
      serveAt: '19:00',
      texts: { de: { title: 'Abend', description: '' } },
    });
    expect(row!.courses.map((course) => course.recipeId).sort()).toEqual(
      recipes.map(({ id }) => id).sort(),
    );

    await writeFile(file, stringify({ ...menu, serve_at: '20:00' }));
    await run();
    expect(await reader.rows('menus')).toMatchObject([{ id: row!.id, serveAt: '20:00' }]);
    await rm(file);
    await run();
    expect(await reader.rows('menus')).toMatchObject([
      { id: row!.id, deletedAt: expect.any(Number) },
    ]);
  });
});

describe('collection import', () => {
  test('a new file becomes a recipe everybody can read', async () => {
    const { run, reader } = await setUp();
    expect(await run()).toEqual({ created: 1, updated: 0, archived: 0, problems: 0 });

    const [library] = (await reader.rows('libraries')).filter((row) => row.kind === 'collection');
    expect(library).toMatchObject({ name: 'Test', collectionKey: 'test', ownerUserId: null });
    const [recipe] = await reader.rows('recipes');
    expect(recipe).toMatchObject({
      libraryId: library!.id,
      titleCache: 'Käsespätzle',
      origin: 'ai',
      aiModel: 'claude-opus-5-5',
      collectionSlug: 'kaesespaetzle',
      createdByUserId: null,
      authors: [{ name: 'AI (claude-opus-5-5)', github: null }],
    });
    const [version] = await reader.rows('recipeVersions');
    expect(version).toMatchObject({ number: 1, language: 'de', source: { kind: 'collection' } });
    const translations = await reader.rows('recipeTranslations');
    expect(translations.map((row) => row.language)).toEqual(['en']);
    expect(translations[0]!.ingredients.cheese!.displayName).toBe('mountain cheese');
    expect(await reader.rows('recipeCategories')).toHaveLength(4);
  });

  test('an unchanged file changes nothing', async () => {
    const { run } = await setUp();
    await run();
    expect(await run()).toEqual({ created: 0, updated: 0, archived: 0, problems: 0 });
  });

  test('a changed file adds a version with what changed, and new variants', async () => {
    const { run, write, original, reader } = await setUp();
    await run();
    const changed = structuredClone(original);
    changed.ingredient_groups[1]!.items[0]!.amount = 300;
    changed.variants = [
      {
        id: 'mild',
        excluded_ingredients: ['Pfeffer'],
        remove_ingredients: ['pepper'],
        steps: [{ id: 'layer', uses: ['cheese', 'nutmeg'], can_hold_min: 15 }],
        texts: {
          de: { name: 'Mild', steps: { layer: 'Spätzle und Käse in die Form schichten.' } },
          en: { name: 'Mild', steps: { layer: 'Layer the spätzle and cheese in the dish.' } },
        },
      },
    ];
    await write('kaesespaetzle', changed);
    expect(await run()).toMatchObject({ updated: 1 });

    const versions = await reader.rows('recipeVersions');
    const variants = await reader.rows('recipeVariants');
    const main = variants.find((variant) => variant.sortOrder === 0)!;
    const mild = variants.find((variant) => variant.name === 'Mild')!;
    const mainVersions = versions.filter((version) => version.variantId === main.id);
    expect(mainVersions.map((version) => version.number).sort()).toEqual([1, 2]);
    const second = mainVersions.find((version) => version.number === 2)!;
    expect(second.parentVersionId).toBe(mainVersions.find((v) => v.number === 1)!.id);
    expect(second.changeSummary).toContainEqual(
      expect.objectContaining({ target: 'ingredient', targetId: 'cheese', kind: 'changed' }),
    );
    expect(mild.forkedFromVersionId).toBe(second.id);
    expect(mild.excludedIngredients).toEqual(['Pfeffer']);
    const names = await reader.rows('variantTranslations');
    expect(names.find((row) => row.variantId === mild.id)).toMatchObject({ name: 'Mild' });

    changed.variants = [];
    await write('kaesespaetzle', changed);
    await run();
    const left = (await reader.rows('recipeVariants')).filter((row) => row.deletedAt === null);
    expect(left.map((variant) => variant.id)).toEqual([main.id]);
  });

  test('a fixed translation alone also adds a version', async () => {
    const { run, write, original, reader } = await setUp();
    await run();
    const changed = structuredClone(original);
    changed.texts.en!.title = 'Cheese spätzle';
    await write('kaesespaetzle', changed);
    await run();
    const translations = await reader.rows('recipeTranslations');
    expect(translations.map((row) => row.title).sort()).toEqual(['Cheese spätzle', 'Käsespätzle']);
    expect(await reader.rows('recipeVersions')).toHaveLength(2);
  });

  test('a removed file archives the recipe and bringing it back restores it', async () => {
    const { run, folder, original, write, reader } = await setUp();
    await run();
    await rm(path.join(folder, 'recipes/kaesespaetzle.yaml'));
    expect(await run()).toMatchObject({ archived: 1 });
    expect((await reader.rows('recipes'))[0]!.archivedAt).not.toBeNull();
    expect(await run()).toMatchObject({ archived: 0 });

    await write('kaesespaetzle', original);
    expect(await run()).toMatchObject({ updated: 1 });
    const [recipe] = await reader.rows('recipes');
    expect(recipe!.archivedAt).toBeNull();
    expect(await reader.rows('recipeVersions')).toHaveLength(1);
  });

  test('a broken file is reported and leaves its recipe as it was', async () => {
    const { run, original, write, reader } = await setUp();
    await run();
    const broken = structuredClone(original);
    delete broken.texts.en!.steps.bake;
    await write('kaesespaetzle', broken);
    const result = await run();
    expect(result).toEqual({ created: 0, updated: 0, archived: 0, problems: 1 });
    expect((await reader.rows('recipes'))[0]!.archivedAt).toBeNull();
  });

  test('pictures become the gallery, the first one the cover', async () => {
    const { server, folder, run, reader } = await setUp();
    await mkdir(path.join(folder, 'images/kaesespaetzle'), { recursive: true });
    for (const [name, color] of [
      ['1.jpg', '#c08040'],
      ['2.png', '#406080'],
    ] as const) {
      const image = await sharp({
        create: { width: 64, height: 48, channels: 3, background: color },
      })
        .toFormat(name.endsWith('png') ? 'png' : 'jpeg')
        .toBuffer();
      await writeFile(path.join(folder, 'images/kaesespaetzle', name), image);
    }
    await run();
    const media = await reader.rows('media');
    const gallery = (await reader.rows('recipeMedia')).sort((a, b) => a.sortOrder - b.sortOrder);
    expect(media).toHaveLength(2);
    expect(media.every((row) => row.uploadedAt !== null && row.width === 64)).toBe(true);
    expect((await reader.rows('recipes'))[0]!.coverMediaId).toBe(gallery[0]!.mediaId);
    const file = await server.app.request(`/api/media/${gallery[0]!.mediaId}/320`, {
      headers: { Authorization: `Bearer ${reader.accessToken}` },
    });
    expect(file.status).toBe(200);

    await rm(path.join(folder, 'images/kaesespaetzle/2.png'));
    await run();
    const shown = (await reader.rows('recipeMedia')).filter((row) => row.deletedAt === null);
    expect(shown).toHaveLength(1);
  });

  test('a folder without collection.yaml is skipped, the others are read', async () => {
    const server = await createTestServer();
    const storage = new DiskStorage(server.mediaRoot);
    const empty = await mkdtemp(path.join(tmpdir(), 'kirja-collection-'));
    folders.push(empty);
    const { folder } = await collectionFolder();
    await importCollections(server.db, storage, [empty, path.join(empty, 'missing'), folder]);
    const reader = await server.signUp('Reader');
    expect(await reader.rows('recipes')).toHaveLength(1);
  });
});

describe('the collection of this repository', () => {
  test('is valid', async () => {
    const source = await readCollection(repository);
    expect(source.problems).toEqual([]);
    expect(source.key).toBe('kirja');
    const files = await readdir(path.join(repository, 'recipes'));
    expect(source.recipes).toHaveLength(files.length);
  });
});
