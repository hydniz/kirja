import type { Ingredient, IngredientFlag, Quantity, Unit } from '@kirja/contracts';
import { baseIndex, type Aisle, type BaseIngredient } from '../catalog/base-ingredients';
import { flagsOf, IngredientIndex, sameName, stemAll } from '../catalog/match';
import { upperEnd } from '../recipe/numbers';
import { units } from '../recipe/units';
import { normalize } from '../text';

/** Something that is bought, kept and used, whatever a recipe calls it. */
export interface Product {
  /** Equal for everything that goes into one line of the shopping list. */
  key: string;
  /** Entry in the catalog of the household. */
  ingredientId: string | null;
  baseKey: string | null;
  /** The catalog knows it by this name, not only something similar. */
  isKnown: boolean;
  name: string;
  aisle: string;
  flags: IngredientFlag[];
  densityGPerMl: number | null;
  pieceWeightG: number | null;
  isLiquid: boolean;
  perishability: 'low' | 'medium' | 'high';
}

type CatalogEntry = Pick<
  Ingredient,
  | 'id'
  | 'baseKey'
  | 'names'
  | 'aisle'
  | 'flags'
  | 'densityGPerMl'
  | 'pieceWeightG'
  | 'perishability'
  | 'defaultUnit'
>;

/** Words that say which one to take, not what it is: "große reife Tomaten" are tomatoes. */
const qualities =
  /\b(frisch|gross|klein|mittelgross|reif|weich|kalt|warm|gut|bio|fresh|large|small|medium|ripe|soft|cold|warm|good|organic)(e[rnsm]?)?\b/g;
const withoutQualities = (normalized: string) =>
  normalized.replace(qualities, ' ').replace(/\s+/g, ' ').trim() || normalized;

/** Finds the product behind a name, first in the catalog of the household, then the built-in one. */
export class ProductCatalog {
  private readonly byId: ReadonlyMap<string, CatalogEntry>;
  private readonly index: IngredientIndex<CatalogEntry>;

  constructor(
    own: readonly CatalogEntry[],
    private readonly language: 'de' | 'en',
  ) {
    this.byId = new Map(own.map((entry) => [entry.id, entry]));
    this.index = new IngredientIndex(own);
  }

  find(name: string, ingredientId: string | null = null): Product {
    const linked = ingredientId ? this.byId.get(ingredientId) : undefined;
    const base = baseIndex.find(name);
    const known = linked ?? this.index.find(name);
    // "Sojamilch" ends like "Milch". The built-in catalog knows better than a loose match.
    const own =
      known && (known === linked || !base || !known.baseKey || known.baseKey === base.key)
        ? known
        : ([...this.byId.values()].find((entry) => base && entry.baseKey === base.key) ?? null);
    return this.describe(name, own ?? null, base);
  }

  private describe(name: string, own: CatalogEntry | null, base: BaseIngredient | null): Product {
    const plain = withoutQualities(normalize(name));
    const stem = stemAll(plain);
    const entry = own ?? base;
    if (!entry) {
      return {
        key: `name:${stem}`,
        ingredientId: null,
        baseKey: null,
        isKnown: false,
        name,
        aisle: 'other' satisfies Aisle,
        flags: [],
        densityGPerMl: null,
        pieceWeightG: null,
        isLiquid: false,
        perishability: 'low',
      };
    }
    const names = own ? own.names : { de: base!.de, en: base!.en, aliases: base!.aliases };
    // "Buchweizenmehl" is found as flour, but nobody wants the two added up.
    const isExact = sameName(name, names) || sameName(plain, names);
    const baseKey = own ? own.baseKey : base!.key;
    const identity = baseKey ? `base:${baseKey}` : `own:${own!.id}`;
    return {
      key: isExact ? identity : `${identity}:${stem}`,
      ingredientId: own?.id ?? null,
      baseKey,
      isKnown: isExact,
      name: isExact ? (names[this.language] ?? names.de ?? names.en ?? name) : name,
      aisle: entry.aisle,
      flags: flagsOf(name, entry.flags),
      densityGPerMl: entry.densityGPerMl,
      pieceWeightG: entry.pieceWeightG,
      isLiquid: entry.defaultUnit === 'ml' || entry.defaultUnit === 'l',
      perishability: entry.perishability,
    };
  }
}

/** Amounts of one kind can be added up: grams, milliliters, or the same thing counted. */
export type Kind = 'mass' | 'volume' | Exclude<Unit, 'g' | 'kg'>;

export interface Measure {
  kind: Kind;
  /** Grams, milliliters or a count. */
  value: number;
}

export function toMeasure(quantity: Quantity, unit: Unit | null): Measure {
  // The upper end of "2-3 onions", so that nothing is missing in the end.
  const value = upperEnd(quantity);
  const info = unit ? units[unit] : null;
  if (info?.base && info.kind !== 'count') {
    return { kind: info.kind, value: value * info.base };
  }
  return { kind: (unit ?? 'piece') as Kind, value };
}

/** The unit an amount of a kind is written in. */
export const unitOf = (kind: Kind): Unit | null =>
  kind === 'mass' ? 'g' : kind === 'volume' ? 'ml' : kind === 'piece' ? null : kind;

type Conversion = Pick<Product, 'densityGPerMl' | 'pieceWeightG'>;

/** Null when nothing is known that leads from one kind to the other. */
export function convertMeasure(
  { kind, value }: Measure,
  to: Kind,
  { densityGPerMl, pieceWeightG }: Conversion,
): number | null {
  if (kind === to) return value;
  const grams =
    kind === 'mass'
      ? value
      : kind === 'volume' && densityGPerMl
        ? value * densityGPerMl
        : kind === 'piece' && pieceWeightG
          ? value * pieceWeightG
          : null;
  if (grams === null) return null;
  if (to === 'mass') return grams;
  if (to === 'volume') return densityGPerMl ? grams / densityGPerMl : null;
  if (to === 'piece') return pieceWeightG ? grams / pieceWeightG : null;
  return null;
}

/** Without the noise of adding up decimals. */
export const cleanSum = (value: number): number => Math.round(value * 1e6) / 1e6;
