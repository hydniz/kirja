import type { IngredientFlag } from '@kirja/contracts';
import { joined, normalize } from '../text';

export interface NamedIngredient {
  names: { de: string | null; en: string | null; aliases: string[] };
}

/** Endings that only change the number or case, "Karotten" and "Karotte". */
const stem = (word: string) =>
  word.length > 4 ? word.replace(/(?:ies|oes|es|en|er|n|s|e)$/, '') : word.replace(/s$/, '');
export const stemAll = (text: string) => normalize(text).split(' ').map(stem).join(' ');
/** The same for "Basmati Reis" and "Basmatireis". */
export const stemJoined = (text: string) => stem(joined(text));

/** Whether a name is one of the names of an entry, apart from number and case. */
export function sameName(name: string, { de, en, aliases }: NamedIngredient['names']): boolean {
  const wanted = stemAll(name);
  const together = stemJoined(name);
  return [de, en, ...aliases].some(
    (known) => known !== null && (stemAll(known) === wanted || stemJoined(known) === together),
  );
}

/** Whether a name was given to an entry on purpose, while a second one is only similar to it. */
export const isMoreExact = (
  name: string,
  entry: NamedIngredient,
  other: NamedIngredient['names'],
): boolean => sameName(name, entry.names) && !sameName(name, other);

/**
 * Finds catalog entries by name. Built once for a catalog, because the editor asks for every
 * line on every key press.
 */
export class IngredientIndex<T extends NamedIngredient> {
  private readonly exact = new Map<string, T>();
  private readonly stems = new Map<string, T>();
  private readonly together = new Map<string, T>();

  constructor(entries: Iterable<T>) {
    for (const entry of entries) {
      const { de, en, aliases } = entry.names;
      for (const name of [de, en, ...aliases]) {
        if (!name) continue;
        const key = normalize(name);
        if (!this.exact.has(key)) this.exact.set(key, entry);
        const stemmed = stemAll(name);
        if (!this.stems.has(stemmed)) this.stems.set(stemmed, entry);
        const together = stemJoined(name);
        if (!this.together.has(together)) this.together.set(together, entry);
      }
    }
  }

  find(name: string): T | null {
    const key = normalize(name);
    if (key === '') return null;
    const direct =
      this.exact.get(key) ?? this.stems.get(stemAll(name)) ?? this.together.get(stemJoined(name));
    if (direct) return direct;
    const words = key.split(' ');
    // "gute weiche Butter" and "frische rote Paprika": the longest known end of the name counts.
    for (let from = 1; from < words.length; from += 1) {
      const rest = words.slice(from).join(' ');
      const match = this.exact.get(rest) ?? this.stems.get(stemAll(rest));
      if (match) return match;
    }
    // "Tomaten in Stücken", "butter at room temperature"
    for (let to = words.length - 1; to > 0; to -= 1) {
      const start = words.slice(0, to).join(' ');
      const match = this.exact.get(start) ?? this.stems.get(stemAll(start));
      if (match) return match;
    }
    return this.findCompound(words.at(-1)!);
  }

  /** German compounds end with the thing they are: "Buchweizenmehl" is a kind of "Mehl". */
  private findCompound(word: string): T | null {
    for (let from = 3; from <= word.length - 4; from += 1) {
      const rest = word.slice(from);
      const match = this.exact.get(rest) ?? this.stems.get(stem(rest));
      if (match) return match;
    }
    return null;
  }
}

const withoutFlags: [RegExp, IngredientFlag[]][] = [
  [
    /\b(vegan\w*|pflanzlich\w*|plant based|plant)\b/,
    ['meat', 'fish', 'animal', 'dairy', 'lactose', 'egg'],
  ],
  [/\b(vegetarisch\w*|vegetarian)\b/, ['meat', 'fish']],
  [/\b(glutenfrei\w*|gluten free)\b/, ['gluten']],
  [/\b(laktosefrei\w*|lactose free)\b/, ['lactose']],
  [/\b(alkoholfrei\w*|alcohol free|non alcoholic)\b/, ['alcohol']],
];

/** What an ingredient contains, taking words like "vegan" or "glutenfrei" in its name seriously. */
export function flagsOf(name: string, catalogFlags: readonly IngredientFlag[]): IngredientFlag[] {
  const text = normalize(name);
  const removed = withoutFlags.filter(([word]) => word.test(text)).flatMap(([, flags]) => flags);
  return catalogFlags.filter((flag) => !removed.includes(flag));
}
