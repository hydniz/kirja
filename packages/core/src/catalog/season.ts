import { baseIndex } from './base-ingredients';

/**
 * First and last month in which fruit and vegetables come from the field or from storage in
 * Central Europe. What grows all year, is always imported or is left out here has no season.
 */
const seasons: Record<string, readonly (readonly [from: number, to: number])[]> = {
  apple: [[8, 4]],
  apricot: [[7, 8]],
  asparagus: [[4, 6]],
  aubergine: [[7, 10]],
  beetroot: [[7, 4]],
  bell_pepper: [[7, 10]],
  blueberry: [[6, 9]],
  broccoli: [[6, 11]],
  brussels_sprouts: [[10, 2]],
  carrot: [[6, 4]],
  cauliflower: [[5, 11]],
  celeriac: [[8, 4]],
  celery: [[7, 10]],
  cherry: [[6, 8]],
  cherry_tomato: [[6, 10]],
  chinese_cabbage: [[8, 2]],
  corn_cob: [[8, 10]],
  cucumber: [[6, 9]],
  daikon: [[5, 11]],
  fennel: [[6, 11]],
  grape: [[8, 10]],
  green_bean: [[6, 10]],
  kale: [[11, 2]],
  kohlrabi: [[5, 10]],
  lambs_lettuce: [[10, 3]],
  leek: [[7, 4]],
  lettuce: [[5, 10]],
  pak_choi: [[5, 10]],
  parsley_root: [[10, 3]],
  parsnip: [[9, 3]],
  peach: [[7, 9]],
  pear: [[8, 1]],
  plum: [[7, 10]],
  pointed_cabbage: [[5, 11]],
  pumpkin: [[8, 1]],
  radish: [[4, 10]],
  raspberry: [[6, 9]],
  red_cabbage: [[8, 4]],
  redcurrant: [[6, 8]],
  rhubarb: [[4, 6]],
  rocket: [[5, 10]],
  savoy_cabbage: [[9, 3]],
  spinach: [
    [4, 6],
    [9, 11],
  ],
  spring_onion: [[5, 10]],
  strawberry: [[5, 7]],
  tomato: [[6, 10]],
  white_cabbage: [[8, 4]],
  zucchini: [[6, 10]],
};

export const seasonalKeys = Object.keys(seasons);

/** Looking a name up is not cheap, and every recipe is asked with every letter of a search. */
const keys = new Map<string, string | null>();
function keyOf(name: string): string | null {
  let key = keys.get(name);
  if (key === undefined) {
    key = baseIndex.find(name)?.key ?? null;
    keys.set(name, key);
  }
  return key;
}

/** Whether an ingredient has its season in a month from 1 to 12, null when it has none. */
export function hasSeason(name: string, month: number): boolean | null {
  const ranges = seasons[keyOf(name) ?? ''];
  if (!ranges) return null;
  return ranges.some(([from, to]) =>
    from <= to ? month >= from && month <= to : month >= from || month <= to,
  );
}

/** At least one ingredient has its season, and none is out of season. */
export function isInSeason(names: readonly string[], month: number): boolean {
  const known = names.map((name) => hasSeason(name, month)).filter((value) => value !== null);
  return known.length > 0 && known.every(Boolean);
}
