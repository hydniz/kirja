import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { Entities, EntityKey, NewRow, Row } from '@kirja/contracts';
import {
  builtInCategories,
  diffContent,
  type CollectionRecipe,
  type CollectionVariant,
  type RecipeContent,
} from '@kirja/core';
import { and, eq, isNull, type SQL } from 'drizzle-orm';
import type { Db, Tx } from '../db/database';
import { tableFor } from '../db/entity-tables';
import {
  collectionFiles,
  libraries,
  mediaFiles,
  menus,
  recipeCategories,
  recipeMedia,
  recipeTranslations,
  recipeVariants,
  recipeVersions,
  variantTranslations,
} from '../db/schema';
import { newId } from '../ids';
import { logEvent } from '../log';
import { noteProblem } from '../problems';
import { processImage } from '../media/images';
import type { MediaStorage } from '../media/storage';
import { createRow, updateRow } from '../sync/store';
import { readCollection, type CollectionSource, type RecipeSource } from './files';

export interface ImportResult {
  created: number;
  updated: number;
  archived: number;
  problems: number;
}

type Version = Row<Entities['recipeVersions']>;
type TranslationOrigin = Row<Entities['recipeTranslations']>['origin'];

/** Synced tables are typed loosely, this gives their rows the type of the model. */
async function rowsOf<K extends EntityKey>(tx: Tx, key: K, where: SQL | undefined) {
  const table = tableFor(key);
  return (await tx.select().from(table).where(where)) as unknown as Row<Entities[K]>[];
}

const categoryIds = new Map(builtInCategories.map((category) => [category.key, category.id]));

/** Reads every folder and brings its library up to date. A broken folder never stops the server. */
export async function importCollections(
  db: Db,
  storage: MediaStorage,
  folders: readonly string[],
): Promise<void> {
  for (const folder of folders) {
    try {
      const source = await readCollection(folder);
      for (const problem of source.problems) {
        noteProblem('collection');
        logEvent('collection_problem', { ...problem });
      }
      if (!source.key) continue;
      const result = await importCollection(db, storage, source);
      logEvent('collection_imported', { collection: source.key, ...result });
    } catch (error) {
      noteProblem('collection');
      logEvent('collection_failed', { reason: (error as Error).message });
    }
  }
}

export async function importCollection(
  db: Db,
  storage: MediaStorage,
  source: CollectionSource,
): Promise<ImportResult> {
  const result: ImportResult = {
    created: 0,
    updated: 0,
    archived: 0,
    problems: source.problems.length,
  };
  const libraryId = await ensureLibrary(db, source);
  const known = new Map(
    (
      await db.select().from(collectionFiles).where(eq(collectionFiles.collectionKey, source.key))
    ).map((row) => [row.slug, row]),
  );

  for (const recipe of source.recipes) {
    const row = known.get(recipe.slug);
    if (row?.hash === recipe.hash && row.imageHash === recipe.imageHash) continue;
    // Images are encoded before the transaction, that takes a while.
    const pictures = row?.imageHash === recipe.imageHash ? null : await encode(storage, recipe);
    await db.transaction(async (tx) => {
      const variantIds = row
        ? await updateRecipe(tx, row.recipeId, row.variantIds, recipe, libraryId)
        : await createRecipe(tx, recipe, libraryId);
      const recipeId = row?.recipeId ?? variantIds.recipeId!;
      delete variantIds.recipeId;
      if (pictures) await replacePictures(tx, recipeId, pictures);
      const values = {
        collectionKey: source.key,
        slug: recipe.slug,
        hash: recipe.hash,
        imageHash: recipe.imageHash,
        recipeId,
        variantIds,
      };
      await tx
        .insert(collectionFiles)
        .values(values)
        .onConflictDoUpdate({
          target: [collectionFiles.collectionKey, collectionFiles.slug],
          set: values,
        });
    });
    if (row) result.updated += 1;
    else result.created += 1;
  }

  const present = new Set(source.recipes.map((recipe) => recipe.slug));
  for (const row of known.values()) {
    if (present.has(row.slug) || source.skipped.has(row.slug) || row.hash === null) continue;
    await db.transaction(async (tx) => {
      await updateRow(tx, 'recipes', row.recipeId, { archivedAt: Date.now() });
      await tx
        .update(collectionFiles)
        .set({ hash: null })
        .where(
          and(
            eq(collectionFiles.collectionKey, row.collectionKey),
            eq(collectionFiles.slug, row.slug),
          ),
        );
    });
    result.archived += 1;
  }
  await importMenus(db, source);
  return result;
}

/** Menus have no history: they are brought up to date in place and go when their file does. */
async function importMenus(db: Db, source: CollectionSource): Promise<void> {
  await db.transaction(async (tx) => {
    const files = new Map(
      (
        await tx.select().from(collectionFiles).where(eq(collectionFiles.collectionKey, source.key))
      ).map((row) => [row.slug, row]),
    );
    const rows = await rowsOf(
      tx,
      'menus',
      and(eq(menus.collectionKey, source.key), isNull(menus.deletedAt)),
    );
    const old = new Map(rows.map((row) => [row.slug, row]));
    for (const { slug, menu } of source.menus) {
      const courses = menu.courses.flatMap(({ recipe, variant }) => {
        const file = files.get(recipe);
        return file
          ? [{ recipeId: file.recipeId, variantId: (variant && file.variantIds[variant]) ?? null }]
          : [];
      });
      const values = {
        texts: Object.fromEntries(
          Object.entries(menu.texts).map(([language, { title, description = '' }]) => [
            language,
            { title, description },
          ]),
        ),
        serveAt: menu.serve_at,
        servings: menu.servings,
        courses,
      };
      const row = old.get(slug);
      old.delete(slug);
      if (!row) {
        const base = { householdId: null, collectionKey: source.key, slug };
        await createRow(tx, 'menus', { ...base, ...values });
      } else if (
        (Object.keys(values) as (keyof typeof values)[]).some((key) => !same(row[key], values[key]))
      ) {
        await updateRow(tx, 'menus', row.id, values);
      }
    }
    for (const row of old.values()) {
      await updateRow(tx, 'menus', row.id, { deletedAt: Date.now() });
    }
  });
}

async function ensureLibrary(db: Db, source: CollectionSource): Promise<string> {
  return db.transaction(async (tx) => {
    const [library] = await rowsOf(
      tx,
      'libraries',
      and(
        eq(libraries.kind, 'collection'),
        eq(libraries.collectionKey, source.key),
        isNull(libraries.deletedAt),
      ),
    );
    if (library) {
      if (library.name !== source.name || library.archivedAt !== null) {
        await updateRow(tx, 'libraries', library.id, { name: source.name, archivedAt: null });
      }
      return library.id;
    }
    const created = await createRow(tx, 'libraries', {
      name: source.name,
      description: '',
      sortOrder: 0,
      kind: 'collection',
      ownerUserId: null,
      householdId: null,
      collectionKey: source.key,
      archivedAt: null,
    });
    return created.id;
  });
}

const translationOrigin = (recipe: CollectionRecipe): TranslationOrigin =>
  recipe.origin === 'community' ? 'community' : recipe.origin === 'ai' ? 'ai' : 'ai_edited';

function recipeFields(recipe: CollectionRecipe, libraryId: string, defaultVariantId: string) {
  return {
    libraryId,
    titleCache: recipe.variants[0]!.content.title,
    originalLanguage: recipe.originalLanguage,
    tags: recipe.tags,
    origin: recipe.origin,
    aiModel: recipe.aiModel,
    aiTask: null,
    authors: recipe.authors,
    defaultVariantId,
    collectionSlug: recipe.slug,
    sourceName: null,
    archivedAt: null,
  };
}

function variantFields(variant: CollectionVariant, language: string, sortOrder: number) {
  return {
    name: variant.names[language]!.name,
    description: variant.names[language]!.description,
    dietTags: variant.dietTags,
    excludedIngredients: variant.excludedIngredients,
    sortOrder,
  };
}

async function createRecipe(
  tx: Tx,
  source: RecipeSource,
  libraryId: string,
): Promise<Record<string, string>> {
  const { recipe } = source;
  const recipeId = newId();
  const variantIds = Object.fromEntries(recipe.variants.map((v) => [v.key, newId()]));
  const mainVariantId = variantIds[recipe.variants[0]!.key]!;
  await createRow(tx, 'recipes', {
    id: recipeId,
    ...recipeFields(recipe, libraryId, mainVariantId),
    createdByUserId: null,
    coverMediaId: null,
    forkedFromRecipeId: null,
    forkedFromVersionId: null,
  });
  let mainVersionId: string | null = null;
  for (const [index, variant] of recipe.variants.entries()) {
    const variantId = variantIds[variant.key]!;
    await createRow(tx, 'recipeVariants', {
      id: variantId,
      recipeId,
      ...variantFields(variant, recipe.originalLanguage, index),
      forkedFromVersionId: index === 0 ? null : mainVersionId,
      bestVersionId: null,
    });
    await saveVariantTranslations(tx, recipe, recipeId, variantId, variant);
    const versionId = await addVersion(tx, recipe, recipeId, variantId, variant, null);
    mainVersionId ??= versionId;
  }
  await setCategories(tx, recipeId, recipe.categoryKeys);
  return { ...variantIds, recipeId };
}

async function updateRecipe(
  tx: Tx,
  recipeId: string,
  oldIds: Record<string, string>,
  source: RecipeSource,
  libraryId: string,
): Promise<Record<string, string>> {
  const { recipe } = source;
  const existing = await rowsOf(
    tx,
    'recipeVariants',
    and(eq(recipeVariants.recipeId, recipeId), isNull(recipeVariants.deletedAt)),
  );
  const versions = (
    await rowsOf(
      tx,
      'recipeVersions',
      and(eq(recipeVersions.recipeId, recipeId), isNull(recipeVersions.deletedAt)),
    )
  ).sort((a, b) => a.number - b.number);
  const rows = new Map(existing.map((variant) => [variant.id, variant]));
  const variantIds: Record<string, string> = {};
  let mainVersionId: string | null = null;

  for (const [index, variant] of recipe.variants.entries()) {
    const oldId = oldIds[variant.key];
    const row = oldId ? rows.get(oldId) : undefined;
    const fields = variantFields(variant, recipe.originalLanguage, index);
    if (!row) {
      const variantId = newId();
      variantIds[variant.key] = variantId;
      await createRow(tx, 'recipeVariants', {
        id: variantId,
        recipeId,
        ...fields,
        forkedFromVersionId: index === 0 ? null : mainVersionId,
        bestVersionId: null,
      });
      await saveVariantTranslations(tx, recipe, recipeId, variantId, variant);
      const versionId = await addVersion(tx, recipe, recipeId, variantId, variant, null);
      mainVersionId ??= versionId;
      continue;
    }
    variantIds[variant.key] = row.id;
    rows.delete(row.id);
    const changed = (Object.keys(fields) as (keyof typeof fields)[]).some(
      (key) => !same(row[key], fields[key]),
    );
    if (changed) await updateRow(tx, 'recipeVariants', row.id, fields);
    await saveVariantTranslations(tx, recipe, recipeId, row.id, variant);

    const latest = versions.filter((version) => version.variantId === row.id).at(-1) ?? null;
    const translations = latest
      ? await rowsOf(
          tx,
          'recipeTranslations',
          and(eq(recipeTranslations.versionId, latest.id), isNull(recipeTranslations.deletedAt)),
        )
      : [];
    const unchanged =
      latest !== null &&
      sameContent(latest, variant.content) &&
      sameTranslations(translations, variant);
    const versionId = unchanged
      ? latest.id
      : await addVersion(tx, recipe, recipeId, row.id, variant, latest);
    mainVersionId ??= versionId;
  }

  for (const gone of rows.values()) {
    await updateRow(tx, 'recipeVariants', gone.id, { deletedAt: Date.now() });
  }
  await updateRow(tx, 'recipes', recipeId, {
    ...recipeFields(recipe, libraryId, variantIds[recipe.variants[0]!.key]!),
  });
  await setCategories(tx, recipeId, recipe.categoryKeys);
  return variantIds;
}

/** Postgres stores JSON with its keys in its own order, so compare with sorted keys. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, inner: unknown) =>
    inner && typeof inner === 'object' && !Array.isArray(inner)
      ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b)))
      : inner,
  );
const same = (a: unknown, b: unknown) => canonical(a ?? null) === canonical(b ?? null);

const contentKeys = [
  'language',
  'title',
  'description',
  'servings',
  'yieldText',
  'difficulty',
  'times',
  'pan',
  'ingredientGroups',
  'steps',
  'notes',
] as const satisfies readonly (keyof RecipeContent)[];

const sameContent = (version: Version, content: RecipeContent) =>
  contentKeys.every((key) => same(version[key], content[key]));

function sameTranslations(
  rows: readonly Row<Entities['recipeTranslations']>[],
  variant: CollectionVariant,
): boolean {
  const languages = Object.keys(variant.translations);
  if (rows.length !== languages.length) return false;
  return languages.every((language) => {
    const row = rows.find((candidate) => candidate.language === language);
    const texts = variant.translations[language]!;
    return (
      row !== undefined &&
      (Object.keys(texts) as (keyof typeof texts)[]).every((key) => same(row[key], texts[key]))
    );
  });
}

/** A new version on top of the latest one, with its translations. */
async function addVersion(
  tx: Tx,
  recipe: CollectionRecipe,
  recipeId: string,
  variantId: string,
  variant: CollectionVariant,
  latest: Version | null,
): Promise<string> {
  const version = await createRow(tx, 'recipeVersions', {
    recipeId,
    variantId,
    parentVersionId: latest?.id ?? null,
    number: (latest?.number ?? 0) + 1,
    isMinor: false,
    ...variant.content,
    source: { kind: 'collection', url: recipe.url, mediaIds: [], attribution: recipe.attribution },
    origin: recipe.origin,
    aiModel: recipe.aiModel,
    aiTask: null,
    changeSummary: latest ? diffContent(latest, variant.content) : [],
    changeNote: null,
    createdFromSessionId: null,
    createdByUserId: null,
  });
  for (const [language, texts] of Object.entries(variant.translations)) {
    await createRow(tx, 'recipeTranslations', {
      recipeId,
      versionId: version.id,
      language,
      ...texts,
      origin: translationOrigin(recipe),
      aiModel: recipe.aiModel,
      translatedFromLanguage: recipe.originalLanguage,
      createdByUserId: null,
    });
  }
  return version.id;
}

async function saveVariantTranslations(
  tx: Tx,
  recipe: CollectionRecipe,
  recipeId: string,
  variantId: string,
  variant: CollectionVariant,
) {
  const rows = await rowsOf(
    tx,
    'variantTranslations',
    and(eq(variantTranslations.variantId, variantId), isNull(variantTranslations.deletedAt)),
  );
  for (const [language, names] of Object.entries(variant.names)) {
    if (language === recipe.originalLanguage) continue;
    const row = rows.find((candidate) => candidate.language === language);
    if (!row) {
      await createRow(tx, 'variantTranslations', {
        recipeId,
        variantId,
        language,
        ...names,
        origin: translationOrigin(recipe),
      });
    } else if (row.name !== names.name || row.description !== names.description) {
      await updateRow(tx, 'variantTranslations', row.id, names);
    }
  }
  for (const row of rows) {
    if (!variant.names[row.language] || row.language === recipe.originalLanguage) {
      await updateRow(tx, 'variantTranslations', row.id, { deletedAt: Date.now() });
    }
  }
}

async function setCategories(tx: Tx, recipeId: string, keys: readonly string[]) {
  const wanted = new Set(keys.map((key) => categoryIds.get(key)!));
  const rows = await rowsOf(
    tx,
    'recipeCategories',
    and(eq(recipeCategories.recipeId, recipeId), isNull(recipeCategories.deletedAt)),
  );
  for (const row of rows) {
    if (wanted.has(row.categoryId)) wanted.delete(row.categoryId);
    else await updateRow(tx, 'recipeCategories', row.id, { deletedAt: Date.now() });
  }
  for (const categoryId of wanted) {
    await createRow(tx, 'recipeCategories', { recipeId, categoryId });
  }
}

interface EncodedPicture {
  fileKey: string;
  details: Pick<NewRow<Entities['media']>, 'width' | 'height' | 'blurhash'>;
}

async function encode(storage: MediaStorage, source: RecipeSource): Promise<EncodedPicture[]> {
  const pictures: EncodedPicture[] = [];
  for (const image of source.images) {
    const { files, ...details } = await processImage(new Uint8Array(await readFile(image)));
    const fileKey = randomBytes(16).toString('hex');
    await Promise.all(files.map((file) => storage.put(fileKey, file.name, file.data)));
    pictures.push({ fileKey, details });
  }
  return pictures;
}

/**
 * Old pictures go, the new ones take their place in the order of their file names. The old files
 * stay in the storage, copies in other libraries still show them.
 */
async function replacePictures(tx: Tx, recipeId: string, pictures: readonly EncodedPicture[]) {
  const old = await rowsOf(
    tx,
    'recipeMedia',
    and(eq(recipeMedia.recipeId, recipeId), isNull(recipeMedia.deletedAt)),
  );
  const now = Date.now();
  for (const row of old) {
    await updateRow(tx, 'recipeMedia', row.id, { deletedAt: now });
    await updateRow(tx, 'media', row.mediaId, { deletedAt: now });
  }
  let cover: string | null = null;
  for (const [sortOrder, picture] of pictures.entries()) {
    const file = await createRow(tx, 'media', {
      ownerUserId: null,
      recipeId,
      kind: 'photo',
      ...picture.details,
      takenAt: null,
      uploadedAt: now,
      copiedFromMediaId: null,
    });
    await tx.insert(mediaFiles).values({ mediaId: file.id, fileKey: picture.fileKey });
    await createRow(tx, 'recipeMedia', {
      recipeId,
      mediaId: file.id,
      sortOrder,
      role: 'gallery',
      caption: null,
      variantId: null,
      versionId: null,
    });
    cover ??= file.id;
  }
  await updateRow(tx, 'recipes', recipeId, { coverMediaId: cover });
}
