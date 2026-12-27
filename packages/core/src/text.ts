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

/** Shorter words are too often one letter away from something else. */
const FIXABLE_WORD = 4;

/**
 * A search with every word that appears nowhere replaced by the most similar one in use, so that
 * "Zuchini" finds "Zucchini". Null when all words are known or one is like nothing else.
 */
export function correctSearch(search: string, texts: readonly string[]): string | null {
  const wanted = normalize(search).split(' ').filter(Boolean);
  const isKnown = (word: string) => texts.some((text) => containsWords(text, word));
  if (wanted.every(isKnown)) return null;
  const used = new Set(texts.flatMap((text) => text.split(' ')));
  const words: string[] = [];
  for (const word of wanted) {
    // The first letter is rarely the wrong one.
    const alike = [...used].filter((candidate) => candidate[0] === word[0]);
    const fixed = isKnown(word) ? word : (nearest(word, alike) ?? nearest(word, used));
    if (!fixed) return null;
    words.push(fixed);
  }
  return words.join(' ');
}

/** The word in use, or its beginning, that takes the fewest changes. */
function nearest(word: string, used: Iterable<string>): string | null {
  if (word.length < FIXABLE_WORD || /\d/.test(word)) return null;
  let limit = word.length < 8 ? 1 : 2;
  let found: string | null = null;
  for (const candidate of used) {
    if (candidate.length < FIXABLE_WORD) continue;
    const { changes, length } = distanceToStart(word, candidate, limit);
    if (changes > limit) continue;
    // From now on only something better counts, so that the result does not depend on much.
    limit = changes - 1;
    found = candidate.slice(0, length);
    if (limit < 1) break;
  }
  return found;
}

/**
 * How many letters have to be changed, added, left out or swapped with their neighbour to get from
 * `word` to the closest beginning of `candidate`, and how long that beginning is.
 */
function distanceToStart(word: string, candidate: string, limit: number) {
  const end = Math.min(candidate.length, word.length + limit);
  let before: number[] = [];
  let last = Array.from({ length: end + 1 }, (_, index) => index);
  for (let i = 1; i <= word.length; i++) {
    const row = [i];
    for (let j = 1; j <= end; j++) {
      const same = word[i - 1] === candidate[j - 1];
      let cost = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && word[i - 1] === candidate[j - 2] && word[i - 2] === candidate[j - 1]) {
        cost = Math.min(cost, before[j - 2]! + 1);
      }
      row.push(cost);
    }
    if (Math.min(...row) > limit) return { changes: limit + 1, length: 0 };
    before = last;
    last = row;
  }
  // Of several beginnings the longest one leaves out the least.
  const changes = Math.min(...last);
  return { changes, length: last.lastIndexOf(changes) };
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
