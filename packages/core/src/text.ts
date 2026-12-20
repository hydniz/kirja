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
