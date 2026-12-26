import type { PantryItem, Step } from '@kirja/contracts';
import { toMeasure, type Product, type ProductCatalog } from './products';
import { needsOf, Stock, type Dish } from './shopping';
import type { MealSlot } from './week';

const HOUR = 60 * 60;

/** Waiting that no longer fits between getting up and the meal, in seconds. */
const TOO_LONG: Record<MealSlot, number> = {
  breakfast: HOUR,
  lunch: 3 * HOUR,
  snack: 5 * HOUR,
  dinner: 6 * HOUR,
  custom: 6 * HOUR,
};
/** Shorter waits belong to the cooking itself. */
const COUNTS_FROM = 45 * 60;
/** "Keeps three days in the fridge" is no waiting. */
const COUNTS_UNTIL = 60 * HOUR;

/** Said without any duration. */
const DAY_BEFORE =
  /(?<!\p{L})(?:am vortag|am vorabend|am (?:tag|abend) (?:vorher|zuvor|davor)|(?:the )?(?:day|night|evening) before)(?!\p{L})/iu;

const waitOf = ({ timers }: Pick<Step, 'timers'>): number =>
  timers
    .filter(
      ({ kind, durationSec }) =>
        // Nobody stirs for hours, older recipes may still say so.
        (kind === 'passive' || durationSec >= 3 * HOUR) && durationSec <= COUNTS_UNTIL,
    )
    .reduce((longest, { durationSec }) => Math.max(longest, durationSec), 0);

/**
 * The first step that has to be done the day before, because something soaks, rises or rests for
 * longer than the day of the meal allows. Null when it is enough to start on the day itself.
 */
export function stepAhead(
  steps: readonly Pick<Step, 'id' | 'text' | 'timers'>[],
  slot: MealSlot,
): string | null {
  const named = steps.find(({ text }) => DAY_BEFORE.test(text));
  if (named) return named.text;
  const waiting = steps.filter((step) => waitOf(step) >= COUNTS_FROM);
  const total = waiting.reduce((sum, step) => sum + waitOf(step), 0);
  return total >= TOO_LONG[slot] ? waiting[0]!.text : null;
}

/** What is cooked thawed. Peas or spinach go into the pan as they are. */
const THAWED = new Set(['meat', 'fish', 'dairy', 'bakery']);

/** What a dish takes that lies only in the freezer. */
export function toThaw(
  dish: Dish,
  pantry: readonly PantryItem[],
  catalog: ProductCatalog,
): Product[] {
  const frozen = new Set(
    pantry
      .filter(({ location }) => location === 'freezer')
      .map((item) => catalog.find(item.text, item.ingredientId).key),
  );
  const thawed = new Stock(
    pantry.filter(({ location }) => location !== 'freezer'),
    catalog,
  );
  const found = new Map<string, Product>();
  for (const { product, source } of needsOf(dish, catalog)) {
    if (!THAWED.has(product.aisle) || !frozen.has(product.key)) continue;
    // Without an amount, any of it that is not frozen will do.
    const wanted = toMeasure(source.quantity ?? 1e-3, source.unit);
    if (thawed.take(product, wanted) < wanted.value * 0.95) found.set(product.key, product);
  }
  return [...found.values()];
}
