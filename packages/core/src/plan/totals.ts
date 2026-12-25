import type { IngredientLine, Unit } from '@kirja/contracts';
import {
  cleanSum,
  convertMeasure,
  energyOf,
  toMeasure,
  type Product,
  type ProductCatalog,
} from './products';
import { needsOf, type Need } from './shopping';

/** Added up from the ingredients that are known, with the names of those that are not. */
export interface Total {
  value: number;
  /** Ingredients that are part of the value. */
  counted: number;
  missing: string[];
}

export interface DishTotals {
  /** Of the used amounts, not of whole packages. */
  price: Total & { currency: string | null };
  /** Kilocalories of everything together. */
  energy: Total & { isEstimate: boolean };
}

/** Too little to cost anything or to count. */
const tiny: ReadonlySet<Unit | null> = new Set<Unit>(['pinch', 'knife_tip', 'dash', 'drop']);

/**
 * What a dish costs and how much energy it has. Lines without an amount and pinches are left out,
 * everything else that cannot be calculated is named as missing.
 */
export function totalsOf(
  lines: readonly IngredientLine[],
  factor: number,
  catalog: ProductCatalog,
): DishTotals {
  const dish = { planEntryId: null, recipeId: '', versionId: '', title: '', factor, lines };
  const needs = needsOf(dish, catalog).filter(
    ({ source }) => source.quantity !== null && source.quantity > 0 && !tiny.has(source.unit),
  );
  const currency = usualCurrency(needs);
  return {
    price: { ...addUp(needs, (need) => priceOf(need, currency)), currency },
    energy: {
      ...addUp(needs, (need) => energyUsed(need)?.kcal ?? null),
      isEstimate: needs.some((need) => energyUsed(need)?.isEstimate === true),
    },
  };
}

function addUp(needs: readonly Need[], valueOf: (need: Need) => number | null): Total {
  const missing = new Set<string>();
  let value = 0;
  let counted = 0;
  for (const need of needs) {
    const part = valueOf(need);
    if (part === null) missing.add(need.product.name);
    else {
      value += part;
      counted += 1;
    }
  }
  return { value: cleanSum(value), counted, missing: [...missing] };
}

const measureOf = ({ source }: Need) => toMeasure(source.quantity!, source.unit);

function priceOf(need: Need, currency: string | null): number | null {
  const { price } = need.product;
  // Amounts in another currency cannot be added.
  if (!price || price.currency !== currency) return null;
  const paid = toMeasure(price.quantity, price.unit);
  const used = convertMeasure(measureOf(need), paid.kind, need.product);
  return used === null || paid.value <= 0 ? null : (price.amount * used) / paid.value;
}

/** Grams of one of them. Such things hardly count for the energy of a dish, whatever they are. */
const roughGrams: Partial<Record<Unit, number>> = {
  bunch: 30,
  handful: 25,
  cm: 5,
  sprig: 2,
  leaf: 0.3,
};
const SPICE_GRAMS = 0.2;

/** What one clove, bunch or can weighs. Good enough for the energy, too vague for a price. */
function roughWeight(unit: Unit | null, product: Product): number | null {
  const { defaultUnit, pieceWeightG, aisle } = product;
  const isOne = unit === defaultUnit || unit === 'sheet' || (unit === 'can' && aisle === 'canned');
  const weight = isOne ? pieceWeightG : null;
  const usual =
    unit === null || unit === 'piece'
      ? aisle === 'spices'
        ? SPICE_GRAMS
        : null
      : (roughGrams[unit] ?? null);
  // A radish has a weight as well, but a bunch of them weighs more.
  return weight === null || usual === null ? (weight ?? usual) : Math.max(weight, usual);
}

function energyUsed(need: Need): { kcal: number; isEstimate: boolean } | null {
  const energy = energyOf(need.product);
  if (!energy) return null;
  const kind = energy.per === 'g' ? 'mass' : 'volume';
  const measure = measureOf(need);
  let used = convertMeasure(measure, kind, need.product);
  let { isEstimate } = energy;
  if (used === null) {
    const weight = roughWeight(need.source.unit, need.product);
    if (weight === null) return null;
    used = convertMeasure({ kind: 'mass', value: measure.value * weight }, kind, need.product);
    isEstimate = true;
  }
  return used === null ? null : { kcal: (energy.kcal * used) / 100, isEstimate };
}

/** The one most ingredients were paid in. */
function usualCurrency(needs: readonly Need[]): string | null {
  const counts = new Map<string, number>();
  for (const { product } of needs) {
    if (!product.price) continue;
    counts.set(product.price.currency, (counts.get(product.price.currency) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
