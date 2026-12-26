import { normalize } from '../text';
import type { RecipeSummary } from './library';

export interface NewRecipe {
  title: string;
  /** Names of the ingredients as they were written. */
  ingredients: readonly string[];
  /** The web page the recipe comes from. */
  url: string | null;
}

type Known = Pick<RecipeSummary, 'id' | 'title' | 'ingredients'>;

/** Words that say nothing about the dish. */
const fillers = new Set(
  'a an the and with of in on for my mit und der die das den dem ein eine einer von vom auf in im zu zum zur nach fuer mein meine'.split(
    ' ',
  ),
);
const wordsOf = (title: string) =>
  new Set(
    normalize(title)
      .split(' ')
      .filter((word) => word && !fillers.has(word)),
  );

/** The page without what a shared link adds, such as campaign names. */
export function pageOf(url: string): string {
  const parts = /^https?:\/\/(?:www\.)?([^/?#]+)([^?#]*)(?:\?([^#]*))?/i.exec(url.trim());
  if (!parts) return url.trim().toLowerCase();
  const [, host = '', path = '', query = ''] = parts;
  // Some sites tell their recipes apart by a number after the question mark.
  const ids = query.split('&').filter((part) => /^(id|p|recipe|rezept)=/i.test(part));
  return [host + path.replace(/\/+$/, ''), ...ids].join('?').toLowerCase();
}

/** Recipes that are probably the same as a new one, the most likely first. */
export function similarRecipes<T extends Known>(
  recipe: NewRecipe,
  known: readonly T[],
  /** Web pages the known recipes come from. */
  urlsOf: (id: string) => readonly string[] = () => [],
): T[] {
  const words = wordsOf(recipe.title);
  const names = [...new Set(recipe.ingredients.map(normalize).filter(Boolean))];
  const page = recipe.url && pageOf(recipe.url);

  const likeness = (other: T): number => {
    if (page && urlsOf(other.id).some((url) => pageOf(url) === page)) return 3;
    const otherWords = wordsOf(other.title);
    const shared = [...words].filter((word) => otherWords.has(word)).length;
    if (shared > 0 && shared === words.size && shared === otherWords.size) return 2;
    const have = new Set(other.ingredients);
    const same = names.filter((name) => have.has(name)).length / Math.max(1, names.length);
    // "Lentil soup" and "Lentil soup with sausages" are often the same dish written down twice.
    const isPart = shared > 0 && shared === Math.min(words.size, otherWords.size);
    if (isPart && names.length >= 3 && same >= 0.6) return 1 + same;
    return names.length >= 6 && same >= 0.9 ? same : 0;
  };
  return known
    .map((other) => ({ other, score: likeness(other) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ other }) => other);
}
