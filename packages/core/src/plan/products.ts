import type {
  Energy,
  Ingredient,
  IngredientFlag,
  Price,
  Quantity,
  Staple,
  Unit,
} from '@kirja/contracts';
import {
  baseIndex,
  baseIngredients,
  type Aisle,
  type BaseIngredient,
} from '../catalog/base-ingredients';
import { flagsOf, IngredientIndex, isMoreExact, sameName, stemJoined } from '../catalog/match';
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
  /** "Eier" for "Ei", where the catalog knows it. */
  plural: string | null;
  aisle: string;
  flags: IngredientFlag[];
  densityGPerMl: number | null;
  pieceWeightG: number | null;
  isLiquid: boolean;
  perishability: 'low' | 'medium' | 'high';
  /** Unit it is usually bought in. */
  defaultUnit: Unit | null;
  /** Null as well when only something similar has one. */
  price: Price | null;
  energy: Energy | null;
  /** What the built-in catalog says. Only counts while the household knows nothing better. */
  typicalEnergy: Energy | null;
  /** Set when it should always be at home. */
  staple: Staple | null;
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
  | 'origin'
> &
  Partial<Pick<Ingredient, 'price' | 'energy' | 'staple'>>;

/** Words that say which one to take, not what it is: "große reife Tomaten" are tomatoes. */
const qualities =
  /\b(frisch|gross|klein|mittelgross|reif|weich|kalt|warm|gut|bio|fresh|large|small|medium|ripe|soft|cold|warm|good|organic)(e[rnsm]?)?\b/g;
export const withoutQualities = (normalized: string) =>
  normalized.replace(qualities, ' ').replace(/\s+/g, ' ').trim() || normalized;

const plain = (name: string) => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

/** Finds "Eier" among the other names of "Ei", "Äpfel" for "Apfel" and "cherries" for "cherry". */
export function pluralOf(name: string, aliases: readonly string[]): string | null {
  const singular = plain(name);
  const stem = singular.replace(/(y|e)$/, '');
  const found = aliases.find((alias) => {
    const other = plain(alias);
    return other === singular
      ? /[äöü]/i.test(alias) && !/[äöü]/i.test(name)
      : other.startsWith(stem) && /^(e|n|en|er|s|es|ies)$/.test(other.slice(stem.length));
  });
  return found ? matchCase(found, name) : null;
}

/** Aliases are written the way they stand in a sentence: "red onions" for "Red onion". */
const matchCase = (text: string, model: string) =>
  model.charAt(0) === model.charAt(0).toUpperCase()
    ? text.charAt(0).toUpperCase() + text.slice(1)
    : text;

/** The name next to an amount: "1 Ei", "6 Eier", "1 Dose Tomaten". */
export const nameWithAmount = (
  { name, plural }: Pick<Product, 'name' | 'plural'>,
  quantity: number | null,
  unit: Unit | null,
): string =>
  plural && quantity !== null && (quantity > 1 || (unit !== null && unit !== 'piece'))
    ? plural
    : name;

/** Finds the product behind a name, first in the catalog of the household, then the built-in one. */
export class ProductCatalog {
  private readonly byId: ReadonlyMap<string, CatalogEntry>;
  private readonly index: IngredientIndex<CatalogEntry>;
  /** Entries of the household that are not copies of built-in ones. */
  private readonly custom: IngredientIndex<CatalogEntry>;

  constructor(
    own: readonly CatalogEntry[],
    private readonly language: 'de' | 'en',
  ) {
    this.byId = new Map(own.map((entry) => [entry.id, entry]));
    this.index = new IngredientIndex(own);
    this.custom = new IngredientIndex(own.filter((entry) => entry.baseKey === null));
  }

  find(name: string, ingredientId: string | null = null): Product {
    const { own, base } = this.lookup(name, ingredientId);
    return this.describe(name, own, base);
  }

  /** The entries a name belongs to. What the household wrote itself counts before the rest. */
  lookup(
    name: string,
    ingredientId: string | null = null,
  ): { own: CatalogEntry | null; base: BaseIngredient | null } {
    const linked = ingredientId ? this.byId.get(ingredientId) : undefined;
    const base = baseIndex.find(name);
    if (linked?.baseKey !== null) {
      // An own "Reis" also replaces the built-in one behind "Basmatireis".
      const custom =
        this.customNamed(name) ??
        (base && (this.customNamed(base.de) ?? this.customNamed(base.en)));
      if (custom) return { own: custom, base };
    }
    const known = linked ?? this.index.find(name);
    // "Sojamilch" ends like "Milch". The built-in catalog knows better than a loose match.
    const own =
      known &&
      (known === linked ||
        !base ||
        !known.baseKey ||
        known.baseKey === base.key ||
        isMoreExact(name, known, base))
        ? known
        : ([...this.byId.values()].find((entry) => base && entry.baseKey === base.key) ?? null);
    return { own: own ?? null, base };
  }

  private customNamed(name: string): CatalogEntry | null {
    const entry = this.custom.find(name);
    if (!entry) return null;
    const plain = withoutQualities(normalize(name));
    return sameName(name, entry.names) || sameName(plain, entry.names) ? entry : null;
  }

  /** All names in one language, for suggestions while typing. */
  names(language: 'de' | 'en' = this.language): string[] {
    // Aliases do not say their language, but German nouns start with a capital letter.
    const isSpoken = (alias: string) => /^\p{Lu}/u.test(alias) === (language === 'de');
    return [...[...this.byId.values()].map((entry) => entry.names), ...baseIngredients]
      .flatMap((entry) => [entry[language], ...entry.aliases.filter(isSpoken)])
      .filter((name) => name !== null);
  }

  private describe(name: string, own: CatalogEntry | null, base: BaseIngredient | null): Product {
    const plain = withoutQualities(normalize(name));
    const stem = stemJoined(plain);
    const entry = own ?? base;
    if (!entry) {
      return {
        key: `name:${stem}`,
        ingredientId: null,
        baseKey: null,
        isKnown: false,
        name,
        plural: null,
        aisle: 'other' satisfies Aisle,
        flags: [],
        densityGPerMl: null,
        pieceWeightG: null,
        isLiquid: false,
        perishability: 'low',
        defaultUnit: null,
        price: null,
        energy: null,
        typicalEnergy: null,
        staple: null,
      };
    }
    const names = own ? own.names : { de: base!.de, en: base!.en, aliases: base!.aliases };
    // "Buchweizenmehl" is found as flour, but nobody wants the two added up.
    const isExact = sameName(name, names) || sameName(plain, names);
    const baseKey = own ? own.baseKey : base!.key;
    const shown = isExact ? (names[this.language] ?? names.de ?? names.en ?? name) : name;
    const identity = baseKey ? `base:${baseKey}` : `own:${own!.id}`;
    return {
      key: isExact ? identity : `${identity}:${stem}`,
      ingredientId: own?.id ?? null,
      baseKey,
      isKnown: isExact,
      name: shown,
      plural: isExact ? pluralOf(shown, names.aliases) : null,
      aisle: entry.aisle,
      flags: flagsOf(name, entry.flags),
      densityGPerMl: entry.densityGPerMl,
      pieceWeightG: entry.pieceWeightG,
      isLiquid: entry.defaultUnit === 'ml' || entry.defaultUnit === 'l',
      perishability: entry.perishability,
      defaultUnit: entry.defaultUnit,
      price: (isExact && own?.price) || null,
      energy: (isExact && own?.energy) || null,
      typicalEnergy: (isExact && typicalEnergyOf([name, plain], own, base)) || null,
      staple: (isExact && own?.staple) || null,
    };
  }
}

/** An own entry keeps the value of the built-in one it is a copy of or shares its name with. */
function typicalEnergyOf(
  spellings: readonly string[],
  own: CatalogEntry | null,
  base: BaseIngredient | null,
): Energy | null {
  if (own?.baseKey) {
    return baseIngredients.find(({ key }) => key === own.baseKey)?.typicalEnergy ?? null;
  }
  if (!base) return null;
  const { de, en, aliases, typicalEnergy } = base;
  return spellings.some((name) => sameName(name, { de, en, aliases })) ? typicalEnergy : null;
}

/** What is known about this product, or else what is typical. */
export const energyOf = (product: Pick<Product, 'energy' | 'typicalEnergy'>): Energy | null =>
  product.energy ?? product.typicalEnergy;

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
