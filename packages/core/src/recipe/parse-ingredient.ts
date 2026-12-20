import type { IngredientGroup, IngredientLine, Quantity, Unit } from '@kirja/contracts';
import { normalize, similarity, textLanguage } from '../text';
import {
  NUMBER,
  parseNumber,
  parseQuantity,
  QUANTITY,
  formatQuantity,
  mapQuantity,
} from './numbers';
import { findUnit, unitName, units } from './units';

export interface ParsedIngredient {
  quantity: Quantity | null;
  unit: Unit | null;
  name: string;
  preparation: string | null;
  optional: boolean;
  note: string | null;
  /** 0 to 1. Below `UNSURE` the editor marks the line. */
  confidence: number;
}
export const UNSURE = 0.6;

const quantityAtStart = new RegExp(`^(${QUANTITY})(?![\\d/])\\s*`, 'i');
const quantityAtEnd = new RegExp(`[\\s,:]+(${QUANTITY})\\s*([\\p{L}.]+)?$`, 'iu');
const multiplier = new RegExp(`^(\\d+)\\s*[x×]\\s*(?=${NUMBER})`, 'i');

const numberWords: Record<string, number> = {
  ein: 1,
  eine: 1,
  einen: 1,
  einer: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  acht: 8,
  zehn: 10,
  zwölf: 12,
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  eight: 8,
  ten: 10,
  twelve: 12,
  dozen: 12,
  half: 0.5,
  halbe: 0.5,
  halber: 0.5,
  halbes: 0.5,
  halben: 0.5,
  viertel: 0.25,
  quarter: 0.25,
};
const optionalMarks =
  /\s*[,(]?\s*\b(optional|wahlweise|nach belieben|nach wunsch|if desired|if you like)\b\s*\)?/i;
const tasteMarks = /\s*[,(]?\s*\b(nach geschmack|zum abschmecken|to taste)\b\s*\)?/i;
const vagueAmount =
  /^(etwas|ein wenig|ein bisschen|ein paar|einige|some|a little|a few|a bit of)\s+/i;
const roughly =
  /^(ca\.?|circa|etwa|ungefähr|about|approx\.?|approximately|around)\s+(?=[\d½¼¾⅓⅔a-z])/i;
const unitModifier =
  /^(gestrichene[rn]?|gestr\.?|gehäufte[rn]?|geh\.|leicht gehäufte[rn]?|heaped|heaping|level|scant|generous|große?[rns]?|kleine?[rns]?|large|small)\s+/i;

/** Understands one line as people write it in German or English recipes. */
export function parseIngredient(line: string, language: string): ParsedIngredient {
  let rest = line
    .replace(/^\s*(?:[-*•‣▢☐]|\d+\.(?=\s+\D))\s+/u, '')
    .replace(/\s+/g, ' ')
    .trim();
  const notes: string[] = [];
  let confidence = 1;

  const take = (pattern: RegExp): string | null => {
    const match = pattern.exec(rest);
    if (!match) return null;
    rest = `${rest.slice(0, match.index)} ${rest.slice(match.index + match[0].length)}`.trim();
    return match[1]!;
  };

  const optional = take(optionalMarks) !== null;
  const taste = take(tasteMarks);
  if (taste) notes.push(taste.toLowerCase());
  const rough = take(roughly);
  if (rough) notes.push(textLanguage(language) === 'de' ? 'ca.' : 'about');

  let quantity: Quantity | null = null;
  let unit: Unit | null = null;

  const times = multiplier.exec(rest);
  if (times) rest = rest.slice(times[0].length);
  const leading = quantityAtStart.exec(rest);
  if (leading) {
    quantity = parseQuantity(leading[1]!);
    rest = rest.slice(leading[0].length);
  } else {
    const vague = take(vagueAmount);
    if (vague) notes.push(vague.toLowerCase());
    else [quantity, rest] = takeNumberWord(rest, language);
  }
  if (times && quantity !== null) {
    quantity = mapQuantity(quantity, (value) => value * Number(times[1]));
  }

  if (quantity !== null) {
    // "2 (400 g) cans": the size in brackets stands before the unit.
    const size = /^\(([^)]*)\)\s*/.exec(rest);
    if (size) {
      notes.push(size[1]!.trim());
      rest = rest.slice(size[0].length);
    }
    const modifier = unitModifier.exec(rest);
    const afterModifier = modifier ? rest.slice(modifier[0].length) : rest;
    const found = takeUnit(afterModifier, language) ?? takeUnit(rest, language);
    if (found) {
      unit = found.unit;
      if (modifier && found.source === afterModifier) notes.push(modifier[1]!);
      rest = found.rest;
    }
  } else if (!taste) {
    const trailing = quantityAtEnd.exec(rest);
    const trailingUnit = trailing?.[2] ? findUnit(trailing[2], language) : null;
    if (trailing && (trailingUnit || !trailing[2])) {
      quantity = parseQuantity(trailing[1]!);
      unit = trailingUnit;
      rest = rest.slice(0, trailing.index);
    }
  }

  const preparations: string[] = [];
  rest = rest.replace(/\s*\(([^)]*)\)/g, (_, inside: string) => {
    const text = inside.trim();
    // Sizes are remarks, words describe what to do with the ingredient.
    if (text) (/\d/.test(text) ? notes : preparations).push(text);
    return '';
  });
  const comma = rest.search(/,(?!\d)/);
  if (comma > 0) {
    preparations.unshift(rest.slice(comma + 1).trim());
    rest = rest.slice(0, comma);
  }
  let name = rest
    .replace(/^(of|von|vom)\s+/i, '')
    .replace(/[\s:;,.]+$/, '')
    .trim();

  if (name === '') {
    confidence = 0.2;
    name = preparations.shift() ?? line.trim();
  }
  if (/\d/.test(name)) confidence -= 0.5;
  if (name.length > 60 || name.split(' ').length > 7) confidence -= 0.5;
  if (/\b(und|and|oder|or|\+)\s+\d/.test(line)) confidence -= 0.3;

  return {
    quantity,
    unit,
    name,
    preparation: preparations.filter(Boolean).join(', ') || null,
    optional,
    note: notes.join(', ') || null,
    confidence: Math.max(0, confidence),
  };
}

function takeNumberWord(text: string, language: string): [Quantity | null, string] {
  const words = text.split(' ');
  const first = numberWords[words[0]!.toLowerCase()];
  if (first === undefined || words.length < 2) return [null, text];
  // "eine halbe Zwiebel", "half a lemon", "half a dozen eggs"
  const second = numberWords[words[1]!.toLowerCase()];
  if (second !== undefined && words.length > 2) {
    const third = numberWords[words[2]!.toLowerCase()];
    if (third !== undefined && words.length > 3)
      return [first * second * third, words.slice(3).join(' ')];
    return [first * second, words.slice(2).join(' ')];
  }
  // "A" also starts names, so in German only real number words count.
  if (textLanguage(language) === 'de' && /^(a|an)$/i.test(words[0]!)) return [null, text];
  return [first, words.slice(1).join(' ')];
}

function takeUnit(text: string, language: string) {
  const words = text.split(' ');
  for (const length of [2, 1]) {
    if (words.length < length) continue;
    const unit = findUnit(words.slice(0, length).join(' '), language);
    const rest = words.slice(length).join(' ');
    // "2 Stangen" alone is a thing to buy, not a unit without a name.
    if (unit && rest !== '') return { unit, rest, source: text };
  }
  return null;
}

/** Writes a line the way the parser understands it again. */
export function ingredientToText(
  line: Pick<
    IngredientLine,
    'quantity' | 'unit' | 'displayName' | 'preparation' | 'optional' | 'note'
  >,
  language: string,
): string {
  const { quantity, unit } = line;
  const parts: string[] = [];
  if (quantity !== null) {
    parts.push(formatQuantity(quantity, language, unit === null || units[unit].fraction === true));
    if (unit) parts.push(unitName(unit, quantity, language));
  }
  parts.push(line.displayName);
  let text = parts.join(' ');
  if (line.note) text += ` (${line.note})`;
  if (line.preparation) text += `, ${line.preparation}`;
  if (line.optional) text += ' (optional)';
  return text;
}

export interface ParsedGroup {
  name: string | null;
  items: { text: string; parsed: ParsedIngredient }[];
}

const heading = /^(?:#+\s*(.+)|(.+):|((?:für|for)\s+(?:den|die|das|the)\s+.+))$/i;

/** Splits a text with one ingredient per line into groups. "Teig:" or "Für den Teig" starts one. */
export function parseIngredientText(text: string, language: string): ParsedGroup[] {
  const groups: ParsedGroup[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '') continue;
    const title = /^\d/.test(line) ? null : heading.exec(line);
    if (title) {
      groups.push({ name: (title[1] ?? title[2] ?? title[3])!.trim(), items: [] });
      continue;
    }
    if (groups.length === 0) groups.push({ name: null, items: [] });
    groups.at(-1)!.items.push({ text: line, parsed: parseIngredient(line, language) });
  }
  return groups;
}

export function ingredientsToText(groups: readonly IngredientGroup[], language: string): string {
  return groups
    .map(({ name, items }) =>
      [
        ...(name ? [`${name}:`] : []),
        ...items.map((item) => ingredientToText(item, language)),
      ].join('\n'),
    )
    .join('\n\n');
}

/**
 * Turns an edited text back into ingredient lines. Lines that are still there keep their id and
 * catalog entry, so that versions stay comparable.
 */
export function toIngredientGroups(
  parsed: readonly ParsedGroup[],
  previous: readonly IngredientGroup[],
  language: string,
  newId: () => string,
): IngredientGroup[] {
  const unused = previous.flatMap((group) => group.items);
  const claim = (matches: (line: IngredientLine) => boolean) => {
    const index = unused.findIndex(matches);
    return index < 0 ? undefined : unused.splice(index, 1)[0];
  };
  const all = parsed.flatMap((group) => group.items);
  const found = new Map<ParsedGroup['items'][number], IngredientLine>();
  // Certain matches first, so that a renamed line cannot take the id of an unchanged one.
  const rules: ((item: ParsedGroup['items'][number], line: IngredientLine) => boolean)[] = [
    (item, line) => ingredientToText(line, language) === item.text,
    (item, line) => normalize(line.displayName) === normalize(item.parsed.name),
    (item, line) => similarity(line.displayName, item.parsed.name) > 0.6,
  ];
  for (const rule of rules) {
    for (const item of all) {
      if (found.has(item)) continue;
      const line = claim((candidate) => rule(item, candidate));
      if (line) found.set(item, line);
    }
  }
  return parsed.map(({ name, items }) => ({
    name,
    items: items.map((item) => {
      const old = found.get(item);
      if (old && ingredientToText(old, language) === item.text) return old;
      const { quantity, unit, name: displayName, preparation, optional, note } = item.parsed;
      const sameThing = old && normalize(old.displayName) === normalize(displayName);
      return {
        id: old?.id ?? newId(),
        quantity,
        unit,
        ingredientId: sameThing ? old.ingredientId : null,
        displayName,
        preparation,
        optional,
        note,
      };
    }),
  }));
}

/** Whether the text is a plain number, for fields that accept "1½". */
export const parseAmountInput = (text: string): number | null => parseNumber(text);
