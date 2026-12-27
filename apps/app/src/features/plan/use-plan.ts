import type { IngredientLine, MealPlanEntry, RecipeVersion, Taster } from '@kirja/contracts';
import {
  checkDiet,
  ingredientLines,
  ProductCatalog,
  textLanguage,
  type DietWarning,
} from '@kirja/core';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import appTexts from '@/i18n';
import type { Orm } from '@/data/database';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useActiveHousehold, useTasters } from '@/features/household/use-household';
import type { IngredientFacts } from '@/features/recipes/use-recipe';
import { useUser } from '@/features/session/AppProvider';
import { listedEntries, type Shopper } from '@/features/shopping/store';
import { inLanguage, loadVersions } from './dishes';
import { loadPlan } from './store';
import { loadWishes, type Wish } from './wishes';

/** Who plans and shops for which household. Null until the household is known. */
export function useShopper(): Shopper | null {
  // Recipes are shown in their own language, plan and list always in that of the app.
  const { i18n } = useTranslation(undefined, { i18n: appTexts });
  const { id: userId } = useUser();
  const householdId = useActiveHousehold()?.id;
  const { language } = i18n;
  return useMemo(
    () => (householdId ? { userId, householdId, language } : null),
    [userId, householdId, language],
  );
}

/** Who usually eats along: as planned last, or everyone with an account. */
export function useUsualTasters(): string[] | undefined {
  const { mealPlanEntries } = tables;
  const householdId = useActiveHousehold()?.id ?? '';
  const tasters = useTasters(householdId);
  const last = useLive(['lastPlanned', householdId], async (orm) => {
    const [entry] = await orm
      .select({ tasterIds: mealPlanEntries.tasterIds })
      .from(mealPlanEntries)
      .where(and(eq(mealPlanEntries.householdId, householdId), isNull(mealPlanEntries.deletedAt)))
      .orderBy(desc(mealPlanEntries.createdAt))
      .limit(1);
    return entry?.tasterIds ?? null;
  });
  if (!tasters || last === undefined) return undefined;
  return tasters
    .filter((taster) => (last ? last.includes(taster.id) : taster.linkedUserId !== null))
    .map((taster) => taster.id);
}

/** Tells for the shown household what is the same ingredient. */
export function useCatalog(): ProductCatalog | undefined {
  const shopper = useShopper();
  const { ingredients } = tables;
  const rows = useLive(['catalog', shopper?.householdId], (orm) =>
    orm
      .select()
      .from(ingredients)
      .where(
        and(eq(ingredients.householdId, shopper?.householdId ?? ''), isNull(ingredients.deletedAt)),
      ),
  );
  const language = textLanguage(shopper?.language ?? 'en');
  return useMemo(() => rows && new ProductCatalog(rows, language), [rows, language]);
}

/** What the household would like to eat and nobody has planned yet. */
export function useWishes(): Wish[] | undefined {
  const shopper = useShopper();
  return useLive(['wishes', shopper?.householdId, shopper?.userId], async (orm) =>
    shopper ? loadWishes(orm, shopper) : [],
  );
}

export interface PlannedMeal {
  entry: MealPlanEntry;
  /** Null when the recipe is private to someone else or was deleted. */
  version: RecipeVersion | null;
  coverMediaId: string | null;
  library: { id: string; kind: 'personal' | 'household' | 'collection' } | null;
  isListed: boolean;
}

export async function loadMeals(
  orm: Orm,
  householdId: string,
  from: string,
  to: string,
  language: string,
): Promise<PlannedMeal[]> {
  const { recipes, libraries } = tables;
  const entries = await loadPlan(orm, householdId, from, to);
  const versions = await loadVersions(orm, entries);
  const [shown, listed, rows] = await Promise.all([
    inLanguage(orm, [...new Set(versions.values())], language),
    listedEntries(orm, householdId),
    orm
      .select({
        id: recipes.id,
        coverMediaId: recipes.coverMediaId,
        libraryId: libraries.id,
        kind: libraries.kind,
      })
      .from(recipes)
      .innerJoin(libraries, eq(libraries.id, recipes.libraryId))
      .where(
        inArray(
          recipes.id,
          entries.map((entry) => entry.recipeId),
        ),
      ),
  ]);
  return entries.map((entry) => {
    const version = versions.get(entry);
    const recipe = rows.find((row) => row.id === entry.recipeId);
    const content = (version && shown.get(version.id)) ?? null;
    return {
      entry: content ? { ...entry, recipeTitle: content.title } : entry,
      version: content,
      coverMediaId: recipe?.coverMediaId ?? null,
      library: recipe ? { id: recipe.libraryId, kind: recipe.kind } : null,
      isListed: listed.has(entry.id),
    };
  });
}

export function useMeals(from: string, to: string): PlannedMeal[] | undefined {
  const shopper = useShopper();
  return useLive(['meals', shopper?.householdId, shopper?.language, from, to], async (orm) =>
    shopper ? loadMeals(orm, shopper.householdId, from, to, shopper.language) : [],
  );
}

export interface Conflict {
  tasterId: string;
  name: string;
  /** Said so in a cook log. */
  disliked: boolean;
  /** Ingredients that do not fit a diet or that the person avoids. */
  warnings: DietWarning[];
}

/** Reasons why a dish does not suit the people it is planned for. */
export function conflictsOf(
  version: RecipeVersion | null,
  tasters: readonly Taster[],
  tasterIds: readonly string[],
  dislikedBy: readonly string[],
  factsOf: (line: IngredientLine) => IngredientFacts,
): Conflict[] {
  return tasters
    .filter((taster) => tasterIds.includes(taster.id))
    .map((taster) => ({
      tasterId: taster.id,
      name: taster.name,
      disliked: dislikedBy.includes(taster.id),
      warnings: version
        ? checkDiet(
            { dietTags: taster.dietTags, excludedIngredients: taster.avoidIngredients },
            ingredientLines(version),
            (line) => factsOf(line).flags,
          )
        : [],
    }))
    .filter((conflict) => conflict.disliked || conflict.warnings.length > 0);
}
