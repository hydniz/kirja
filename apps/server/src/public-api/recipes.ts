import {
  applyTranslation,
  containsWords,
  countMissing,
  normalize,
  pickLanguage,
  shownVersion,
  totalMinutes,
} from '@kirja/core';
import type { RecipeVersion, RowOf } from '@kirja/contracts';
import type { PublicApi, recipeSchema, recipeSummarySchema } from '@kirja/contracts/public-api';
import { and, asc, eq, gt, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import type { z } from 'zod';
import type { Db } from '../db/database';
import { tableFor } from '../db/entity-tables';
import {
  bookmarks,
  libraries,
  recipeCategories,
  recipes,
  recipeTranslations,
  recipeVariants,
  recipeVersions,
  userSettings,
  variantTranslations,
  versionNutrition,
} from '../db/schema';
import { ApiError } from '../errors';
import type { KeyAccess } from './keys';
import { grouped, isoOf, pageOf, readableRecipes, rowsOf } from './rows';

type ListQuery = z.output<PublicApi['recipes']['query']>;
type Summary = z.input<typeof recipeSummarySchema>;
type Detail = z.input<typeof recipeSchema>;
type Amount = number | { min: number; max: number } | null;

/** Tables whose changes people see in a recipe. */
const partKeys = [
  'recipeVariants',
  'recipeVersions',
  'recipeTranslations',
  'variantTranslations',
  'recipeCategories',
  'versionNutrition',
  'recipeMedia',
] as const;

/** When a recipe or anything that belongs to it last changed. Needs the table of recipes. */
const changedAt: SQL<number> = sql`greatest(${sql.join(
  [
    sql`${recipes.updatedAt}`,
    ...partKeys.map((key) => {
      const table = tableFor(key);
      return sql`(select max(${table.updatedAt}) from ${table} where ${table.recipeId} = ${recipes.id})`;
    }),
  ],
  sql`, `,
)})`.mapWith(Number);

/** The asked language, or those the person reads. */
export async function languagesFor(db: Db, { key }: KeyAccess, asked?: string): Promise<string[]> {
  if (asked) return [asked];
  const [settings] = await rowsOf(db, 'userSettings', eq(userSettings.userId, key.userId));
  return settings?.recipeLanguages ?? [];
}

export async function findRecipes(db: Db, access: KeyAccess, query: ListQuery) {
  const { search, limit, updatedSince } = query;
  const found = (await db
    .select({ id: recipes.id, title: recipes.titleCache })
    .from(recipes)
    .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
    .where(
      and(
        readableRecipes(access),
        query.libraryId ? eq(recipes.libraryId, query.libraryId) : undefined,
        query.categoryId
          ? sql`exists (select 1 from ${recipeCategories} where ${recipeCategories.recipeId} = ${recipes.id} and ${recipeCategories.categoryId} = ${query.categoryId} and ${recipeCategories.deletedAt} is null)`
          : undefined,
        query.tag ? sql`${recipes.tags} ? ${query.tag}` : undefined,
        query.bookmarked === 'yes'
          ? sql`exists (select 1 from ${bookmarks} where ${bookmarks.recipeId} = ${recipes.id} and ${bookmarks.userId} = ${access.key.userId} and ${bookmarks.deletedAt} is null)`
          : undefined,
        query.archived === 'no' ? isNull(recipes.archivedAt) : undefined,
        query.archived === 'yes' ? isNotNull(recipes.archivedAt) : undefined,
        updatedSince ? sql`${changedAt} >= ${Date.parse(updatedSince)}` : undefined,
        query.cursor ? gt(recipes.id, query.cursor) : undefined,
      ),
    )
    .orderBy(asc(recipes.id))
    // Words are compared without accents, which the database cannot do.
    .limit(search ? Number.MAX_SAFE_INTEGER : limit + 1)) as { id: string; title: string }[];
  const matching = search ? await withTitle(db, found, search) : found;
  const { page, nextCursor } = pageOf(matching, limit, ({ id }) => id);
  const languages = await languagesFor(db, access, query.language);
  const loaded = await loadRecipes(
    db,
    access,
    page.map(({ id }) => id),
    languages,
  );
  return { data: loaded.map(summaryOf), nextCursor };
}

async function withTitle<R extends { id: string; title: string }>(
  db: Db,
  found: R[],
  search: string,
): Promise<R[]> {
  const ids = found.map(({ id }) => id);
  const translated = (await db
    .select({ recipeId: recipeTranslations.recipeId, title: recipeTranslations.title })
    .from(recipeTranslations)
    .where(
      and(inArray(recipeTranslations.recipeId, ids), isNull(recipeTranslations.deletedAt)),
    )) as { recipeId: string; title: string }[];
  const titles = grouped(translated, ({ recipeId }) => recipeId);
  return found.filter((recipe) =>
    [recipe, ...(titles.get(recipe.id) ?? [])].some(({ title }) =>
      containsWords(normalize(title), search),
    ),
  );
}

interface Loaded {
  recipe: RowOf<'recipes'>;
  variants: RowOf<'recipeVariants'>[];
  variant: RowOf<'recipeVariants'>;
  version: RecipeVersion;
  /** The version in the language that fits best. */
  content: RecipeVersion;
  languages: string[];
  categoryIds: string[];
  isBookmarked: boolean;
  changedAt: number;
}

export interface Wanted {
  variantId?: string | undefined;
  versionId?: string | undefined;
}

/** Recipes as the app shows them, in the given order. Who may read them is decided before. */
export async function loadRecipes(
  db: Db,
  { key }: KeyAccess,
  ids: string[],
  preferred: readonly string[],
  wanted: Wanted = {},
): Promise<Loaded[]> {
  if (ids.length === 0) return [];
  const rows = (await db
    .select({ recipe: recipes, changedAt })
    .from(recipes)
    .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
    .where(inArray(recipes.id, ids))) as unknown as {
    recipe: RowOf<'recipes'>;
    changedAt: number;
  }[];
  const variants = await rowsOf(db, 'recipeVariants', inArray(recipeVariants.recipeId, ids));
  // The texts of old versions can be large, only those that are shown are read.
  const numbers = (await db
    .select({
      id: recipeVersions.id,
      variantId: recipeVersions.variantId,
      number: recipeVersions.number,
    })
    .from(recipeVersions)
    .where(and(inArray(recipeVersions.recipeId, ids), isNull(recipeVersions.deletedAt)))) as Pick<
    RecipeVersion,
    'id' | 'variantId' | 'number'
  >[];

  const chosen = new Map(
    rows.flatMap(({ recipe }) => {
      const own = variants
        .filter((variant) => variant.recipeId === recipe.id)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
      const asked = numbers.find(({ id }) => id === wanted.versionId);
      const variantId = wanted.variantId ?? asked?.variantId ?? recipe.defaultVariantId;
      const variant =
        own.find(({ id }) => id === variantId) ??
        (wanted.variantId || wanted.versionId ? undefined : own[0]);
      const version = wanted.versionId ? asked : variant && shownVersion(variant, numbers);
      if (!variant || version?.variantId !== variant.id) return [];
      return [[recipe.id, { own, variant, versionId: version.id }] as const];
    }),
  );
  const versionIds = [...chosen.values()].map(({ versionId }) => versionId);
  const versions = new Map(
    (await rowsOf(db, 'recipeVersions', inArray(recipeVersions.id, versionIds))).map((row) => [
      row.id,
      row,
    ]),
  );
  const translations = grouped(
    await rowsOf(db, 'recipeTranslations', inArray(recipeTranslations.versionId, versionIds)),
    ({ versionId }) => versionId,
  );
  const categories = grouped(
    await rowsOf(db, 'recipeCategories', inArray(recipeCategories.recipeId, ids)),
    ({ recipeId }) => recipeId,
  );
  const saved = new Set(
    (
      await rowsOf(
        db,
        'bookmarks',
        eq(bookmarks.userId, key.userId),
        inArray(bookmarks.recipeId, ids),
      )
    ).map(({ recipeId }) => recipeId),
  );

  return rows
    .flatMap(({ recipe, changedAt }): Loaded[] => {
      const choice = chosen.get(recipe.id);
      const version = choice && versions.get(choice.versionId);
      if (!version) return [];
      const complete = (translations.get(version.id) ?? []).filter(
        (translation) => countMissing(version, translation) === 0,
      );
      const available = complete.map(({ language }) => language);
      const language = pickLanguage(version.language, available, preferred);
      const translation =
        language === version.language
          ? undefined
          : complete.find((candidate) => candidate.language === language);
      return [
        {
          recipe,
          variants: choice.own,
          variant: choice.variant,
          version,
          content: translation ? applyTranslation(version, translation) : version,
          languages: [...new Set([version.language, ...available])],
          categoryIds: (categories.get(recipe.id) ?? []).map(({ categoryId }) => categoryId),
          isBookmarked: saved.has(recipe.id),
          changedAt,
        },
      ];
    })
    .sort((a, b) => ids.indexOf(a.recipe.id) - ids.indexOf(b.recipe.id));
}

function summaryOf({
  recipe,
  variant,
  content,
  categoryIds,
  isBookmarked,
  changedAt,
}: Loaded): Summary {
  return {
    id: recipe.id,
    libraryId: recipe.libraryId,
    title: content.title,
    language: content.language,
    originalLanguage: recipe.originalLanguage,
    tags: recipe.tags,
    categoryIds,
    diets: variant.dietTags,
    servings: content.servings,
    yield: content.yieldText,
    difficulty: content.difficulty,
    totalMinutes: totalMinutes(content.times),
    sourceName: recipe.sourceName,
    coverPhotoId: recipe.coverMediaId,
    isBookmarked,
    isArchived: recipe.archivedAt !== null,
    createdAt: isoOf(recipe.createdAt),
    updatedAt: isoOf(changedAt),
  };
}

/** Enough digits for any kitchen, without the noise of binary fractions. */
const clean = (value: number) => Math.round(value * 1000) / 1000;

function amountOf(quantity: Amount, factor: number) {
  if (quantity === null) return { quantity: null, quantityMax: null };
  if (typeof quantity === 'number')
    return { quantity: clean(quantity * factor), quantityMax: null };
  return { quantity: clean(quantity.min * factor), quantityMax: clean(quantity.max * factor) };
}

export async function readRecipe(
  db: Db,
  access: KeyAccess,
  recipeId: string,
  query: z.output<PublicApi['recipe']['query']>,
): Promise<Detail> {
  const languages = await languagesFor(db, access, query.language);
  const [loaded] = await loadRecipes(db, access, [recipeId], languages, query);
  if (!loaded) throw new ApiError('not_found', 'No such variant or version');
  const { recipe, variants, variant, version, content } = loaded;
  const [nutrition] = await rowsOf(
    db,
    'versionNutrition',
    eq(versionNutrition.versionId, version.id),
  );
  const names = await rowsOf(
    db,
    'variantTranslations',
    eq(variantTranslations.recipeId, recipeId),
    eq(variantTranslations.language, content.language),
  );
  const factor = query.servings ? query.servings / content.servings : 1;
  const defaultId =
    variants.find(({ id }) => id === recipe.defaultVariantId)?.id ?? variants[0]!.id;

  return {
    ...summaryOf(loaded),
    servings: query.servings ?? content.servings,
    description: content.description,
    notes: content.notes,
    times: {
      preparation: content.times.prepMin,
      active: content.times.activeMin,
      waiting: content.times.passiveMin,
    },
    pan: content.pan,
    ingredientGroups: content.ingredientGroups.map(({ name, items }) => ({
      name,
      ingredients: items.map((item) => ({
        id: item.id,
        name: item.displayName,
        ...amountOf(item.quantity, factor),
        unit: item.unit,
        preparation: item.preparation,
        note: item.note,
        isOptional: item.optional,
        ingredientId: item.ingredientId,
      })),
    })),
    steps: content.steps.map((step) => ({
      id: step.id,
      text: step.text,
      ingredientIds: step.ingredientLineIds,
      photoIds: step.mediaIds,
      timers: step.timers.map((timer) => ({
        label: timer.label,
        seconds: timer.durationSec,
        secondsMax: timer.maxDurationSec,
        isWaiting: timer.kind === 'passive',
      })),
      temperature: step.temperature,
      equipment: step.equipment,
    })),
    nutrition: nutrition
      ? {
          kcal: nutrition.kcal,
          proteinG: nutrition.proteinG,
          carbsG: nutrition.carbsG,
          fatG: nutrition.fatG,
          fiberG: nutrition.fiberG,
          isEstimate: nutrition.origin === 'ai',
        }
      : null,
    source: {
      url: version.source.url,
      attribution: version.source.attribution,
      origin: version.origin,
    },
    versionId: version.id,
    variantId: variant.id,
    variants: variants.map(({ id, name, description, dietTags }) => {
      const translated = names.find(({ variantId }) => variantId === id);
      return {
        id,
        name: translated?.name ?? name,
        description: translated?.description || description,
        diets: dietTags,
        isDefault: id === defaultId,
      };
    }),
    languages: loaded.languages,
  };
}

export async function listVersions(db: Db, recipeId: string) {
  const variants = await rowsOf(db, 'recipeVariants', eq(recipeVariants.recipeId, recipeId));
  const versions = await rowsOf(db, 'recipeVersions', eq(recipeVersions.recipeId, recipeId));
  const shown = new Set(variants.map((variant) => shownVersion(variant, versions)?.id));
  return versions
    .filter(({ variantId }) => variants.some(({ id }) => id === variantId))
    .sort((a, b) => b.createdAt - a.createdAt || b.number - a.number)
    .map((version) => ({
      id: version.id,
      variantId: version.variantId,
      number: version.number,
      title: version.title,
      isShown: shown.has(version.id),
      changeNote: version.changeNote,
      origin: version.origin,
      createdByUserId: version.createdByUserId,
      createdAt: isoOf(version.createdAt),
    }));
}
