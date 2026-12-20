import type { Quantity, Unit } from '@kirja/contracts';
import { textLanguage, type TextLanguage } from '../text';
import { formatQuantity, mapQuantity, upperEnd } from './numbers';

export type UnitSystem = 'metric' | 'imperial';
type Kind = 'mass' | 'volume' | 'count';

interface UnitInfo {
  kind: Kind;
  /** Grams or milliliters. */
  base?: number;
  /** Units of only one system are converted for people who use the other one. */
  system?: UnitSystem;
  /** Shown as "1½" and not as "1,5". */
  fraction?: boolean;
  /** Singular and plural as displayed, then further spellings the parser knows. */
  de: readonly string[];
  en: readonly string[];
}

export const units: Record<Unit, UnitInfo> = {
  g: {
    kind: 'mass',
    base: 1,
    system: 'metric',
    de: ['g', 'g', 'gr', 'gramm'],
    en: ['g', 'g', 'gr', 'gram', 'grams'],
  },
  kg: {
    kind: 'mass',
    base: 1000,
    system: 'metric',
    de: ['kg', 'kg', 'kilo', 'kilogramm'],
    en: ['kg', 'kg', 'kilo', 'kilos', 'kilogram', 'kilograms'],
  },
  mg: {
    kind: 'mass',
    base: 0.001,
    system: 'metric',
    de: ['mg', 'mg', 'milligramm'],
    en: ['mg', 'mg', 'milligram', 'milligrams'],
  },
  ml: {
    kind: 'volume',
    base: 1,
    system: 'metric',
    de: ['ml', 'ml', 'milliliter'],
    en: ['ml', 'ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres'],
  },
  cl: {
    kind: 'volume',
    base: 10,
    system: 'metric',
    de: ['cl', 'cl', 'zentiliter'],
    en: ['cl', 'cl', 'centiliter', 'centiliters', 'centilitres'],
  },
  dl: {
    kind: 'volume',
    base: 100,
    system: 'metric',
    de: ['dl', 'dl', 'deziliter'],
    en: ['dl', 'dl', 'deciliter', 'deciliters', 'decilitres'],
  },
  l: {
    kind: 'volume',
    base: 1000,
    system: 'metric',
    de: ['l', 'l', 'liter', 'ltr'],
    en: ['l', 'l', 'liter', 'liters', 'litre', 'litres'],
  },
  oz: {
    kind: 'mass',
    base: 28.3495,
    system: 'imperial',
    de: ['oz', 'oz', 'unze', 'unzen'],
    en: ['oz', 'oz', 'ounce', 'ounces'],
  },
  lb: {
    kind: 'mass',
    base: 453.592,
    system: 'imperial',
    fraction: true,
    de: ['lb', 'lb', 'lbs'],
    en: ['lb', 'lb', 'lbs', 'pound', 'pounds'],
  },
  fl_oz: {
    kind: 'volume',
    base: 29.5735,
    system: 'imperial',
    de: ['fl oz', 'fl oz'],
    en: ['fl oz', 'fl oz', 'fluid ounce', 'fluid ounces'],
  },
  cup: {
    kind: 'volume',
    base: 236.588,
    system: 'imperial',
    fraction: true,
    de: ['Tasse', 'Tassen', 'cup', 'cups'],
    en: ['cup', 'cups', 'c'],
  },
  pint: {
    kind: 'volume',
    base: 473.176,
    system: 'imperial',
    fraction: true,
    de: ['Pint', 'Pints'],
    en: ['pint', 'pints', 'pt'],
  },
  quart: {
    kind: 'volume',
    base: 946.353,
    system: 'imperial',
    fraction: true,
    de: ['Quart', 'Quarts'],
    en: ['quart', 'quarts', 'qt', 'qts'],
  },
  tbsp: {
    kind: 'volume',
    base: 15,
    fraction: true,
    de: ['EL', 'EL', 'essl', 'esslöffel', 'eßlöffel', 'tbsp'],
    en: ['tbsp', 'tbsp', 'tbsps', 'tbs', 'tablespoon', 'tablespoons'],
  },
  tsp: {
    kind: 'volume',
    base: 5,
    fraction: true,
    de: ['TL', 'TL', 'teel', 'teelöffel', 'tsp'],
    en: ['tsp', 'tsp', 'tsps', 'teaspoon', 'teaspoons'],
  },
  knife_tip: {
    kind: 'count',
    fraction: true,
    de: ['Msp.', 'Msp.', 'msp', 'messerspitze', 'messerspitzen'],
    en: ['knife tip', 'knife tips'],
  },
  pinch: { kind: 'count', fraction: true, de: ['Prise', 'Prisen', 'pr'], en: ['pinch', 'pinches'] },
  dash: {
    kind: 'count',
    fraction: true,
    de: ['Spritzer', 'Spritzer', 'schuss', 'schuß'],
    en: ['dash', 'dashes', 'splash', 'splashes'],
  },
  drop: { kind: 'count', de: ['Tropfen', 'Tropfen'], en: ['drop', 'drops'] },
  handful: {
    kind: 'count',
    fraction: true,
    de: ['Handvoll', 'Handvoll', 'hand voll'],
    en: ['handful', 'handfuls'],
  },
  piece: {
    kind: 'count',
    fraction: true,
    de: ['Stück', 'Stück', 'stk', 'stücke', 'st'],
    en: ['piece', 'pieces', 'pc', 'pcs'],
  },
  bunch: {
    kind: 'count',
    fraction: true,
    de: ['Bund', 'Bund', 'bd', 'bünde', 'bündel'],
    en: ['bunch', 'bunches'],
  },
  clove: { kind: 'count', fraction: true, de: ['Zehe', 'Zehen'], en: ['clove', 'cloves'] },
  can: {
    kind: 'count',
    fraction: true,
    de: ['Dose', 'Dosen', 'büchse', 'büchsen'],
    en: ['can', 'cans', 'tin', 'tins'],
  },
  pack: {
    kind: 'count',
    fraction: true,
    de: [
      'Packung',
      'Packungen',
      'pck',
      'pkg',
      'päckchen',
      'pack',
      'beutel',
      'tüte',
      'tüten',
      'paket',
      'pakete',
    ],
    en: [
      'pack',
      'packs',
      'package',
      'packages',
      'packet',
      'packets',
      'pkg',
      'bag',
      'bags',
      'sachet',
      'sachets',
    ],
  },
  cube: { kind: 'count', fraction: true, de: ['Würfel', 'Würfel'], en: ['cube', 'cubes'] },
  tub: {
    kind: 'count',
    fraction: true,
    de: ['Becher', 'Becher'],
    en: ['tub', 'tubs', 'container', 'containers'],
  },
  slice: {
    kind: 'count',
    fraction: true,
    de: ['Scheibe', 'Scheiben', 'scheibchen'],
    en: ['slice', 'slices'],
  },
  sprig: {
    kind: 'count',
    fraction: true,
    de: ['Zweig', 'Zweige', 'stiel', 'stiele', 'zweiglein'],
    en: ['sprig', 'sprigs'],
  },
  stalk: {
    kind: 'count',
    fraction: true,
    de: ['Stange', 'Stangen', 'stängel', 'stengel'],
    en: ['stalk', 'stalks', 'stick', 'sticks', 'rib', 'ribs'],
  },
  leaf: { kind: 'count', de: ['Blatt', 'Blätter'], en: ['leaf', 'leaves'] },
  head: { kind: 'count', fraction: true, de: ['Kopf', 'Köpfe'], en: ['head', 'heads'] },
  sheet: { kind: 'count', fraction: true, de: ['Platte', 'Platten'], en: ['sheet', 'sheets'] },
  bottle: { kind: 'count', fraction: true, de: ['Flasche', 'Flaschen'], en: ['bottle', 'bottles'] },
  jar: {
    kind: 'count',
    fraction: true,
    de: ['Glas', 'Gläser'],
    en: ['jar', 'jars', 'glass', 'glasses'],
  },
  cm: {
    kind: 'count',
    fraction: true,
    de: ['cm', 'cm', 'zentimeter'],
    en: ['cm', 'cm', 'centimeter', 'centimeters'],
  },
};

function spellings(language: TextLanguage): Map<string, Unit> {
  const known = new Map<string, Unit>();
  const other = language === 'de' ? 'en' : 'de';
  // The language of the text wins where both use the same word.
  for (const source of [language, other] as const) {
    for (const [code, info] of Object.entries(units) as [Unit, UnitInfo][]) {
      for (const spelling of info[source]) {
        const key = spelling.toLowerCase().replace(/\.$/, '');
        if (!known.has(key)) known.set(key, code);
      }
    }
  }
  return known;
}
const bySpelling = { de: spellings('de'), en: spellings('en') };

/** Unit for a word as written. "T" and "t" are the only ones where upper case matters. */
export function findUnit(word: string, language: string): Unit | null {
  const text = word.replace(/\.$/, '');
  if (textLanguage(language) === 'en') {
    if (text === 'T') return 'tbsp';
    if (text === 't') return 'tsp';
  }
  return bySpelling[textLanguage(language)].get(text.toLowerCase()) ?? null;
}

export function unitName(unit: Unit, quantity: Quantity | null, language: string): string {
  const [one, many] = units[unit][textLanguage(language)];
  return quantity !== null && upperEnd(quantity) > 1 ? many! : one!;
}

export interface Amount {
  quantity: Quantity;
  unit: Unit | null;
}

/** Grams or milliliters. Null for units like "bunch" that cannot be compared. */
export function toBase({ quantity, unit }: Amount) {
  const info = unit ? units[unit] : undefined;
  if (!info?.base || info.kind === 'count') return null;
  return { kind: info.kind, quantity: mapQuantity(quantity, (value) => value * info.base!) };
}

const inUnit = (base: Quantity, unit: Unit): Amount => ({
  quantity: mapQuantity(base, (value) => value / units[unit].base!),
  unit,
});

/** "1500 g" becomes "1,5 kg", "0,2 l" becomes "200 ml". Spoons and the like stay. */
export function tidy(amount: Amount): Amount {
  const base = toBase(amount);
  if (!base || units[amount.unit!].system !== 'metric') return amount;
  const large = upperEnd(base.quantity) >= 1000;
  if (base.kind === 'mass') {
    if (!large && upperEnd(base.quantity) < 1) return amount;
    return inUnit(base.quantity, large ? 'kg' : 'g');
  }
  return inUnit(base.quantity, large ? 'l' : 'ml');
}

export interface ConversionHints {
  densityGPerMl?: number | null;
  isLiquid?: boolean;
}

/**
 * Shows an amount in the units a person uses. Amounts that work in every kitchen, such as
 * spoons, pinches and pieces, are never converted.
 */
export function convert(amount: Amount, system: UnitSystem, hints: ConversionHints = {}): Amount {
  const own = amount.unit ? units[amount.unit].system : undefined;
  if (!own) return amount;
  if (own === system) return system === 'metric' ? tidy(amount) : amount;
  const base = toBase(amount)!;
  const { densityGPerMl, isLiquid } = hints;
  if (system === 'metric') {
    // A cup of flour is easier to weigh than to measure in milliliters.
    if (base.kind === 'volume' && densityGPerMl && !isLiquid) {
      return tidy({ quantity: mapQuantity(base.quantity, (ml) => ml * densityGPerMl), unit: 'g' });
    }
    return tidy({ quantity: base.quantity, unit: base.kind === 'mass' ? 'g' : 'ml' });
  }
  const size = upperEnd(base.quantity);
  if (base.kind === 'mass') return inUnit(base.quantity, size >= units.lb.base! ? 'lb' : 'oz');
  if (size < 15) return inUnit(base.quantity, 'tsp');
  return inUnit(base.quantity, size < 59 ? 'tbsp' : 'cup');
}

export function formatAmount({ quantity, unit }: Amount, language: string): string {
  const asFraction = unit === null || units[unit].fraction === true;
  const number = formatQuantity(quantity, language, asFraction);
  return unit ? `${number} ${unitName(unit, quantity, language)}` : number;
}
