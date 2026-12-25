import type { PantryItem, RecipeVersion, Unit } from '@kirja/contracts';
import {
  cleanSum,
  dayOf,
  daysUntil,
  doubtAbout,
  needsOf,
  shownVersion,
  Stock,
  toMeasure,
  unitOf,
  urgency,
  type Candidate,
  type Doubt,
  type Need,
  type Product,
  type ProductCatalog,
  type RecipeContent,
  type RecipeSummary,
} from '@kirja/core';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { useMemo } from 'react';
import type { Orm } from '@/data/database';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { inLanguage, loadDishes } from '@/features/plan/dishes';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { useCookable } from '@/features/recipes/use-recipe';
import { loadUpcoming } from '@/features/shopping/use-shopping';
import { useToday } from '@/lib/week';
import { loadPantry, loadStaples, suppliesOf } from './staples';

export interface StoredItem {
  item: PantryItem;
  product: Product;
  /** Days until it expires, null without a date. */
  daysLeft: number | null;
  isUrgent: boolean;
  /** Why it is probably no longer there. */
  doubt: Doubt | null;
}

/** Things that spoil fast are worth a hint a few days after they came. */
const FRESH_FOR_DAYS = 3;

export function usePantry(): StoredItem[] | undefined {
  const householdId = useShopper()?.householdId ?? '';
  const catalog = useCatalog();
  const today = useToday();
  const rows = useLive(['pantry', householdId], (orm) => loadPantry(orm, householdId));
  return useMemo(() => {
    if (!rows || !catalog) return undefined;
    return rows
      .map((item): StoredItem => {
        const product = catalog.find(item.text, item.ingredientId);
        const daysLeft = item.expiresOn ? daysUntil(item.expiresOn, today) : null;
        const isOld =
          item.location === 'fridge' &&
          product.perishability === 'high' &&
          daysUntil(today, dayOf(item.createdAt)) >= FRESH_FOR_DAYS;
        const isUrgent = daysLeft === null ? isOld : daysLeft <= 3;
        const touchedOn = dayOf(item.updatedAt);
        const doubt = doubtAbout(item, product.perishability, touchedOn, today);
        return { item, product, daysLeft, isUrgent, doubt };
      })
      .sort((a, b) => a.item.text.localeCompare(b.item.text));
  }, [rows, catalog, today]);
}

export type SuppliedStaple = ReturnType<typeof suppliesOf>[number];

/** What should always be at home, what is missing first. */
export function useStaples(): SuppliedStaple[] | undefined {
  const shopper = useShopper();
  const catalog = useCatalog();
  const householdId = shopper?.householdId ?? '';
  const language = shopper?.language ?? 'en';
  const rows = useLive(['staples', householdId], async (orm) => {
    const [staples, pantry] = await Promise.all([
      loadStaples(orm, householdId),
      loadPantry(orm, householdId),
    ]);
    return { staples, pantry };
  });
  return useMemo(() => {
    if (!rows || !catalog) return undefined;
    const order = ['missing', 'low', 'enough'];
    return suppliesOf(rows.staples, rows.pantry, catalog, language).sort(
      (a, b) =>
        order.indexOf(a.supply) - order.indexOf(b.supply) ||
        a.product.name.localeCompare(b.product.name),
    );
  }, [rows, catalog, language]);
}

/** Pantry items to use up, the most urgent first. */
export const urgentOf = (items: readonly StoredItem[], today: string): StoredItem[] => {
  const weight = ({ item, product }: StoredItem) =>
    urgency({ id: item.id, product, measure: null, expiresOn: item.expiresOn }, today);
  return items.filter((entry) => entry.isUrgent).sort((a, b) => weight(b) - weight(a));
};

export interface DishCandidate extends Candidate {
  recipe: RecipeSummary;
  version: RecipeVersion;
}

/** Every variant of the given recipes with what it needs for its usual servings. */
async function loadCandidates(
  orm: Orm,
  recipes: readonly RecipeSummary[],
  catalog: ProductCatalog,
  language: string,
): Promise<DishCandidate[]> {
  const { recipeVariants, recipeVersions } = tables;
  const ids = recipes.map((recipe) => recipe.id);
  if (ids.length === 0) return [];
  const [variants, versions] = await Promise.all([
    orm
      .select()
      .from(recipeVariants)
      .where(and(inArray(recipeVariants.recipeId, ids), isNull(recipeVariants.deletedAt))),
    orm
      .select()
      .from(recipeVersions)
      .where(and(inArray(recipeVersions.recipeId, ids), isNull(recipeVersions.deletedAt))),
  ]);
  const byVariant = new Map<string, RecipeVersion[]>();
  for (const version of versions as RecipeVersion[]) {
    const own = byVariant.get(version.variantId);
    if (own) own.push(version);
    else byVariant.set(version.variantId, [version]);
  }
  const chosen = variants.flatMap((variant) => {
    const version = shownVersion(variant, byVariant.get(variant.id) ?? []);
    return version ? [{ variant, version }] : [];
  });
  const shown = await inLanguage(
    orm,
    chosen.map(({ version }) => version),
    language,
  );
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  return chosen.map(({ variant, version: original }) => {
    const version = shown.get(original.id) ?? original;
    const recipe = byId.get(variant.recipeId)!;
    return {
      recipe,
      version,
      recipeId: recipe.id,
      variantId: variant.id,
      title: recipe.title,
      needs: needsOf(
        {
          planEntryId: null,
          recipeId: recipe.id,
          versionId: version.id,
          title: recipe.title,
          factor: 1,
          lines: version.ingredientGroups.flatMap((group) => group.items),
        },
        catalog,
      ),
    };
  });
}

export function useCandidates(): DishCandidate[] | undefined {
  const recipes = useCookable();
  const catalog = useCatalog();
  const language = useShopper()?.language ?? 'en';
  // The catalog and the recipes change on their own, so both are part of the key.
  const key = recipes?.map((recipe) => recipe.id).join();
  const found = useLive(['candidates', key, language, catalog !== undefined], async (orm) =>
    recipes && catalog ? loadCandidates(orm, recipes, catalog, language) : null,
  );
  return found ?? undefined;
}

/**
 * What is or will be at home and what the plan up to `until` still takes of it. Purchases for the
 * plan that were not put in the pantry count too, because more may have been bought than needed.
 */
export function useStockAndPlan(until: string): { stock: Stock; planned: Need[] } | undefined {
  const shopper = useShopper();
  const catalog = useCatalog();
  const today = useToday();
  const data = useLive(['stock', shopper?.householdId, shopper?.language, today], async (orm) => {
    if (!shopper) return null;
    const { shoppingItems } = tables;
    const { householdId, language } = shopper;
    const [pantry, upcoming, bought] = await Promise.all([
      loadPantry(orm, householdId),
      loadUpcoming(orm, householdId, today),
      orm
        .select()
        .from(shoppingItems)
        .where(
          and(
            eq(shoppingItems.householdId, householdId),
            isNotNull(shoppingItems.checkedAt),
            isNull(shoppingItems.pantryItemId),
            isNull(shoppingItems.deletedAt),
          ),
        ),
    ]);
    const { dishes } = await loadDishes(orm, upcoming, language);
    const dates = new Map(upcoming.map((entry) => [entry.id, entry.date]));
    return { pantry, dishes, dates, bought };
  });
  return useMemo(() => {
    if (!data || !catalog) return undefined;
    const stock = new Stock(data.pantry, catalog);
    for (const item of data.bought) {
      const quantity = item.boughtQuantity ?? item.quantity;
      const unit = item.boughtQuantity === null ? item.unit : item.boughtUnit;
      const isForPlan = item.sources.some(({ planEntryId }) => data.dates.has(planEntryId ?? ''));
      if (!isForPlan || quantity === null) continue;
      stock.add({
        id: null,
        product: catalog.find(item.text, item.ingredientId),
        measure: toMeasure(quantity, unit),
        expiresOn: null,
      });
    }
    const planned = data.dishes
      .filter((dish) => (data.dates.get(dish.planEntryId ?? '') ?? '') <= until)
      .flatMap((dish) => needsOf(dish, catalog));
    return { stock, planned };
  }, [data, catalog, until]);
}

export interface PantryUse {
  item: PantryItem;
  product: Product;
  /** In grams, milliliters or pieces, as `unit` says. */
  taken: number;
  unit: Unit | null;
}

/** What cooking `content` takes out of the pantry, as far as things there are counted. */
export function usePantryUse(
  content: Pick<RecipeContent, 'ingredientGroups'>,
  factor: number,
): PantryUse[] {
  const items = usePantry();
  const catalog = useCatalog();
  if (!items || !catalog) return [];
  const byId = new Map(items.map((entry) => [entry.item.id, entry]));
  const stock = new Stock(
    items.map(({ item }) => item),
    catalog,
  );
  const lines = content.ingredientGroups.flatMap((group) => group.items);
  const dish = { planEntryId: null, recipeId: '', versionId: '', title: '', factor, lines };
  const uses = new Map<string, PantryUse>();
  for (const { product, source } of needsOf(dish, catalog)) {
    if (source.quantity === null) continue;
    for (const { entry, taken } of stock.use(product, toMeasure(source.quantity, source.unit))) {
      const found = byId.get(entry.id ?? '');
      if (taken === null || !found || !entry.measure) continue;
      const { item } = found;
      const before = uses.get(item.id)?.taken ?? 0;
      uses.set(item.id, {
        item,
        product,
        taken: cleanSum(before + taken),
        unit: unitOf(entry.measure.kind),
      });
    }
  }
  return [...uses.values()];
}
