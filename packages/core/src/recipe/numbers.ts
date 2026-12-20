import type { Quantity } from '@kirja/contracts';

const fractions: Record<string, number> = {
  '½': 1 / 2,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅕': 1 / 5,
  '⅖': 2 / 5,
  '⅗': 3 / 5,
  '⅘': 4 / 5,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
};
const glyphs = Object.keys(fractions).join('');

/** A single number: "1½", "1 1/2", "3/4", "2,5", "1.500" (German) or "1,500" (English). */
export const NUMBER = `(?:\\d+\\s*[${glyphs}]|\\d+\\s+\\d+\\s*[/⁄]\\s*\\d+|\\d+\\s*[/⁄]\\s*\\d+|[${glyphs}]|\\d+(?:[.,]\\d+)*)`;
/** A number or a range. Dashes of all kinds are understood, Kirja itself writes a hyphen. */
export const QUANTITY = `${NUMBER}(?:\\s*(?:-|\\u2010|\\u2011|\\u2012|\\u2013|\\u2014|bis(?:\\s+zu)?|to)\\s*${NUMBER})?`;

export function parseNumber(text: string): number | null {
  const value = text.trim();
  const mixed = new RegExp(`^(\\d+)?\\s*([${glyphs}])$`).exec(value);
  if (mixed) return Number(mixed[1] ?? 0) + fractions[mixed[2]!]!;
  const division = /^(?:(\d+)\s+)?(\d+)\s*[/⁄]\s*(\d+)$/.exec(value);
  if (division) {
    const denominator = Number(division[3]);
    return denominator === 0 ? null : Number(division[1] ?? 0) + Number(division[2]) / denominator;
  }
  // A separator followed by exactly three digits groups thousands, "1.500 g" and "1,500 g".
  if (/^[1-9]\d{0,2}([.,]\d{3})+$/.test(value)) return Number(value.replace(/[.,]/g, ''));
  const decimal = /^(\d+)(?:[.,](\d+))?$/.exec(value);
  return decimal ? Number(`${decimal[1]}.${decimal[2] ?? 0}`) : null;
}

export function parseQuantity(text: string): Quantity | null {
  const range = new RegExp(
    `^(${NUMBER})\\s*(?:[-\\u2010-\\u2014]|bis(?:\\s+zu)?|to)\\s*(${NUMBER})$`,
    'i',
  ).exec(text.trim());
  if (!range) return parseNumber(text);
  const min = parseNumber(range[1]!);
  const max = parseNumber(range[2]!);
  if (min === null || max === null) return null;
  if (min === max) return min;
  return min < max ? { min, max } : { min: max, max: min };
}

export const mapQuantity = (quantity: Quantity, change: (value: number) => number): Quantity =>
  typeof quantity === 'number'
    ? change(quantity)
    : { min: change(quantity.min), max: change(quantity.max) };

export const upperEnd = (quantity: Quantity): number =>
  typeof quantity === 'number' ? quantity : quantity.max;

const shownFractions: [number, string][] = [
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
];

/** "1½" for spoons and pieces, "0,5" or "0.5" for everything that is weighed or measured. */
export function formatNumber(value: number, language: string, asFraction: boolean): string {
  if (asFraction) {
    const whole = Math.floor(value + 0.02);
    const rest = value - whole;
    if (rest < 0.02) return String(whole);
    const match = shownFractions.find(([size]) => Math.abs(size - rest) < 0.02);
    if (match) return `${whole === 0 ? '' : whole}${match[1]}`;
  }
  return new Intl.NumberFormat(language, {
    maximumFractionDigits: value < 10 ? 2 : 1,
    useGrouping: false,
  }).format(value);
}

export function formatQuantity(quantity: Quantity, language: string, asFraction: boolean): string {
  if (typeof quantity === 'number') return formatNumber(quantity, language, asFraction);
  return `${formatNumber(quantity.min, language, asFraction)}-${formatNumber(quantity.max, language, asFraction)}`;
}
