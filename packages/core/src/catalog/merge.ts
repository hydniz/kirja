import type { Ingredient } from '@kirja/contracts';
import { withoutQualities } from '../plan/products';
import { normalize } from '../text';
import { baseIngredients, type BaseIngredient } from './base-ingredients';
import { sameName } from './match';

type Names = Ingredient['names'];

/** An own entry and the one it could become a part of, own as well or built in. */
export interface DuplicatePair {
  from: Ingredient;
  into: Ingredient | BaseIngredient;
}

export const isBuiltIn = (entry: Ingredient | BaseIngredient): entry is BaseIngredient =>
  'key' in entry;
export const namesOf = (entry: Ingredient | BaseIngredient): Names =>
  isBuiltIn(entry) ? { de: entry.de, en: entry.en, aliases: entry.aliases } : entry.names;

const allNames = ({ de, en, aliases }: Names) =>
  [de, en, ...aliases].filter((name) => name !== null);

/**
 * Turns pairs of names into pairs of entries. Own entries with a name in common are found without
 * any proposal. Each entry goes into one other, and never into one that goes away itself.
 */
export function duplicatePairs(
  own: readonly Ingredient[],
  proposed: readonly { name: string; sameAs: string }[] = [],
): DuplicatePair[] {
  const find = (name: string) => own.find((entry) => sameName(name, entry.names));
  const pairs: DuplicatePair[] = [];
  const add = (from: Ingredient | undefined, into: DuplicatePair['into'] | undefined) => {
    if (!from || !into || from === into) return;
    const isTaken = pairs.some(
      (pair) => pair.from === from || pair.from === into || pair.into === from,
    );
    if (!isTaken) pairs.push({ from, into });
  };
  own.forEach((entry, index) => {
    const plain = allNames(entry.names).map((name) => withoutQualities(normalize(name)));
    const other = own.find(
      (candidate, at) =>
        at !== index && plain.some((name) => sameName(name, candidate.names)) && at < index,
    );
    add(entry, other);
  });
  for (const { name, sameAs } of proposed) {
    const base = baseIngredients.find((entry) => sameName(sameAs, entry));
    add(find(name), find(sameAs) ?? base);
  }
  return pairs;
}

/** The names of both, without saying anything twice. */
function mergedNames(into: Names, from: Names): Names {
  const de = into.de ?? from.de;
  const en = into.en ?? from.en;
  const aliases = [...into.aliases];
  for (const name of allNames(from)) {
    const known = [de, en, ...aliases].filter((other) => other !== null);
    if (!known.some((other) => normalize(other) === normalize(name))) aliases.push(name);
  }
  return { de, en, aliases };
}

const MAX_PACKAGES = 50;

function mergedPackages(into: Ingredient['packages'], from: Ingredient['packages']) {
  if (!into || !from) return into ?? from;
  const codes = new Set(into.map(({ code }) => code));
  return [...into, ...from.filter(({ code }) => !codes.has(code))].slice(-MAX_PACKAGES);
}

type Merged = Pick<
  Ingredient,
  | 'names'
  | 'aisle'
  | 'flags'
  | 'perishability'
  | 'densityGPerMl'
  | 'pieceWeightG'
  | 'defaultUnit'
  | 'price'
  | 'energy'
  | 'staple'
  | 'packages'
  | 'origin'
>;

/**
 * What an entry holds after another one became a part of it. The newer price counts, and energy
 * that was read or typed counts more than a guess. Otherwise only gaps are filled.
 */
export function mergeInto(into: Merged & Pick<Ingredient, 'baseKey'>, from: Merged): Merged {
  // Nobody has described it yet, so the other one knows more.
  const isBlank = into.baseKey === null && into.origin === null && from.origin !== null;
  const described = isBlank ? from : into;
  const { aisle, flags, perishability, origin } = described;
  const isNewer = from.price && (!into.price || from.price.paidOn > into.price.paidOn);
  const isBetter =
    from.energy && (!into.energy || (into.energy.isEstimate && !from.energy.isEstimate));
  return {
    names: mergedNames(into.names, from.names),
    aisle,
    flags,
    perishability,
    origin,
    densityGPerMl: into.densityGPerMl ?? from.densityGPerMl,
    pieceWeightG: into.pieceWeightG ?? from.pieceWeightG,
    defaultUnit: into.defaultUnit ?? from.defaultUnit,
    price: isNewer ? from.price : into.price,
    energy: isBetter ? from.energy : into.energy,
    staple: into.staple ?? from.staple,
    packages: mergedPackages(into.packages, from.packages),
  };
}
