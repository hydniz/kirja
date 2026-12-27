import type {
  DietTag,
  Entities,
  IngredientGroup,
  IngredientLine,
  NewRow,
  Origin,
  Recipe,
  RecipeVariant,
  RecipeTranslation,
  RecipeVersion,
  Source,
} from '@kirja/contracts';
import {
  applyTranslation,
  baseIndex,
  type baseIngredients,
  carryTranslation,
  diffContent,
  IngredientIndex,
  isMoreExact,
  type RecipeContent,
  shownVersion,
  splitTranslatedEdit,
  textLanguage,
  textsOf,
  type TranslatedTexts,
} from '@kirja/core';
import { and, asc, desc, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import type { LocalDatabase, Orm, Writer } from '@/data/database';
import { localMedia } from '@/data/schema';
import { tables } from '@/data/tables';

/** Everything that changes recipes. Screens call these and show the result through live queries. */

export interface Author {
  userId: string;
  /** Its ingredient catalog learns new ingredients. */
  householdId: string | null;
}

export interface NewRecipe {
  libraryId: string;
  content: RecipeContent;
  tags: string[];
  sourceName: string | null;
  categoryIds: string[];
  /** Photos that were added while writing, the first one becomes the cover. */
  photoIds: string[];
  origin: Origin;
  source: Source;
  /** Model and task, when AI read or wrote the recipe. */
  ai?: { model: string; task: string } | null;
}

export const manualSource: Source = { kind: 'manual', url: null, mediaIds: [], attribution: null };
/** The first branch of a recipe needs no translation, the app shows its own word for it. */
export const FIRST_VARIANT = 'Original';

const { recipes, recipeVariants, recipeVersions, recipeTranslations, variantTranslations } = tables;
const { recipeCategories, recipeMedia, media, ingredients, libraries } = tables;

export const contentOf = (version: RecipeContent): RecipeContent => ({
  language: version.language,
  title: version.title,
  description: version.description,
  servings: version.servings,
  yieldText: version.yieldText,
  difficulty: version.difficulty,
  times: version.times,
  pan: version.pan,
  ingredientGroups: version.ingredientGroups,
  steps: version.steps,
  notes: version.notes,
});

export function createRecipe(db: LocalDatabase, author: Author, input: NewRecipe) {
  return db.write(async (tx) => {
    const { content, libraryId, tags, photoIds } = input;
    const ai = {
      origin: input.origin,
      aiModel: input.ai?.model ?? null,
      aiTask: input.ai?.task ?? null,
    };
    const recipe = await tx.insert('recipes', {
      libraryId,
      createdByUserId: author.userId,
      titleCache: content.title,
      originalLanguage: content.language,
      coverMediaId: null,
      tags,
      ...ai,
      authors: [],
      forkedFromRecipeId: null,
      forkedFromVersionId: null,
      defaultVariantId: null,
      collectionSlug: null,
      sourceName: input.sourceName,
      archivedAt: null,
    });
    const variant = await tx.insert('recipeVariants', {
      recipeId: recipe.id,
      name: FIRST_VARIANT,
      description: '',
      dietTags: [],
      excludedIngredients: [],
      forkedFromVersionId: null,
      bestVersionId: null,
      sortOrder: 0,
    });
    const version = await tx.insert('recipeVersions', {
      ...(await withCatalog(tx, author, content)),
      recipeId: recipe.id,
      variantId: variant.id,
      parentVersionId: null,
      number: 1,
      isMinor: false,
      source: input.source,
      ...ai,
      changeSummary: [],
      changeNote: null,
      createdFromSessionId: null,
      createdByUserId: author.userId,
    });
    await setCategories(tx, recipe.id, input.categoryIds);
    await attachPhotos(tx, recipe.id, photoIds);
    await claimStepPhotos(tx, recipe.id, content);
    await tx.update('recipes', recipe.id, {
      defaultVariantId: variant.id,
      coverMediaId: photoIds[0] ?? null,
    });
    return { recipeId: recipe.id, variantId: variant.id, versionId: version.id };
  });
}

export interface NewVersion {
  content: RecipeContent;
  isMinor: boolean;
  changeNote: string | null;
  createdFromSessionId?: string;
  /** Set when the changes were drafted by AI and accepted as they were. */
  ai?: { model: string; task: string } | null;
}

/** Adds a version to the variant of `baseId`. Returns null if nothing is different. */
export function saveVersion(
  db: LocalDatabase,
  author: Author,
  baseId: string,
  input: NewVersion,
): Promise<string | null> {
  return db.write(async (tx) => {
    const base = await one<RecipeVersion>(tx.orm, recipeVersions, baseId);
    const content = await withCatalog(tx, author, input.content);
    const changeSummary = diffContent(await contentIn(tx.orm, base, content.language), content);
    if (changeSummary.length === 0 && same(contentOf(base), content)) return null;
    const variant = await one<RecipeVariant>(tx.orm, recipeVariants, base.variantId);
    const recipe = await one<Recipe>(tx.orm, recipes, base.recipeId);
    const version = await tx.insert('recipeVersions', {
      ...content,
      recipeId: base.recipeId,
      variantId: base.variantId,
      parentVersionId: base.id,
      number: (await highestNumber(tx.orm, base.variantId)) + 1,
      isMinor: input.isMinor,
      source: base.source,
      ...(input.ai
        ? { origin: 'ai' as const, aiModel: input.ai.model, aiTask: input.ai.task }
        : editedOrigin(base)),
      changeSummary,
      changeNote: input.changeNote,
      createdFromSessionId: input.createdFromSessionId ?? null,
      createdByUserId: author.userId,
    });
    await claimStepPhotos(tx, base.recipeId, content);
    await carryTranslations(tx, author, base, version);
    // A corrected typo belongs to the pinned version, other changes have to prove themselves.
    if (input.isMinor && variant.bestVersionId === base.id) {
      await tx.update('recipeVariants', variant.id, { bestVersionId: version.id });
    }
    const origin = editedOrigin(recipe);
    if (origin.origin !== recipe.origin) await tx.update('recipes', recipe.id, origin);
    if (content.language !== recipe.originalLanguage && variant.id === recipe.defaultVariantId) {
      await tx.update('recipes', recipe.id, { originalLanguage: content.language });
    }
    await refreshTitle(tx, base.recipeId);
    return version.id;
  });
}

/** Text a person changed is no longer plain AI output. The label never disappears. */
function editedOrigin({ origin, aiModel, aiTask }: Pick<Recipe, 'origin' | 'aiModel' | 'aiTask'>) {
  return { origin: origin === 'ai' ? ('ai_edited' as const) : origin, aiModel, aiTask };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A version as it reads in `language`, so that a change of language is not a change of every line. */
async function contentIn(orm: Orm, version: RecipeVersion, language: string) {
  if (version.language === language) return contentOf(version);
  const [translation] = await orm
    .select()
    .from(recipeTranslations)
    .where(
      and(
        eq(recipeTranslations.versionId, version.id),
        eq(recipeTranslations.language, language),
        isNull(recipeTranslations.deletedAt),
      ),
    );
  return translation ? applyTranslation(contentOf(version), translation) : contentOf(version);
}

async function carryTranslations(
  tx: Writer,
  author: Author,
  before: RecipeVersion,
  after: RecipeVersion,
): Promise<void> {
  const existing = await tx.orm
    .select()
    .from(recipeTranslations)
    .where(and(eq(recipeTranslations.versionId, before.id), isNull(recipeTranslations.deletedAt)));
  const inNewLanguage = existing.find((row) => row.language === after.language);
  const source = inNewLanguage
    ? applyTranslation(contentOf(before), inNewLanguage)
    : contentOf(before);
  const carried = existing
    .filter((row) => row.language !== after.language)
    .map(({ language, origin, aiModel, translatedFromLanguage, ...texts }) => ({
      ...carryTranslation(source, contentOf(after), texts),
      language,
      origin,
      aiModel,
      translatedFromLanguage,
    }));
  if (before.language !== after.language) {
    // The recipe is now written in another language, the old original becomes a translation.
    carried.push({
      ...carryTranslation(source, contentOf(after), textsOf(contentOf(before))),
      language: before.language,
      origin: 'user',
      aiModel: null,
      translatedFromLanguage: after.language,
    });
  }
  for (const texts of carried) {
    await tx.insert('recipeTranslations', {
      ...texts,
      recipeId: after.recipeId,
      versionId: after.id,
      createdByUserId: author.userId,
    });
  }
}

async function highestNumber(orm: Orm, variantId: string): Promise<number> {
  const rows = await orm
    .select({ number: recipeVersions.number })
    .from(recipeVersions)
    .where(eq(recipeVersions.variantId, variantId));
  return Math.max(0, ...rows.map((row) => row.number));
}

/** Lists show the title of the version people see first. */
async function refreshTitle(tx: Writer, recipeId: string): Promise<void> {
  const recipe = await one<Recipe>(tx.orm, recipes, recipeId);
  if (!recipe.defaultVariantId) return;
  const variant = await one<RecipeVariant>(tx.orm, recipeVariants, recipe.defaultVariantId);
  const versions = await tx.orm
    .select({
      id: recipeVersions.id,
      variantId: recipeVersions.variantId,
      number: recipeVersions.number,
      title: recipeVersions.title,
    })
    .from(recipeVersions)
    .where(and(eq(recipeVersions.variantId, variant.id), isNull(recipeVersions.deletedAt)));
  const title = shownVersion(variant, versions)?.title;
  if (title && title !== recipe.titleCache) {
    await tx.update('recipes', recipeId, { titleCache: title });
  }
}

export function setBestVersion(db: LocalDatabase, variant: RecipeVariant, versionId: string) {
  return db.write(async (tx) => {
    await tx.update('recipeVariants', variant.id, { bestVersionId: versionId });
    await refreshTitle(tx, variant.recipeId);
  });
}

export interface NewVariant {
  name: string;
  description: string;
  dietTags: DietTag[];
  excludedIngredients: string[];
  /** Content that differs from the version it branches off, drafted by AI. */
  drafted?: { content: RecipeContent; model: string; task: string };
}

/** Starts a branch with the content of an existing version. */
export function createVariant(
  db: LocalDatabase,
  author: Author,
  baseId: string,
  input: NewVariant,
): Promise<{ variantId: string; versionId: string }> {
  return db.write(async (tx) => {
    const base = await one<RecipeVersion>(tx.orm, recipeVersions, baseId);
    const siblings = await tx.orm
      .select({ sortOrder: recipeVariants.sortOrder })
      .from(recipeVariants)
      .where(eq(recipeVariants.recipeId, base.recipeId));
    const { drafted, ...fields } = input;
    const variant = await tx.insert('recipeVariants', {
      ...fields,
      recipeId: base.recipeId,
      forkedFromVersionId: base.id,
      bestVersionId: null,
      sortOrder: Math.max(0, ...siblings.map((row) => row.sortOrder)) + 1,
    });
    const content = drafted ? await withCatalog(tx, author, drafted.content) : contentOf(base);
    const version = await tx.insert('recipeVersions', {
      ...content,
      recipeId: base.recipeId,
      variantId: variant.id,
      parentVersionId: base.id,
      number: 1,
      isMinor: false,
      source: base.source,
      origin: drafted ? 'ai' : base.origin,
      aiModel: drafted ? drafted.model : base.aiModel,
      aiTask: drafted ? drafted.task : base.aiTask,
      changeSummary: drafted
        ? diffContent(await contentIn(tx.orm, base, content.language), content)
        : [],
      changeNote: null,
      createdFromSessionId: null,
      createdByUserId: author.userId,
    });
    await carryTranslations(tx, author, base, version);
    return { variantId: variant.id, versionId: version.id };
  });
}

/** Removes a variant with its versions. The variant shown first has to stay. */
export function deleteVariant(db: LocalDatabase, variant: RecipeVariant) {
  return db.write(async (tx) => {
    const recipe = await one<Recipe>(tx.orm, recipes, variant.recipeId);
    if (recipe.defaultVariantId === variant.id) return;
    await tx.remove('recipeVariants', variant.id);
  });
}

export function setDefaultVariant(db: LocalDatabase, variant: RecipeVariant) {
  return db.write(async (tx) => {
    await tx.update('recipes', variant.recipeId, { defaultVariantId: variant.id });
    await refreshTitle(tx, variant.recipeId);
  });
}

export function saveTranslation(
  db: LocalDatabase,
  author: Author,
  version: RecipeVersion,
  language: string,
  texts: TranslatedTexts,
  /** Set when AI filled in texts, `edited` when the person changed them afterwards. */
  ai?: { model: string | null; edited: boolean },
) {
  return db.write(async (tx) => {
    const [existing] = await tx.orm
      .select()
      .from(recipeTranslations)
      .where(
        and(
          eq(recipeTranslations.versionId, version.id),
          eq(recipeTranslations.language, language),
          isNull(recipeTranslations.deletedAt),
        ),
      );
    if (existing) {
      const origin = ai
        ? existing.origin === 'user' || ai.edited
          ? 'ai_edited'
          : 'ai'
        : existing.origin === 'ai'
          ? 'ai_edited'
          : existing.origin;
      await tx.update('recipeTranslations', existing.id, {
        ...texts,
        origin,
        ...(ai ? { aiModel: ai.model } : {}),
      });
      return;
    }
    await tx.insert('recipeTranslations', {
      ...texts,
      recipeId: version.recipeId,
      versionId: version.id,
      language,
      origin: ai ? (ai.edited ? 'ai_edited' : 'ai') : 'user',
      aiModel: ai?.model ?? null,
      translatedFromLanguage: version.language,
      createdByUserId: author.userId,
    });
  });
}

/** A version with its translation into `language`, null when there is none. */
export async function loadVersion(db: LocalDatabase, versionId: string, language: string | null) {
  const version = await one<RecipeVersion>(db.orm, recipeVersions, versionId);
  const [translation] = language
    ? await db.orm
        .select()
        .from(recipeTranslations)
        .where(
          and(
            eq(recipeTranslations.versionId, versionId),
            eq(recipeTranslations.language, language),
            isNull(recipeTranslations.deletedAt),
          ),
        )
    : [];
  return { version, translation: (translation as RecipeTranslation | undefined) ?? null };
}

/**
 * Saves a recipe that was edited in a translation without making that the original language.
 * Returns the version the translation now belongs to.
 */
export async function saveTranslatedEdit(
  db: LocalDatabase,
  author: Author,
  base: RecipeVersion,
  translation: RecipeTranslation,
  input: NewVersion,
): Promise<string> {
  const { content, texts } = splitTranslatedEdit(contentOf(base), translation, input.content);
  const versionId = (await saveVersion(db, author, base.id, { ...input, content })) ?? base.id;
  const version = await one<RecipeVersion>(db.orm, recipeVersions, versionId);
  await saveTranslation(db, author, version, translation.language, texts);
  return versionId;
}

export function setVariantName(
  db: LocalDatabase,
  variant: RecipeVariant,
  language: string | null,
  name: string,
) {
  return db.write(async (tx) => {
    if (language === null) return tx.update('recipeVariants', variant.id, { name });
    const [existing] = await tx.orm
      .select({ id: variantTranslations.id })
      .from(variantTranslations)
      .where(
        and(
          eq(variantTranslations.variantId, variant.id),
          eq(variantTranslations.language, language),
          isNull(variantTranslations.deletedAt),
        ),
      );
    if (existing) return tx.update('variantTranslations', existing.id, { name });
    await tx.insert('variantTranslations', {
      recipeId: variant.recipeId,
      variantId: variant.id,
      language,
      name,
      description: '',
      origin: 'user',
    });
  });
}

/* Categories, tags and place of a recipe */

export async function setCategories(tx: Writer, recipeId: string, categoryIds: readonly string[]) {
  const current = await tx.orm
    .select({ id: recipeCategories.id, categoryId: recipeCategories.categoryId })
    .from(recipeCategories)
    .where(and(eq(recipeCategories.recipeId, recipeId), isNull(recipeCategories.deletedAt)));
  for (const row of current) {
    if (!categoryIds.includes(row.categoryId)) await tx.remove('recipeCategories', row.id);
  }
  for (const categoryId of new Set(categoryIds)) {
    if (current.some((row) => row.categoryId === categoryId)) continue;
    await tx.insert('recipeCategories', { recipeId, categoryId });
  }
}

/** Adds categories to those a recipe has. */
export const addCategories = (
  db: LocalDatabase,
  recipeId: string,
  categoryIds: readonly string[],
) =>
  db.write(async (tx) => {
    const current = await tx.orm
      .select({ categoryId: recipeCategories.categoryId })
      .from(recipeCategories)
      .where(and(eq(recipeCategories.recipeId, recipeId), isNull(recipeCategories.deletedAt)));
    await setCategories(tx, recipeId, [...current.map((row) => row.categoryId), ...categoryIds]);
  });

export interface RecipePlace {
  libraryId: string;
  tags: string[];
  /** Where the recipe comes from, such as a person or a book. */
  sourceName: string | null;
  categoryIds: string[];
}

export function setRecipePlace(db: LocalDatabase, recipe: Recipe, place: RecipePlace) {
  return db.write(async (tx) => {
    const { libraryId, tags, sourceName } = place;
    if (
      recipe.libraryId !== libraryId ||
      !same(recipe.tags, tags) ||
      recipe.sourceName !== sourceName
    ) {
      await tx.update('recipes', recipe.id, { libraryId, tags, sourceName });
    }
    await setCategories(tx, recipe.id, place.categoryIds);
  });
}

export function moveRecipes(db: LocalDatabase, ids: readonly string[], libraryId: string) {
  return db.write(async (tx) => {
    for (const id of ids) await tx.update('recipes', id, { libraryId });
  });
}

/** Puts recipes back to the libraries they were in before. */
export function returnRecipes(
  db: LocalDatabase,
  before: readonly { id: string; libraryId: string }[],
) {
  return db.write(async (tx) => {
    for (const { id, libraryId } of before) await tx.update('recipes', id, { libraryId });
  });
}

/** Archived recipes leave the lists and wait in the archive until they are restored. */
export function archiveRecipes(db: LocalDatabase, ids: readonly string[], archive: boolean) {
  return db.write(async (tx) => {
    const archivedAt = archive ? Date.now() : null;
    for (const id of ids) await tx.update('recipes', id, { archivedAt });
  });
}

export function deleteRecipes(db: LocalDatabase, ids: readonly string[]) {
  return db.write(async (tx) => {
    for (const id of ids) await tx.remove('recipes', id);
  });
}

/** Everything that belongs to a deleted recipe is still there, only the recipe was hidden. */
export function restoreRecipes(db: LocalDatabase, ids: readonly string[]) {
  return db.write(async (tx) => {
    for (const id of ids) await tx.update('recipes', id, { deletedAt: null });
  });
}

/** How long deleted recipes are offered to be brought back. */
export const TRASH_DAYS = 30;

export interface DeletedRecipe {
  id: string;
  title: string;
  library: string;
  deletedAt: number;
}

/** Recipes deleted lately that their reader may bring back, the last one first. */
export async function loadTrash(orm: Orm, now = Date.now()): Promise<DeletedRecipe[]> {
  const { recipes, libraries } = tables;
  const rows = await orm
    .select({
      id: recipes.id,
      title: recipes.titleCache,
      library: libraries.name,
      deletedAt: recipes.deletedAt,
    })
    .from(recipes)
    .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
    .where(
      and(
        gt(recipes.deletedAt, now - TRASH_DAYS * 24 * 60 * 60 * 1000),
        ne(libraries.kind, 'collection'),
        isNull(libraries.deletedAt),
      ),
    )
    .orderBy(desc(recipes.deletedAt));
  return rows.map((row) => ({ ...row, deletedAt: row.deletedAt! }));
}

/** Puts a recipe on the reader's own list or takes it off. */
export function saveForLater(db: LocalDatabase, userId: string, recipeId: string, saved: boolean) {
  const { bookmarks } = tables;
  return db.write(async (tx) => {
    // Two devices may both have added it while offline.
    const rows = await tx.orm
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .where(and(eq(bookmarks.recipeId, recipeId), isNull(bookmarks.deletedAt)));
    if (!saved) for (const { id } of rows) await tx.remove('bookmarks', id);
    else if (rows.length === 0) await tx.insert('bookmarks', { userId, recipeId });
  });
}

export interface Sorting {
  categoryIds: readonly string[];
  tags: readonly string[];
}

/**
 * Gives several recipes the same categories and tags, or takes some of them away. Returns what takes
 * it back.
 */
export function sortRecipes(
  db: LocalDatabase,
  ids: readonly string[],
  add: Sorting,
  remove: Sorting,
): Promise<() => Promise<void>> {
  const changed = (now: readonly string[], more: readonly string[], less: readonly string[]) => [
    ...new Set([...now, ...more].filter((item) => !less.includes(item))),
  ];
  return db.write(async (tx) => {
    const before = new Map<string, Sorting>();
    for (const id of ids) {
      const recipe = await one<Recipe>(tx.orm, recipes, id);
      const tags = changed(recipe.tags, add.tags, remove.tags);
      if (!same(tags, recipe.tags)) await tx.update('recipes', id, { tags });
      const placed = await tx.orm
        .select({ categoryId: recipeCategories.categoryId })
        .from(recipeCategories)
        .where(and(eq(recipeCategories.recipeId, id), isNull(recipeCategories.deletedAt)));
      const current = placed.map((row) => row.categoryId);
      before.set(id, { categoryIds: current, tags: recipe.tags });
      await setCategories(tx, id, changed(current, add.categoryIds, remove.categoryIds));
    }
    return () =>
      db.write(async (tx) => {
        for (const [id, { categoryIds, tags }] of before) {
          await tx.update('recipes', id, { tags: [...tags] });
          await setCategories(tx, id, categoryIds);
        }
      });
  });
}

/* Photos */

export async function attachPhotos(tx: Writer, recipeId: string, photoIds: readonly string[]) {
  const existing = await tx.orm
    .select({ sortOrder: recipeMedia.sortOrder })
    .from(recipeMedia)
    .where(and(eq(recipeMedia.recipeId, recipeId), isNull(recipeMedia.deletedAt)));
  const start = Math.max(-1, ...existing.map((row) => row.sortOrder)) + 1;
  for (const [i, mediaId] of photoIds.entries()) {
    await tx.update('media', mediaId, { recipeId });
    await tx.insert('recipeMedia', {
      recipeId,
      mediaId,
      sortOrder: start + i,
      role: 'gallery',
      caption: null,
      variantId: null,
      versionId: null,
    });
  }
}

/** Photos added to a step while writing belong to the recipe once it is saved. */
async function claimStepPhotos(tx: Writer, recipeId: string, { steps }: RecipeContent) {
  const ids = steps.flatMap((step) => step.mediaIds);
  if (ids.length === 0) return;
  const rows = await tx.orm
    .select({ id: media.id })
    .from(media)
    .where(and(inArray(media.id, ids), isNull(media.recipeId)));
  for (const { id } of rows) await tx.update('media', id, { recipeId });
}

export function addPhotos(db: LocalDatabase, recipeId: string, photoIds: readonly string[]) {
  return db.write(async (tx) => {
    await attachPhotos(tx, recipeId, photoIds);
    const recipe = await one<Recipe>(tx.orm, recipes, recipeId);
    if (!recipe.coverMediaId && photoIds[0]) {
      await tx.update('recipes', recipeId, { coverMediaId: photoIds[0] });
    }
  });
}

export function removePhoto(
  db: LocalDatabase,
  photo: { id: string; mediaId: string },
  recipe: Recipe,
) {
  return db.write(async (tx) => {
    await tx.remove('recipeMedia', photo.id);
    if (recipe.coverMediaId !== photo.mediaId) return;
    const [next] = await tx.orm
      .select({ mediaId: recipeMedia.mediaId })
      .from(recipeMedia)
      .where(
        and(
          eq(recipeMedia.recipeId, recipe.id),
          eq(recipeMedia.role, 'gallery'),
          isNull(recipeMedia.deletedAt),
        ),
      )
      .orderBy(asc(recipeMedia.sortOrder))
      .limit(1);
    await tx.update('recipes', recipe.id, { coverMediaId: next?.mediaId ?? null });
  });
}

export function orderPhotos(db: LocalDatabase, ids: readonly string[]) {
  return db.write(async (tx) => {
    for (const [sortOrder, id] of ids.entries()) await tx.update('recipeMedia', id, { sortOrder });
  });
}

/* Copies */

export interface Fork {
  recipeId: string;
  /** Id in the copy of a variant or version of the original. */
  idOf: (id: string) => string;
}

export const copyRecipe = (
  db: LocalDatabase,
  author: Author,
  recipeId: string,
  libraryId: string,
) => forkRecipe(db, author, recipeId, libraryId).then((fork) => fork.recipeId);

/**
 * Copies a recipe with its variants, translations, categories and photos into another library.
 * Copies from the collection start with what is shown there, or with `from` for its variant, while
 * other copies keep all versions. Cook logs stay with the original.
 */
export async function forkRecipe(
  db: LocalDatabase,
  author: Author,
  recipeId: string,
  libraryId: string,
  from?: string,
): Promise<Fork> {
  const ids = new Map<string, string>();
  const idOf = (id: string) => {
    const copied = ids.get(id);
    if (!copied) throw new Error('Not part of the copy');
    return copied;
  };
  const copyId = await db.write(async (tx) => {
    const recipe = await one<Recipe>(tx.orm, recipes, recipeId);
    const [library] = await tx.orm
      .select({ kind: libraries.kind })
      .from(libraries)
      .where(eq(libraries.id, recipe.libraryId));
    const oldVariants = await tx.orm
      .select()
      .from(recipeVariants)
      .where(and(eq(recipeVariants.recipeId, recipeId), isNull(recipeVariants.deletedAt)))
      .orderBy(asc(recipeVariants.sortOrder));
    let oldVersions = await tx.orm
      .select()
      .from(recipeVersions)
      .where(and(eq(recipeVersions.recipeId, recipeId), isNull(recipeVersions.deletedAt)))
      .orderBy(asc(recipeVersions.number));
    const shown = oldVariants.map(
      (variant) =>
        oldVersions.find((version) => version.id === from && version.variantId === variant.id) ??
        shownVersion(variant, oldVersions)!,
    );
    if (library?.kind === 'collection') {
      oldVersions = shown.map((version) => ({ ...version, number: 1, parentVersionId: null }));
    }
    const first = oldVariants.findIndex((variant) => variant.id === recipe.defaultVariantId);

    const renew = <T extends string | null>(id: T) => (id && (ids.get(id) ?? null)) as T;
    const newId = (id: string) => {
      const created = db.platform.newId();
      ids.set(id, created);
      return created;
    };

    const copyId = newId(recipe.id);
    await tx.insert('recipes', {
      ...withoutSync(recipe),
      id: copyId,
      libraryId,
      createdByUserId: author.userId,
      coverMediaId: null,
      forkedFromRecipeId: recipe.id,
      forkedFromVersionId: shown[first]?.id ?? null,
      defaultVariantId: null,
      collectionSlug: null,
      archivedAt: null,
    });

    const photos = await tx.orm
      .select({ photo: recipeMedia, file: media, local: localMedia })
      .from(recipeMedia)
      .innerJoin(media, eq(media.id, recipeMedia.mediaId))
      .leftJoin(localMedia, eq(localMedia.mediaId, media.id))
      .where(and(eq(recipeMedia.recipeId, recipeId), isNull(recipeMedia.deletedAt)));
    for (const { photo, file, local } of photos) {
      const mediaId = newId(file.id);
      await tx.insert('media', {
        ...withoutSync(file),
        id: mediaId,
        ownerUserId: author.userId,
        recipeId: copyId,
        uploadedAt: null,
        copiedFromMediaId: file.id,
      });
      if (local) await tx.orm.insert(localMedia).values({ ...local, mediaId });
      await tx.insert('recipeMedia', {
        ...withoutSync(photo),
        id: db.platform.newId(),
        recipeId: copyId,
        mediaId,
        variantId: null,
        versionId: null,
      });
    }
    tx.touch('local_media');

    for (const variant of oldVariants) newId(variant.id);
    for (const version of oldVersions) newId(version.id);
    for (const variant of oldVariants) {
      await tx.insert('recipeVariants', {
        ...withoutSync(variant),
        id: renew(variant.id),
        recipeId: copyId,
        forkedFromVersionId: renew(variant.forkedFromVersionId),
        bestVersionId: renew(variant.bestVersionId),
      });
    }
    for (const version of oldVersions) {
      const steps = version.steps.map((step) => ({
        ...step,
        mediaIds: step.mediaIds.flatMap((id) => ids.get(id) ?? []),
      }));
      await tx.insert('recipeVersions', {
        ...withoutSync(version),
        ...(await withCatalog(tx, author, { ...contentOf(version), steps }, true)),
        id: renew(version.id),
        recipeId: copyId,
        variantId: renew(version.variantId),
        parentVersionId: renew(version.parentVersionId),
        source: { ...version.source, mediaIds: [] },
        createdFromSessionId: null,
        createdByUserId: author.userId,
      });
    }
    const versionIds = oldVersions.map((version) => version.id);
    const translations = await tx.orm
      .select()
      .from(recipeTranslations)
      .where(
        and(
          inArray(recipeTranslations.versionId, versionIds),
          isNull(recipeTranslations.deletedAt),
        ),
      );
    for (const translation of translations) {
      await tx.insert('recipeTranslations', {
        ...withoutSync(translation),
        id: db.platform.newId(),
        recipeId: copyId,
        versionId: renew(translation.versionId),
        createdByUserId: author.userId,
      });
    }
    const names = await tx.orm
      .select()
      .from(variantTranslations)
      .where(
        and(eq(variantTranslations.recipeId, recipeId), isNull(variantTranslations.deletedAt)),
      );
    for (const name of names) {
      if (!ids.has(name.variantId)) continue;
      await tx.insert('variantTranslations', {
        ...withoutSync(name),
        id: db.platform.newId(),
        recipeId: copyId,
        variantId: renew(name.variantId),
      });
    }
    const placed = await tx.orm
      .select({ categoryId: recipeCategories.categoryId })
      .from(recipeCategories)
      .where(and(eq(recipeCategories.recipeId, recipeId), isNull(recipeCategories.deletedAt)));
    await setCategories(
      tx,
      copyId,
      placed.map((row) => row.categoryId),
    );
    // Both point to rows that did not exist when the recipe was inserted.
    await tx.update('recipes', copyId, {
      defaultVariantId: renew(recipe.defaultVariantId),
      coverMediaId: renew(recipe.coverMediaId),
    });
    return copyId;
  });
  return { recipeId: copyId, idOf };
}

type SyncFields = 'id' | 'createdAt' | 'updatedAt' | 'hlc' | 'fieldHlc' | 'deletedAt' | 'serverRev';
function withoutSync<T extends Record<SyncFields, unknown>>(row: T): Omit<T, SyncFields> {
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    hlc: _hlc,
    fieldHlc: _fieldHlc,
    deletedAt: _deletedAt,
    serverRev: _serverRev,
    ...values
  } = row;
  return values;
}

/* Ingredient catalog */

export { baseIndex };

/**
 * Links ingredient lines to the catalog of the household. Known ingredients come from the built-in
 * catalog the first time they are used, unknown ones are added by name.
 */
async function withCatalog(
  tx: Writer,
  { householdId }: Author,
  content: RecipeContent,
  relink = false,
): Promise<RecipeContent> {
  if (!householdId) return content;
  const own = await tx.orm
    .select()
    .from(ingredients)
    .where(and(eq(ingredients.householdId, householdId), isNull(ingredients.deletedAt)));
  let index = new IngredientIndex(own);
  const isOwn = new Set(own.map((entry) => entry.id));
  const link = async (line: IngredientLine): Promise<IngredientLine> => {
    if (line.ingredientId && (!relink || isOwn.has(line.ingredientId))) return line;
    const known = index.find(line.displayName);
    const base = baseIndex.find(line.displayName);
    // "Sojamilch" ends like "Milch". The built-in catalog knows better than a loose match.
    if (
      known &&
      (!base ||
        known.baseKey === base.key ||
        known.baseKey === null ||
        isMoreExact(line.displayName, known, base))
    ) {
      return { ...line, ingredientId: known.id };
    }
    const sameBase = base && own.find((entry) => entry.baseKey === base.key);
    if (sameBase) return { ...line, ingredientId: sameBase.id };
    const created = await tx.insert(
      'ingredients',
      newIngredient(householdId, line.displayName, content.language, base),
    );
    own.push(created);
    isOwn.add(created.id);
    index = new IngredientIndex(own);
    return { ...line, ingredientId: created.id };
  };
  const groups: IngredientGroup[] = [];
  for (const group of content.ingredientGroups) {
    const items: IngredientLine[] = [];
    for (const line of group.items) items.push(await link(line));
    groups.push({ ...group, items });
  }
  return { ...content, ingredientGroups: groups };
}

export function newIngredient(
  householdId: string,
  name: string,
  language: string,
  base: (typeof baseIngredients)[number] | null,
): NewRow<Entities['ingredients']> {
  if (base) {
    // The typical energy stays in the built-in catalog, nobody has entered it.
    const { key, de, en, aliases, typicalEnergy: _, ...values } = base;
    return {
      householdId,
      baseKey: key,
      names: { de, en, aliases },
      ...values,
      price: null,
      energy: null,
      staple: null,
      packages: null,
      origin: null,
    };
  }
  const isGerman = textLanguage(language) === 'de';
  return {
    householdId,
    baseKey: null,
    names: { de: isGerman ? name : null, en: isGerman ? null : name, aliases: [] },
    aisle: 'other',
    densityGPerMl: null,
    pieceWeightG: null,
    flags: [],
    perishability: 'medium',
    defaultUnit: null,
    price: null,
    energy: null,
    staple: null,
    packages: null,
    origin: null,
  };
}

async function one<T>(orm: Orm, table: { id: unknown }, id: string): Promise<T> {
  const [row] = await orm
    .select()
    .from(table as typeof recipes)
    .where(eq((table as typeof recipes).id, id));
  if (!row) throw new Error(`Row ${id} does not exist`);
  return row as T;
}
