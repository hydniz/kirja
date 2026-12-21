import path from 'node:path';
import { expect, test } from 'vitest';
import { readCollection } from '../../server/src/collection/files';
import { importCollection } from '../../server/src/collection/import';
import { DiskStorage } from '../../server/src/media/storage';
import { tables } from '@/data/tables';
import { loadRecipe, viewRecipe } from '@/features/recipes/queries';
import * as store from '@/features/recipes/store';
import { createTestServer, signUp } from './support';

test('changing a recipe of the collection works on an own copy', async () => {
  const server = await createTestServer();
  const folder = path.join(import.meta.dirname, '../../../collection');
  await importCollection(
    server.db,
    new DiskStorage(server.mediaRoot),
    await readCollection(folder),
  );
  const mia = await signUp(server, 'Mia');
  const author = { userId: mia.userId, householdId: null };
  const libraries = await mia.db.orm.select().from(tables.libraries);
  const collection = libraries.find((row) => row.kind === 'collection')!;
  const personal = libraries.find((row) => row.kind === 'personal')!;
  const [original] = (await mia.db.orm.select().from(tables.recipes)).filter(
    (row) => row.libraryId === collection.id && row.collectionSlug === 'kaesespaetzle',
  );
  const data = (await loadRecipe(mia.db.orm, original!.id))!;
  const view = viewRecipe(data, {}, ['en'])!;
  expect(view.content.title).toBe('Käsespätzle');
  expect(view.content.ingredientGroups[1]!.items[0]!.displayName).toBe('mountain cheese');

  const fork = await store.forkRecipe(mia.db, author, original!.id, personal.id, view.version.id);
  const versionId = fork.idOf(view.version.id);
  await store.saveVersion(mia.db, author, versionId, {
    content: { ...store.contentOf(view.version), servings: 2 },
    isMinor: false,
    changeNote: 'Für zwei',
  });
  await mia.settle();

  const copy = (await loadRecipe(mia.db.orm, fork.recipeId))!;
  expect(copy.recipe).toMatchObject({
    libraryId: personal.id,
    forkedFromRecipeId: original!.id,
    forkedFromVersionId: view.version.id,
    collectionSlug: null,
    // Edited by a person from here on.
    origin: 'ai_edited',
  });
  expect(copy.versions.map((version) => [version.number, version.servings]).sort()).toEqual([
    [1, 4],
    [2, 2],
  ]);
  // The English texts came along.
  const shown = viewRecipe(copy, {}, ['en'])!;
  expect(shown.content.title).toBe('Käsespätzle');
  expect(shown.content.steps[0]!.text).toMatch(/^Beat the flour/);
  // The collection is unchanged, also on the server.
  const pulled = (await loadRecipe(mia.db.orm, original!.id))!;
  expect(pulled.versions).toHaveLength(1);
});
