import type {
  Category,
  CookSession,
  IngredientFlag,
  IngredientLine,
  Library,
  Media,
  Recipe,
  RecipeMedia,
  RecipeTranslation,
  RecipeVariant,
  RecipeVersion,
  SessionMedia,
  VariantTranslation,
} from '@kirja/contracts';
import {
  applyTranslation,
  countMissing,
  flagsOf,
  ingredientLines,
  meatlessTags,
  normalize,
  pickLanguage,
  ProductCatalog,
  shownVersion,
  textLanguage,
  timeSplit,
  totalMinutes,
  type RecipeSummary,
} from '@kirja/core';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Orm } from '@/data/database';
import { tables } from '@/data/tables';
import { groupBy } from '@/lib/group-by';
import { contentOf } from './store';

const { recipes, recipeVariants, recipeVersions, recipeTranslations, variantTranslations } = tables;
const { recipeCategories, recipeMedia, media, libraries, cookSessions, tasterFeedback } = tables;
const { sessionMedia, categories } = tables;

/** Everything lists need, for all recipes of this device at once. */
export async function loadSummaries(
  orm: Orm,
  languages: readonly string[],
): Promise<RecipeSummary[]> {
  const [rows, variants, numbers, placed, cooked, verdicts, products, saved] = await Promise.all([
    orm.select().from(recipes).where(isNull(recipes.deletedAt)),
    orm
      .select({
        id: recipeVariants.id,
        recipeId: recipeVariants.recipeId,
        bestVersionId: recipeVariants.bestVersionId,
        dietTags: recipeVariants.dietTags,
      })
      .from(recipeVariants)
      .where(isNull(recipeVariants.deletedAt)),
    orm
      .select({
        id: recipeVersions.id,
        variantId: recipeVersions.variantId,
        number: recipeVersions.number,
      })
      .from(recipeVersions)
      .where(isNull(recipeVersions.deletedAt)),
    orm
      .select({ recipeId: recipeCategories.recipeId, categoryId: recipeCategories.categoryId })
      .from(recipeCategories)
      .where(isNull(recipeCategories.deletedAt)),
    orm
      .select({
        id: cookSessions.id,
        recipeId: cookSessions.recipeId,
        finishedAt: cookSessions.finishedAt,
        rating: cookSessions.ratingOverall,
      })
      .from(cookSessions)
      .where(isNull(cookSessions.deletedAt))
      .orderBy(asc(cookSessions.finishedAt)),
    orm
      .select({
        sessionId: tasterFeedback.sessionId,
        recipeId: tasterFeedback.recipeId,
        tasterId: tasterFeedback.tasterId,
        verdict: tasterFeedback.verdict,
      })
      .from(tasterFeedback)
      .where(isNull(tasterFeedback.deletedAt)),
    orm.select().from(tables.ingredients).where(isNull(tables.ingredients.deletedAt)),
    orm
      .select({ recipeId: tables.bookmarks.recipeId })
      .from(tables.bookmarks)
      .where(isNull(tables.bookmarks.deletedAt)),
  ]);
  const savedIds = new Set(saved.map((row) => row.recipeId));

  const catalog = new ProductCatalog(products, textLanguage(languages[0] ?? 'en'));
  const known = new Map<string, readonly IngredientFlag[] | null>();
  const flagsOfLine = ({ displayName, ingredientId }: IngredientLine) => {
    const key = `${ingredientId ?? ''} ${displayName}`;
    let flags = known.get(key);
    if (flags === undefined) {
      const { own, base } = catalog.lookup(displayName, ingredientId);
      const entry = own ?? base;
      flags = entry && flagsOf(displayName, entry.flags);
      known.set(key, flags);
    }
    return flags;
  };

  const variantsOf = groupBy(variants, (row) => row.recipeId);
  const numbersOf = groupBy(numbers, (row) => row.variantId);
  const shown = new Map(
    rows.flatMap((recipe) => {
      const own = variantsOf.get(recipe.id) ?? [];
      const variant = own.find((row) => row.id === recipe.defaultVariantId) ?? own[0];
      const version = variant && shownVersion(variant, numbersOf.get(variant.id) ?? []);
      return version ? [[recipe.id, version.id] as const] : [];
    }),
  );
  const versionIds = [...shown.values()];
  const [contents, translations] = await Promise.all([
    inChunks(versionIds, (ids) =>
      orm
        .select({
          id: recipeVersions.id,
          title: recipeVersions.title,
          notes: recipeVersions.notes,
          times: recipeVersions.times,
          difficulty: recipeVersions.difficulty,
          ingredientGroups: recipeVersions.ingredientGroups,
        })
        .from(recipeVersions)
        .where(inArray(recipeVersions.id, ids)),
    ),
    inChunks(versionIds, (ids) =>
      orm
        .select({
          versionId: recipeTranslations.versionId,
          language: recipeTranslations.language,
          title: recipeTranslations.title,
          notes: recipeTranslations.notes,
          ingredients: recipeTranslations.ingredients,
        })
        .from(recipeTranslations)
        .where(
          and(inArray(recipeTranslations.versionId, ids), isNull(recipeTranslations.deletedAt)),
        ),
    ),
  ]);
  // Steps are long. They only matter for the time when the waiting in them comes on top of the work.
  const mayWait = contents.filter(
    ({ times }) =>
      times.totalMin === null && times.passiveMin === null && totalMinutes(times) !== null,
  );
  const steps = await inChunks(
    mayWait.map(({ id }) => id),
    (ids) =>
      orm
        .select({ id: recipeVersions.id, steps: recipeVersions.steps })
        .from(recipeVersions)
        .where(inArray(recipeVersions.id, ids)),
  );
  const stepsOf = new Map(steps.map((row) => [row.id, row.steps]));
  const contentById = new Map(contents.map((row) => [row.id, row]));
  const translationsOf = groupBy(translations, (row) => row.versionId);
  const placedOf = groupBy(placed, (row) => row.recipeId);
  const cookedOf = groupBy(cooked, (row) => row.recipeId);
  const verdictsOf = groupBy(verdicts, (row) => row.recipeId);

  return rows.flatMap((recipe): RecipeSummary[] => {
    const content = contentById.get(shown.get(recipe.id) ?? '');
    // Versions arrive with the same sync as the recipe, but maybe with the next page.
    if (!content) return [];
    const translated = (translationsOf.get(content.id) ?? []).filter((row) => row.title !== '');
    const language = pickLanguage(
      recipe.originalLanguage,
      translated.map((row) => row.language),
      languages,
    );
    const texts = translated.find((row) => row.language === language);
    const lines = ingredientLines(content);
    const names = [
      ...lines.map((line) => line.displayName),
      ...translated.flatMap((row) =>
        Object.values(row.ingredients).map((item) => item.displayName),
      ),
    ].map(normalize);
    const own = variantsOf.get(recipe.id) ?? [];
    const sessions = cookedOf.get(recipe.id) ?? [];
    const latestVerdicts = latestPerTaster(verdictsOf.get(recipe.id) ?? [], sessions);
    return [
      {
        id: recipe.id,
        libraryId: recipe.libraryId,
        versionId: content.id,
        title: texts?.title ?? content.title,
        coverMediaId: recipe.coverMediaId,
        languages: [recipe.originalLanguage, ...translated.map((row) => row.language)],
        categoryIds: (placedOf.get(recipe.id) ?? []).map((row) => row.categoryId),
        tags: recipe.tags,
        sourceName: recipe.sourceName,
        origin: recipe.origin,
        difficulty: content.difficulty,
        totalMin: timeSplit({ times: content.times, steps: stepsOf.get(content.id) ?? [] }).total,
        variantCount: own.length,
        dietTags: [
          ...new Set([
            ...own.flatMap((variant) => variant.dietTags),
            ...meatlessTags(lines.map(flagsOfLine)),
          ]),
        ],
        ingredients: names,
        searchText: [
          content.title,
          content.notes,
          ...translated.flatMap((row) => [row.title, row.notes]),
          ...recipe.tags,
          recipe.sourceName ?? '',
        ]
          .map(normalize)
          .concat(names)
          .join(' '),
        createdAt: recipe.createdAt,
        archivedAt: recipe.archivedAt,
        rating: average(sessions.flatMap((session) => session.rating ?? [])),
        lastCookedAt: sessions.at(-1)?.finishedAt ?? null,
        cookCount: sessions.length,
        likedBy: latestVerdicts.filter(({ liked }) => liked).map(({ tasterId }) => tasterId),
        dislikedBy: latestVerdicts.filter(({ liked }) => liked === false).map((v) => v.tasterId),
        isSaved: savedIds.has(recipe.id),
      },
    ];
  });
}

/** What someone thought of a dish the last time counts. */
function latestPerTaster(
  verdicts: readonly { sessionId: string; tasterId: string; verdict: string }[],
  sessions: readonly { id: string }[],
) {
  const latest = new Map<string, boolean | null>();
  for (const { id } of sessions) {
    for (const { tasterId, verdict, sessionId } of verdicts) {
      if (sessionId !== id) continue;
      const liked = verdict === 'loved' || verdict === 'liked';
      latest.set(tasterId, liked ? true : verdict === 'disliked' ? false : null);
    }
  }
  return [...latest].map(([tasterId, liked]) => ({ tasterId, liked }));
}

const average = (values: readonly number[]) =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

async function inChunks<T>(
  ids: readonly string[],
  load: (ids: string[]) => Promise<T[]>,
): Promise<T[]> {
  const result: T[] = [];
  for (let i = 0; i < ids.length; i += 500) result.push(...(await load(ids.slice(i, i + 500))));
  return result;
}

export interface GalleryPhoto {
  id: string;
  mediaId: string;
  caption: string | null;
  sortOrder: number;
  role: RecipeMedia['role'];
}

export interface RecipeData {
  recipe: Recipe;
  library: Library;
  variants: RecipeVariant[];
  versions: RecipeVersion[];
  translations: RecipeTranslation[];
  variantTranslations: VariantTranslation[];
  categories: Category[];
  /** Own pictures with the cover first. */
  photos: GalleryPhoto[];
  sessions: CookSession[];
  sessionPhotos: (SessionMedia & { finishedAt: number })[];
}

/** A recipe with everything that belongs to it. Null when it is not on this device. */
export async function loadRecipe(orm: Orm, recipeId: string): Promise<RecipeData | null> {
  const [found] = await orm
    .select({ recipe: recipes, library: libraries })
    .from(recipes)
    .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
    .where(and(eq(recipes.id, recipeId), isNull(recipes.deletedAt)));
  if (!found) return null;
  const [variants, versions, translations, names, placed, photos, sessions, sessionPhotos] =
    await Promise.all([
      orm
        .select()
        .from(recipeVariants)
        .where(and(eq(recipeVariants.recipeId, recipeId), isNull(recipeVariants.deletedAt)))
        .orderBy(asc(recipeVariants.sortOrder), asc(recipeVariants.createdAt)),
      orm
        .select()
        .from(recipeVersions)
        .where(and(eq(recipeVersions.recipeId, recipeId), isNull(recipeVersions.deletedAt)))
        .orderBy(desc(recipeVersions.number), desc(recipeVersions.createdAt)),
      orm
        .select()
        .from(recipeTranslations)
        .where(and(eq(recipeTranslations.recipeId, recipeId), isNull(recipeTranslations.deletedAt)))
        .orderBy(asc(recipeTranslations.createdAt)),
      orm
        .select()
        .from(variantTranslations)
        .where(
          and(eq(variantTranslations.recipeId, recipeId), isNull(variantTranslations.deletedAt)),
        ),
      orm
        .select({ category: categories })
        .from(recipeCategories)
        .innerJoin(categories, eq(categories.id, recipeCategories.categoryId))
        .where(and(eq(recipeCategories.recipeId, recipeId), isNull(recipeCategories.deletedAt))),
      orm
        .select({
          id: recipeMedia.id,
          mediaId: recipeMedia.mediaId,
          caption: recipeMedia.caption,
          sortOrder: recipeMedia.sortOrder,
          role: recipeMedia.role,
        })
        .from(recipeMedia)
        .innerJoin(media, eq(media.id, recipeMedia.mediaId))
        .where(and(eq(recipeMedia.recipeId, recipeId), isNull(recipeMedia.deletedAt)))
        .orderBy(asc(recipeMedia.sortOrder), asc(recipeMedia.createdAt)),
      orm
        .select()
        .from(cookSessions)
        .where(and(eq(cookSessions.recipeId, recipeId), isNull(cookSessions.deletedAt)))
        .orderBy(desc(cookSessions.finishedAt)),
      orm
        .select({ photo: sessionMedia, finishedAt: cookSessions.finishedAt })
        .from(sessionMedia)
        .innerJoin(cookSessions, eq(cookSessions.id, sessionMedia.sessionId))
        .where(
          and(
            eq(sessionMedia.recipeId, recipeId),
            isNull(sessionMedia.deletedAt),
            isNull(cookSessions.deletedAt),
          ),
        )
        .orderBy(desc(cookSessions.finishedAt), asc(sessionMedia.sortOrder)),
    ]);
  const { recipe, library } = found as { recipe: Recipe; library: Library };
  const isCover = (photo: GalleryPhoto) => (photo.mediaId === recipe.coverMediaId ? 0 : 1);
  return {
    recipe,
    library,
    variants,
    versions,
    translations,
    variantTranslations: names,
    categories: placed.map((row) => row.category),
    photos: photos.sort((a, b) => isCover(a) - isCover(b)),
    sessions,
    sessionPhotos: sessionPhotos.map(({ photo, finishedAt }) => ({ ...photo, finishedAt })),
  } as RecipeData;
}

export interface RecipeSelection {
  variantId?: string;
  versionId?: string;
  language?: string;
}

export interface RecipeView {
  variant: RecipeVariant;
  version: RecipeVersion;
  /** The version in the language that is shown. */
  content: RecipeVersion;
  languages: string[];
  /** Texts without a translation in the shown language. */
  missing: number;
  translation: RecipeTranslation | null;
  isBest: boolean;
}

/** Which variant, version and language of a recipe to show. */
export function viewRecipe(
  data: RecipeData,
  selection: RecipeSelection,
  languages: readonly string[],
): RecipeView | null {
  const { recipe, variants, versions, translations } = data;
  const selected = versions.find((version) => version.id === selection.versionId);
  const variant =
    variants.find((row) => row.id === (selected?.variantId ?? selection.variantId)) ??
    variants.find((row) => row.id === recipe.defaultVariantId) ??
    variants[0];
  const best = variant && shownVersion(variant, versions);
  const version = selected ?? best;
  if (!variant || !version) return null;

  const own = translations.filter((row) => row.versionId === version.id);
  const available = [version.language, ...own.map((row) => row.language)];
  const complete = own.filter((row) => countMissing(contentOf(version), row) === 0);
  const language =
    available.find((code) => code === selection.language) ??
    pickLanguage(
      version.language,
      complete.map((row) => row.language),
      languages,
    );
  const translation = own.find((row) => row.language === language) ?? null;
  return {
    variant,
    version,
    content: translation ? applyTranslation(version, translation) : version,
    languages: available,
    missing: translation ? countMissing(contentOf(version), translation) : 0,
    translation,
    isBest: version.id === best?.id,
  };
}

export type { Media };
