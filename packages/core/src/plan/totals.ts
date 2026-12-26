import type { IngredientLine, Unit } from '@kirja/contracts';
import {
  cleanSum,
  convertMeasure,
  energyOf,
  toMeasure,
  type Product,
  type ProductCatalog,
} from './products';
import { eatenShare, type Frying } from './frying';
import { convertMoney, type Money } from './money';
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
  price: Total & {
    currency: string | null;
    /** Whether something was paid in another currency. */
    isConverted: boolean;
  };
  /** Kilocalories of everything together. */
  energy: Total & { isEstimate: boolean };
}

/** Too little to cost anything or to count. */
const tiny: ReadonlySet<Unit | null> = new Set<Unit>(['pinch', 'knife_tip', 'dash', 'drop']);

/**
 * What a dish costs and how much energy it has. Lines without an amount and pinches are left out,
 * everything else that cannot be calculated is named as missing. Fat for frying is paid in full, but
 * only partly eaten, which can be told when the recipe is given. Prices in other currencies are
 * converted as far as there are rates.
 */
export function totalsOf(
  lines: readonly IngredientLine[],
  factor: number,
  catalog: ProductCatalog,
  recipe?: Frying,
  money?: Money,
): DishTotals {
  const { needs, energies } = eaten(lines, factor, catalog, recipe);
  const to = targetOf(needs, money);
  return {
    price: {
      ...addUp(needs, (need) => (to ? priceOf(need, to) : null)),
      currency: to?.currency ?? null,
      isConverted: needs.some(
        (need) =>
          to !== null && need.product.price?.currency !== to.currency && priceOf(need, to) !== null,
      ),
    },
    energy: {
      ...addUp(needs, (need) => energies.get(need)?.kcal ?? null),
      isEstimate: [...energies.values()].some((energy) => energy?.isEstimate === true),
    },
  };
}

export interface Eaten {
  line: IngredientLine;
  product: Product;
  /** Null when it is not known how much energy it has. */
  used: EnergyUsed | null;
}

/** What of a dish ends up on the plates, with everything that has an amount worth counting. */
export const eatenOf = (
  lines: readonly IngredientLine[],
  factor: number,
  catalog: ProductCatalog,
  recipe?: Frying,
): Eaten[] => {
  const { needs, energies } = eaten(lines, factor, catalog, recipe);
  return needs.map((need) => ({
    line: need.line,
    product: need.product,
    used: energies.get(need) ?? null,
  }));
};

function eaten(
  lines: readonly IngredientLine[],
  factor: number,
  catalog: ProductCatalog,
  recipe: Frying | undefined,
) {
  const dish = { planEntryId: null, recipeId: '', versionId: '', title: '', factor };
  const needs = lines
    .flatMap((line) =>
      needsOf({ ...dish, lines: [line] }, catalog).map((need) => ({ ...need, line })),
    )
    .filter(
      ({ source }) => source.quantity !== null && source.quantity > 0 && !tiny.has(source.unit),
    );
  const energies = new Map(
    needs.map((need) => {
      const used = energyUsed(need);
      if (!used || !recipe) return [need, used];
      const share = eatenShare(need.line, { ...used, factor }, recipe);
      return [
        need,
        share < 1
          ? { ...used, kcal: used.kcal * share, grams: used.grams * share, isEstimate: true }
          : used,
      ];
    }),
  );
  return { needs, energies };
}

function addUp<T extends Need>(needs: readonly T[], valueOf: (need: T) => number | null): Total {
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

function priceOf(need: Need, money: Money): number | null {
  const { price } = need.product;
  const amount = price && convertMoney(price.amount, price.currency, money);
  if (!price || amount === null) return null;
  const paid = toMeasure(price.quantity, price.unit);
  const used = convertMeasure(measureOf(need), paid.kind, need.product);
  return used === null || paid.value <= 0 ? null : (amount * used) / paid.value;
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

export interface EnergyUsed {
  kcal: number;
  isEstimate: boolean;
  grams: number;
  kcalPer100: number;
}

function energyUsed(need: Need): EnergyUsed | null {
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
  if (used === null) return null;
  return {
    kcal: (energy.kcal * used) / 100,
    isEstimate,
    // Without a density a milliliter counts as a gram.
    grams: convertMeasure({ kind, value: used }, 'mass', need.product) ?? used,
    kcalPer100: energy.kcal,
  };
}

/** The wanted currency, or the one most was paid in when no rate leads to the wanted one. */
function targetOf(needs: readonly Need[], money?: Money): Money | null {
  const isReachable = needs.some(
    ({ product: { price } }) =>
      price && money && convertMoney(price.amount, price.currency, money) !== null,
  );
  if (money && isReachable) return money;
  const currency = usualCurrency(needs);
  return currency === null ? null : { currency, rates: money?.rates ?? {} };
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

/** What several dishes cost together, null as long as no price is known. */
export function sumCosts(
  prices: readonly (DishTotals['price'] | null)[],
): { value: number; currency: string; isComplete: boolean } | null {
  const known = prices.filter((price) => price !== null).filter(({ counted }) => counted > 0);
  const counts = new Map<string, number>();
  for (const { currency } of known) {
    if (currency) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  }
  const currency = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!currency) return null;
  const counted = known.filter((price) => price.currency === currency);
  return {
    value: cleanSum(counted.reduce((sum, { value }) => sum + value, 0)),
    currency,
    isComplete: prices.every(
      (price) =>
        price !== null &&
        price.missing.length === 0 &&
        (price.counted === 0 || price.currency === currency),
    ),
  };
}
