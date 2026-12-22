/** Texts Kirja writes itself exist in these languages. Recipe texts can be in any. */
export type TextLanguage = 'de' | 'en';

/** Parsing rules exist for German and English, other languages use the English ones. */
export const textLanguage = (language: string): TextLanguage =>
  language.toLowerCase().startsWith('de') ? 'de' : 'en';

/** Lower case without accents, so that "Crème fraîche" is found by "creme". Umlauts are spelled out. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** "Basmati Reis", "Basmati-Reis" and "Basmatireis" are all the same here. */
export const joined = (text: string): string => normalize(text).replaceAll(' ', '');

/** From this length on a word is also found across the spaces of a text. */
const LONG_WORD = 5;

/** Whether a normalized text contains all words of a search, written together or apart. */
export function containsWords(text: string, search: string): boolean {
  let together: string | undefined;
  return normalize(search)
    .split(' ')
    .filter(Boolean)
    .every((word) => {
      if (text.includes(word)) return true;
      if (word.length < LONG_WORD) return false;
      together ??= text.replaceAll(' ', '');
      return together.includes(word);
    });
}

/** Names that contain `text`, those that start with it first. None when it is already complete. */
export function suggestNames(names: Iterable<string>, text: string, limit: number): string[] {
  const wanted = joined(text);
  if (wanted.length < 2) return [];
  const found = new Map<string, { name: string; rank: number }>();
  for (const name of names) {
    const key = joined(name);
    if (key === wanted) return [];
    if (found.has(key) || !key.includes(wanted)) continue;
    const isWord = normalize(name).includes(` ${normalize(text)}`);
    found.set(key, { name, rank: key.startsWith(wanted) ? 0 : isWord ? 1 : 2 });
  }
  return [...found.values()]
    .sort(
      (a, b) => a.rank - b.rank || a.name.length - b.name.length || a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map(({ name }) => name);
}

/** 0 for nothing in common up to 1 for equal, by shared pairs of letters. */
export function similarity(a: string, b: string): number {
  const left = pairs(normalize(a));
  const right = pairs(normalize(b));
  if (left.length === 0 || right.length === 0) return normalize(a) === normalize(b) ? 1 : 0;
  const rest = [...right];
  let shared = 0;
  for (const pair of left) {
    const index = rest.indexOf(pair);
    if (index < 0) continue;
    rest.splice(index, 1);
    shared += 1;
  }
  return (2 * shared) / (left.length + right.length);
}

function pairs(text: string): string[] {
  return text
    .split(' ')
    .flatMap((word) => Array.from({ length: word.length - 1 }, (_, i) => word.slice(i, i + 2)));
}
