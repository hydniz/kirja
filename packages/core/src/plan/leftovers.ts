import type { Unit } from '@kirja/contracts';
import { cleanSum, convertMeasure, toMeasure, unitOf, type Product } from './products';
import { type Need, type Stock, type StockEntry } from './shopping';

const DAY = 24 * 60 * 60 * 1000;

/** Days from `today` until `date`, both as YYYY-MM-DD. */
export const daysUntil = (date: string, today: string): number =>
  Math.round((Date.parse(date) - Date.parse(today)) / DAY);

const byPerishability = { high: 1, medium: 0.5, low: 0.1 } as const;

/** How much it matters to use something up: fast spoiling things and near dates first. */
export function urgency(entry: StockEntry, today: string): number {
  const base = byPerishability[entry.product.perishability];
  if (!entry.expiresOn) return base;
  const days = daysUntil(entry.expiresOn, today);
  if (days <= 3) return Math.max(base, 0.5) * 3;
  if (days <= 7) return Math.max(base, 0.5) * 2;
  return base;
}

export interface Leftover {
  product: Product;
  /** Null when nobody counted. */
  quantity: number | null;
  unit: Unit | null;
  weight: number;
}

/** What remains at home once every planned dish took its share. Changes the stock. */
export function leftoversOf(stock: Stock, planned: readonly Need[], today: string): Leftover[] {
  for (const { product, source } of planned) {
    if (source.quantity !== null) stock.take(product, toMeasure(source.quantity, source.unit));
  }
  return stock
    .rest()
    .map((entry) => ({
      product: entry.product,
      quantity: entry.measure && cleanSum(entry.measure.value),
      unit: entry.measure && unitOf(entry.measure.kind),
      weight: urgency(entry, today),
    }))
    .sort((a, b) => b.weight - a.weight);
}

/** A recipe that could be cooked, with what it needs. */
export interface Candidate {
  recipeId: string;
  variantId: string;
  title: string;
  needs: readonly Need[];
}

export interface RankedDish<C extends Candidate = Candidate> {
  dish: C;
  score: number;
  /** Things at home the dish uses, the most urgent first. */
  uses: Leftover[];
  /** Things that would have to be bought. */
  missing: { product: Product; quantity: number | null; unit: Unit | null }[];
  /** Share of the ingredients that is there, 0 to 1. */
  coverage: number;
}

/** Spices matter less than what the dish is made of. */
const importance = (product: Product) => (product.aisle === 'spices' ? 0.2 : 1);
const PENALTY_PER_EXTRA = 0.15;

/** Compares a dish with what is at home, without taking anything. */
export function assessDish<C extends Candidate>(
  dish: C,
  available: readonly Leftover[],
): Omit<RankedDish<C>, 'score'> & { used: number; extra: number } {
  const uses: Leftover[] = [];
  const missing: RankedDish['missing'] = [];
  let used = 0;
  let extra = 0;
  let total = 0;
  let there = 0;
  for (const { product, source } of merged(dish.needs)) {
    const weight = importance(product);
    total += weight;
    const matches = available.filter((item) => item.product.key === product.key);
    if (matches.length === 0) {
      missing.push({ product, quantity: source.quantity, unit: source.unit });
      extra += weight;
      continue;
    }
    if (source.quantity === null) {
      there += weight;
      uses.push(...matches);
      used += matches[0]!.weight * 0.5;
      continue;
    }
    const wanted = toMeasure(source.quantity, source.unit);
    let open = wanted.value;
    for (const item of matches) {
      if (open <= 1e-6) break;
      if (item.quantity === null) {
        open = 0;
        uses.push(item);
        used += item.weight * 0.5;
        break;
      }
      const has = convertMeasure(toMeasure(item.quantity, item.unit), wanted.kind, product);
      if (has === null || has <= 0) continue;
      const taken = Math.min(has, open);
      open -= taken;
      uses.push({ ...item, quantity: cleanSum(item.quantity * (taken / has)) });
      // Using up all of it is worth more than a pinch of it.
      used += item.weight * (taken / has);
    }
    const share = 1 - open / wanted.value;
    there += weight * share;
    if (open > 1e-6) {
      extra += weight * (1 - share);
      const perUnit = toMeasure(1, source.unit).value;
      missing.push({ product, quantity: cleanSum(open / perUnit), unit: source.unit });
    }
  }
  return {
    dish,
    uses: uses.sort((a, b) => b.weight - a.weight),
    missing,
    coverage: total === 0 ? 0 : there / total,
    used,
    extra,
  };
}

/** The same ingredient twice in a recipe counts once, with both amounts if they fit together. */
function merged(needs: readonly Need[]): Need[] {
  const result = new Map<string, Need>();
  for (const need of needs) {
    const before = result.get(need.product.key);
    const { quantity, unit } = need.source;
    if (!before || before.source.quantity === null) {
      if (!before || quantity !== null) result.set(need.product.key, need);
      continue;
    }
    if (quantity === null) continue;
    const kind = toMeasure(1, before.source.unit);
    const added = convertMeasure(toMeasure(quantity, unit), kind.kind, need.product);
    if (added === null) continue;
    result.set(need.product.key, {
      ...before,
      source: { ...before.source, quantity: before.source.quantity + added / kind.value },
    });
  }
  return [...result.values()];
}

/** Dishes that use up the most of what would spoil and need the least from the store. */
export function rankForLeftovers<C extends Candidate>(
  dishes: readonly C[],
  leftovers: readonly Leftover[],
  limit = 5,
): RankedDish<C>[] {
  return dishes
    .map((dish) => assessDish(dish, leftovers))
    .filter(({ used }) => used > 0)
    .map(({ used, extra, ...rest }) => ({ ...rest, score: used - extra * PENALTY_PER_EXTRA }))
    .sort((a, b) => b.score - a.score || a.dish.title.localeCompare(b.dish.title))
    .slice(0, limit);
}

/** Below this nothing fits well, and a new recipe is the better idea. */
export const FITS_WELL = 0.5;

/** Dishes by how much of them is at home, those that use up urgent things first among equals. */
export function rankCookable<C extends Candidate>(
  dishes: readonly C[],
  pantry: readonly Leftover[],
): RankedDish<C>[] {
  return dishes
    .map((dish) => assessDish(dish, pantry))
    .filter(({ coverage }) => coverage > 0.3)
    .map(({ used, extra: _extra, ...rest }) => ({
      ...rest,
      score: rest.coverage + Math.min(used, 3) * 0.1,
    }))
    .sort((a, b) => b.score - a.score || a.dish.title.localeCompare(b.dish.title));
}
