import type { IngredientLine, Unit } from '@kirja/contracts';
import { cleanSum, convertMeasure, toMeasure, type ProductCatalog } from './products';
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
  const guessed = needs.some(
    (need) => need.product.energy?.isEstimate === true && energyOf(need) !== null,
  );
  return {
    price: { ...addUp(needs, (need) => priceOf(need, currency)), currency },
    energy: { ...addUp(needs, energyOf), isEstimate: guessed },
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

function energyOf(need: Need): number | null {
  const { energy } = need.product;
  if (!energy) return null;
  const kind = energy.per === 'g' ? 'mass' : 'volume';
  const used = convertMeasure(measureOf(need), kind, need.product);
  return used === null ? null : (energy.kcal * used) / 100;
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
