import type { MealPlanEntry, RecipeVersion } from '@kirja/contracts';
import {
  applyTranslation,
  ProductCatalog,
  shownVersion,
  textLanguage,
  type Dish,
} from '@kirja/core';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Orm } from '@/data/database';
import { tables } from '@/data/tables';

const { recipes, recipeVariants, recipeVersions, recipeTranslations, ingredients } = tables;

/** The ingredient catalog of a household, to tell what is the same thing. */
export async function loadCatalog(
  orm: Orm,
  householdId: string,
  language: string,
): Promise<ProductCatalog> {
  const own = await orm
    .select()
    .from(ingredients)
    .where(and(eq(ingredients.householdId, householdId), isNull(ingredients.deletedAt)));
  return new ProductCatalog(own, textLanguage(language));
}

type Choice = Pick<MealPlanEntry, 'recipeId' | 'variantId' | 'versionId'>;

/**
 * The version a plan entry stands for: the chosen one, or the best one of its variant. Missing
 * for recipes that are not on this device, such as private ones of other members.
 */
export async function loadVersions<C extends Choice>(
  orm: Orm,
  choices: readonly C[],
): Promise<Map<C, RecipeVersion>> {
  const result = new Map<C, RecipeVersion>();
  const recipeIds = [...new Set(choices.map((choice) => choice.recipeId))];
  if (recipeIds.length === 0) return result;
  const [rows, variants, versions] = await Promise.all([
    orm
      .select({ id: recipes.id, defaultVariantId: recipes.defaultVariantId })
      .from(recipes)
      .where(and(inArray(recipes.id, recipeIds), isNull(recipes.deletedAt))),
    orm
      .select()
      .from(recipeVariants)
      .where(and(inArray(recipeVariants.recipeId, recipeIds), isNull(recipeVariants.deletedAt))),
    orm
      .select()
      .from(recipeVersions)
      .where(and(inArray(recipeVersions.recipeId, recipeIds), isNull(recipeVersions.deletedAt))),
  ]);
  for (const choice of choices) {
    const recipe = rows.find((row) => row.id === choice.recipeId);
    if (!recipe) continue;
    const own = variants.filter((variant) => variant.recipeId === recipe.id);
    const variant =
      own.find((row) => row.id === choice.variantId) ??
      own.find((row) => row.id === recipe.defaultVariantId) ??
      own[0];
    const version =
      versions.find((row) => row.id === choice.versionId) ??
      (variant && shownVersion(variant, versions));
    if (version) result.set(choice, version as RecipeVersion);
  }
  return result;
}

/** Ingredient names in the language of the app where a recipe has them, for one shared list. */
export async function inLanguage(
  orm: Orm,
  versions: readonly RecipeVersion[],
  language: string,
): Promise<Map<string, RecipeVersion>> {
  const foreign = versions.filter((version) => version.language !== language).map(({ id }) => id);
  const translations =
    foreign.length === 0
      ? []
      : await orm
          .select()
          .from(recipeTranslations)
          .where(
            and(
              inArray(recipeTranslations.versionId, foreign),
              eq(recipeTranslations.language, language),
              isNull(recipeTranslations.deletedAt),
            ),
          );
  return new Map(
    versions.map((version) => {
      const translation = translations.find((row) => row.versionId === version.id);
      return [version.id, translation ? applyTranslation(version, translation) : version];
    }),
  );
}

export type PlannedDish = Pick<
  MealPlanEntry,
  'id' | 'recipeId' | 'variantId' | 'versionId' | 'recipeTitle' | 'servings'
>;

/**
 * Plan entries with the title their recipe has now, in the language of the app. The one they were
 * planned with stays for recipes that are not on this device.
 */
export async function withTitles<E extends PlannedDish>(
  orm: Orm,
  entries: readonly E[],
  language: string,
): Promise<E[]> {
  const versions = await loadVersions(orm, entries);
  const shown = await inLanguage(orm, [...new Set(versions.values())], language);
  return entries.map((entry) => {
    const title = shown.get(versions.get(entry)?.id ?? '')?.title;
    return title ? { ...entry, recipeTitle: title } : entry;
  });
}

/** Plan entries as dishes with their ingredients. `unknown` cannot be read on this device. */
export async function loadDishes<E extends PlannedDish>(
  orm: Orm,
  entries: readonly E[],
  language: string,
): Promise<{ dishes: Dish[]; unknown: E[] }> {
  const versions = await loadVersions(orm, entries);
  const shown = await inLanguage(orm, [...new Set(versions.values())], language);
  const dishes: Dish[] = [];
  const unknown: E[] = [];
  for (const entry of entries) {
    const version = versions.get(entry);
    const content = version && shown.get(version.id);
    if (!content) {
      unknown.push(entry);
      continue;
    }
    dishes.push({
      planEntryId: entry.id,
      recipeId: entry.recipeId,
      versionId: content.id,
      title: content.title,
      factor: entry.servings / content.servings,
      lines: content.ingredientGroups.flatMap((group) => group.items),
    });
  }
  return { dishes, unknown };
}
