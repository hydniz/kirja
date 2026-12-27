import type { IngredientLine, PantryItem, ShoppingItem, Unit } from '@kirja/contracts';
import { mapQuantity } from '../recipe/numbers';
import {
  cleanSum,
  convertMeasure,
  toMeasure,
  unitOf,
  type Kind,
  type Measure,
  type Product,
  type ProductCatalog,
} from './products';

export type ShoppingSource = ShoppingItem['sources'][number];

/** The part of an item a person typed in, as a source without a dish. */
export const typedSource = (quantity: number | null, unit: Unit | null): ShoppingSource => ({
  planEntryId: null,
  recipeId: null,
  versionId: null,
  title: '',
  quantity,
  unit,
});
export const isTyped = (source: ShoppingSource) =>
  source.planEntryId === null && source.recipeId === null;

/** A dish with everything it takes, for the servings it is planned with. */
export interface Dish {
  planEntryId: string | null;
  recipeId: string;
  versionId: string;
  title: string;
  factor: number;
  lines: readonly IngredientLine[];
}

export interface Need {
  product: Product;
  source: ShoppingSource;
  /** What to look for, typed in together with the name. */
  note?: string | null;
}

/** Comes out of the tap. */
const FREE = 'water';

export function needsOf(dish: Dish, catalog: ProductCatalog): Need[] {
  return dish.lines.flatMap((line) => {
    const product = catalog.find(line.displayName, line.ingredientId);
    if (product.baseKey === FREE) return [];
    const amount =
      line.quantity === null
        ? null
        : toMeasure(
            mapQuantity(line.quantity, (value) => value * dish.factor),
            line.unit,
          );
    // Spoons stay spoons as long as nothing else has to be added to them.
    const inOwnUnit = line.unit !== null && amount !== null && unitOf(amount.kind) !== line.unit;
    const own = inOwnUnit ? toMeasure(1, line.unit).value : 1;
    return [
      {
        product,
        source: {
          planEntryId: dish.planEntryId,
          recipeId: dish.recipeId,
          versionId: dish.versionId,
          title: dish.title.slice(0, 200),
          quantity: amount && cleanSum(amount.value / own),
          unit: amount && (inOwnUnit ? line.unit : unitOf(amount.kind)),
        },
      },
    ];
  });
}

export interface ShoppingLine {
  product: Product;
  kind: Kind | null;
  quantity: number | null;
  unit: Unit | null;
  sources: ShoppingSource[];
  note: string | null;
}

/**
 * Adds up what several dishes need. Grams, milliliters and pieces of one ingredient become one
 * line when its density or weight is known, otherwise they stay apart. Nothing is rounded.
 */
export function combine(needs: readonly Need[]): ShoppingLine[] {
  const byProduct = new Map<string, Need[]>();
  for (const need of needs) {
    byProduct.set(need.product.key, [...(byProduct.get(need.product.key) ?? []), need]);
  }
  return [...byProduct.values()].flatMap(combineProduct);
}

function combineProduct(needs: Need[]): ShoppingLine[] {
  const product = needs.find((need) => need.product.ingredientId)?.product ?? needs[0]!.product;
  const notesOf = (sources: readonly ShoppingSource[]) =>
    [
      ...new Set(
        needs.flatMap(({ source, note }) => (note && sources.includes(source) ? note : [])),
      ),
    ].join(', ') || null;
  const measured = needs.flatMap(({ source }) =>
    source.quantity === null ? [] : [{ source, measure: toMeasure(source.quantity, source.unit) }],
  );
  const uncounted = needs.filter(({ source }) => source.quantity === null).map((n) => n.source);
  if (measured.length === 0) {
    const note = notesOf(uncounted);
    return [{ product, kind: null, quantity: null, unit: null, sources: uncounted, note }];
  }
  const kinds = [...new Set(measured.map(({ measure }) => measure.kind))];
  const target = targetKind(kinds, product);
  const lines = new Map<Kind, { value: number; sources: ShoppingSource[] }>();
  for (const { source, measure } of measured) {
    const converted = convertMeasure(measure, target, product);
    const kind = converted === null ? measure.kind : target;
    const line = lines.get(kind) ?? { value: 0, sources: [] };
    line.value += converted ?? measure.value;
    line.sources.push(source);
    lines.set(kind, line);
  }
  return [...lines].map(([kind, { value, sources }], index) => {
    const unit = commonUnit(sources, kind);
    // "Salt to taste" goes along with the salt that has an amount.
    const all = index === 0 ? [...sources, ...uncounted] : sources;
    return {
      product,
      kind,
      quantity: cleanSum(value / toMeasure(1, unit).value),
      unit,
      sources: all,
      note: notesOf(all),
    };
  });
}

/** What the amounts are added up in: what most stores sell it by. */
function targetKind(kinds: readonly Kind[], product: Product): Kind {
  if (kinds.length === 1) return kinds[0]!;
  const preferred: Kind[] = product.isLiquid ? ['volume', 'mass'] : ['mass', 'volume'];
  return preferred.find((kind) => kinds.includes(kind)) ?? kinds[0]!;
}

/** Three times "1 EL" are 3 EL, but spoons and grams together are grams. */
function commonUnit(sources: readonly ShoppingSource[], kind: Kind): Unit | null {
  const used = [...new Set(sources.map((source) => source.unit))];
  const [only] = used;
  return used.length === 1 && only !== undefined && toMeasure(1, only).kind === kind
    ? only
    : unitOf(kind);
}

/** What is at home, handed out amount by amount so that nothing is counted twice. */
export class Stock {
  private readonly amounts = new Map<string, StockEntry[]>();

  constructor(
    items: readonly Pick<
      PantryItem,
      'id' | 'text' | 'ingredientId' | 'quantity' | 'unit' | 'expiresOn'
    >[],
    private readonly catalog: ProductCatalog,
  ) {
    for (const item of items) {
      const product = catalog.find(item.text, item.ingredientId);
      this.add({
        id: item.id,
        product,
        measure: item.quantity === null ? null : toMeasure(item.quantity, item.unit),
        expiresOn: item.expiresOn,
      });
    }
    // What spoils first is used first.
    for (const list of this.amounts.values()) {
      list.sort((a, b) => (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999'));
    }
  }

  /** Takes from the copy leave this one as it is. */
  copy(): Stock {
    const result = new Stock([], this.catalog);
    for (const entry of [...this.amounts.values()].flat()) result.add(entry);
    return result;
  }

  add(entry: StockEntry): void {
    const { key } = entry.product;
    this.amounts.set(key, [...(this.amounts.get(key) ?? []), { ...entry }]);
  }

  /** What is there without an amount, such as "Salz", is taken to be enough. */
  has(product: Product): boolean {
    return this.entriesOf(product).some(({ measure }) => measure === null || measure.value > 0);
  }

  /** Takes up to `wanted` and returns how much of it there was, in the same kind. */
  take(product: Product, wanted: Measure): number {
    return this.use(product, wanted).reduce((sum, { covered }) => sum + covered, 0);
  }

  /** Like `take`, and tells from which entries. */
  use(product: Product, wanted: Measure): StockUse[] {
    const uses: StockUse[] = [];
    let missing = wanted.value;
    for (const entry of this.entriesOf(product)) {
      if (missing <= 1e-9) break;
      if (entry.measure === null) {
        uses.push({ entry, covered: missing, taken: null });
        break;
      }
      const there = convertMeasure(entry.measure, wanted.kind, product);
      if (there === null || there <= 0) continue;
      const covered = Math.min(there, missing);
      const taken = cleanSum(entry.measure.value * (covered / there));
      entry.measure = { ...entry.measure, value: cleanSum(entry.measure.value - taken) };
      missing -= covered;
      uses.push({ entry, covered, taken });
    }
    return uses;
  }

  /** Everything that is left. */
  rest(): StockEntry[] {
    return [...this.amounts.values()]
      .flat()
      .filter(({ measure }) => measure === null || measure.value > 1e-6);
  }

  private entriesOf(product: Product): StockEntry[] {
    return this.amounts.get(product.key) ?? [];
  }
}

export interface StockEntry {
  /** The pantry item, or null for something that is not in the pantry. */
  id: string | null;
  product: Product;
  /** Null when nobody counted. */
  measure: Measure | null;
  expiresOn: string | null;
}

export interface StockUse {
  entry: StockEntry;
  /** Amount that was covered, in the kind that was asked for. */
  covered: number;
  /** Amount taken from the entry in its own kind, null when it has no amount. */
  taken: number | null;
}

type ListedItem = Pick<
  ShoppingItem,
  | 'id'
  | 'text'
  | 'ingredientId'
  | 'quantity'
  | 'unit'
  | 'boughtQuantity'
  | 'boughtUnit'
  | 'sources'
  | 'ignorePantry'
  | 'checkedAt'
  | 'pantryItemId'
>;

/**
 * Takes out of the stock what was bought for dishes that are still to be cooked. It lies in the
 * pantry already, but the next dish cannot count on it.
 */
export function reserveBought(
  items: readonly ListedItem[],
  stock: Stock,
  catalog: ProductCatalog,
  upcoming: ReadonlySet<string>,
): void {
  for (const item of items) {
    if (item.checkedAt === null || item.pantryItemId === null) continue;
    const product = catalog.find(item.text, item.ingredientId);
    for (const { planEntryId, quantity, unit } of item.sources) {
      if (planEntryId && quantity !== null && upcoming.has(planEntryId)) {
        stock.take(product, toMeasure(quantity, unit));
      }
    }
  }
}

export interface Remaining {
  /** Amount still to buy in the unit of the item, null when the item has no amount. */
  quantity: number | null;
  /** Everything is at home. */
  covered: boolean;
  /** Part of it is at home. */
  partly: boolean;
}

/** How much of every open item is still to buy after what is at home. */
export function remainingToBuy(
  items: readonly ListedItem[],
  stock: Stock,
  catalog: ProductCatalog,
): Map<string, Remaining> {
  const result = new Map<string, Remaining>();
  for (const item of items) {
    if (item.checkedAt !== null) continue;
    const { id, quantity, unit } = item;
    const product = catalog.find(item.text, item.ingredientId);
    // What someone typed in is wanted, whatever the pantry says.
    const typed = item.sources.filter(isTyped);
    if (item.ignorePantry || typed.length === item.sources.length) {
      result.set(id, { quantity, covered: false, partly: false });
    } else if (quantity === null) {
      const covered = typed.length === 0 && stock.has(product);
      result.set(id, { quantity, covered, partly: false });
    } else {
      const measure = toMeasure(quantity, unit);
      const byHand = typed.reduce((sum, source) => {
        if (source.quantity === null) return sum;
        const own = toMeasure(source.quantity, source.unit);
        return sum + (convertMeasure(own, measure.kind, product) ?? 0);
      }, 0);
      const needed = Math.max(0, measure.value - byHand);
      const missing = byHand + needed - stock.take(product, { ...measure, value: needed });
      const covered = missing < 1e-6;
      result.set(id, {
        quantity: covered ? 0 : cleanSum(missing / toMeasure(1, unit).value),
        covered,
        partly: !covered && missing < measure.value - 1e-6,
      });
    }
  }
  return result;
}

export interface ListChanges {
  insert: ShoppingLine[];
  update: { id: string; line: ShoppingLine }[];
  remove: string[];
}

/**
 * Brings the open items of a list in line with `dishes`. Sources of the plan entries in `replace`
 * are calculated anew, everything else on the list stays. What was already bought for an entry
 * is not asked for again.
 */
export function updateList(
  items: readonly ListedItem[],
  dishes: readonly Dish[],
  replace: ReadonlySet<string>,
  catalog: ProductCatalog,
  typed: readonly Need[] = [],
): ListChanges {
  const open = items.filter((item) => item.checkedAt === null);
  const productOf = (item: ListedItem) => catalog.find(item.text, item.ingredientId);

  const bought = new Map<string, { product: Product; measure: Measure | null }>();
  for (const item of items) {
    if (item.checkedAt === null) continue;
    const product = productOf(item);
    for (const { planEntryId, quantity, unit } of item.sources) {
      if (!planEntryId) continue;
      const key = `${planEntryId} ${product.key}`;
      const before = bought.get(key)?.measure ?? null;
      const measure = quantity === null ? before : toMeasure(quantity, unit);
      const sum =
        before && measure && measure !== before
          ? {
              ...measure,
              value: measure.value + (convertMeasure(before, measure.kind, product) ?? 0),
            }
          : measure;
      bought.set(key, { product, measure: sum });
    }
  }

  const kept: Need[] = open.flatMap((item) => {
    const product = productOf(item);
    return item.sources
      .filter(({ planEntryId }) => planEntryId === null || !replace.has(planEntryId))
      .map((source) => ({ product, source }));
  });
  const fresh = dishes
    .flatMap((dish) => needsOf(dish, catalog))
    .flatMap((need): Need[] => {
      const { planEntryId, quantity, unit } = need.source;
      const have = planEntryId ? bought.get(`${planEntryId} ${need.product.key}`) : undefined;
      if (!have) return [need];
      if (quantity === null || !have.measure) return [];
      const wanted = toMeasure(quantity, unit);
      const there = convertMeasure(have.measure, wanted.kind, need.product);
      if (there === null) return [need];
      const used = Math.min(there, wanted.value);
      // The same ingredient can be in two groups of a recipe.
      have.measure = { kind: wanted.kind, value: there - used };
      const missing = wanted.value - used;
      if (missing < 1e-6) return [];
      const perUnit = toMeasure(1, unit).value;
      return [{ ...need, source: { ...need.source, quantity: cleanSum(missing / perUnit) } }];
    });

  const lines = combine([...kept, ...typed, ...fresh]);
  const changes: ListChanges = { insert: [], update: [], remove: [] };
  const taken = new Set<string>();
  for (const line of lines) {
    const match = open.find(
      (item) =>
        !taken.has(item.id) &&
        productOf(item).key === line.product.key &&
        (item.quantity === null || toMeasure(item.quantity, item.unit).kind === line.kind),
    );
    if (!match) {
      changes.insert.push(line);
      continue;
    }
    taken.add(match.id);
    if (
      match.quantity !== line.quantity ||
      match.unit !== line.unit ||
      JSON.stringify(match.sources) !== JSON.stringify(line.sources)
    ) {
      changes.update.push({ id: match.id, line });
    }
  }
  changes.remove = open.filter((item) => !taken.has(item.id)).map((item) => item.id);
  return changes;
}
