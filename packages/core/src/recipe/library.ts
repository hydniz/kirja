import type { DietTag, Origin } from '@kirja/contracts';
import { isInSeason } from '../catalog/season';
import { containsWords, joined, normalize } from '../text';

/** What lists, search and filters need to know about a recipe. */
export interface RecipeSummary {
  id: string;
  libraryId: string;
  /** The version lists show. */
  versionId: string;
  title: string;
  coverMediaId: string | null;
  languages: readonly string[];
  categoryIds: readonly string[];
  tags: readonly string[];
  /** Where the recipe comes from, such as a person or a book. */
  sourceName: string | null;
  origin: Origin;
  difficulty: 'easy' | 'medium' | 'hard' | null;
  totalMin: number | null;
  variantCount: number;
  /** What a variant promises, and meatless as far as the ingredients tell. */
  dietTags: readonly DietTag[];
  /** Normalized ingredient names. */
  ingredients: readonly string[];
  /** Normalized titles, ingredients, notes and tags in all languages the user reads. */
  searchText: string;
  createdAt: number;
  /** Set while the recipe is archived. */
  archivedAt: number | null;
  rating: number | null;
  lastCookedAt: number | null;
  cookCount: number;
  likedBy: readonly string[];
  dislikedBy: readonly string[];
  /** On the list of the reader. */
  isSaved: boolean;
}

export interface RecipeFilter {
  /** Only what the reader has saved for later. */
  savedOnly: boolean;
  search: string;
  /** Null shows all libraries. */
  libraryIds: readonly string[] | null;
  categoryIds: readonly string[];
  /** Null shows all languages. */
  languages: readonly string[] | null;
  difficulties: readonly ('easy' | 'medium' | 'hard')[];
  origin: 'all' | 'without_ai' | 'humans';
  tags: readonly string[];
  /** Any of these sources. */
  sources: readonly string[];
  dietTags: readonly DietTag[];
  /** Total time from, null for no lower bound. */
  minMinutes: number | null;
  maxMinutes: number | null;
  minRating: number | null;
  cooked: 'all' | 'never' | 'not_recently';
  withIngredients: readonly string[];
  withoutIngredients: readonly string[];
  likedBy: string | null;
  notDislikedBy: string | null;
  /** Tasters whose diets, avoided ingredients and dislikes the recipe has to respect. */
  fitsFor: readonly string[];
  /** Only recipes whose fruit and vegetables have their season now. */
  inSeason: boolean;
}

/** What a taster eats, for the filter "fits for". */
export interface TasterNeeds {
  dietTags: readonly DietTag[];
  avoidIngredients: readonly string[];
}

export const noFilter: RecipeFilter = {
  savedOnly: false,
  search: '',
  libraryIds: null,
  categoryIds: [],
  languages: null,
  difficulties: [],
  origin: 'all',
  tags: [],
  sources: [],
  dietTags: [],
  minMinutes: null,
  maxMinutes: null,
  minRating: null,
  cooked: 'all',
  withIngredients: [],
  withoutIngredients: [],
  likedBy: null,
  notDislikedBy: null,
  fitsFor: [],
  inSeason: false,
};

export const recipeSorts = [
  'added',
  'cooked',
  'rating',
  'name',
  'time',
  'price',
  'energy',
] as const;
export type RecipeSort = (typeof recipeSorts)[number];

const NOT_RECENTLY = 60 * 24 * 60 * 60 * 1000;
const primary = (language: string) => language.split('-')[0];
const isAi = (origin: Origin) => origin === 'ai' || origin === 'ai_edited';

/** Vegan includes vegetarian. */
const keeps = ({ dietTags }: RecipeSummary, tag: DietTag) =>
  dietTags.includes(tag) || (tag === 'vegetarian' && dietTags.includes('vegan'));

/** Categories are combined with "or" within a facet and with "and" across facets. */
export function matchesFilter(
  recipe: RecipeSummary,
  filter: RecipeFilter,
  facetOf: ReadonlyMap<string, string>,
  now: number,
  needsOf: (tasterId: string) => TasterNeeds | undefined = () => undefined,
): boolean {
  if (!containsWords(recipe.searchText, filter.search)) return false;
  if (filter.savedOnly && !recipe.isSaved) return false;
  if (filter.libraryIds && !filter.libraryIds.includes(recipe.libraryId)) return false;

  for (const facet of new Set(filter.categoryIds.map((id) => facetOf.get(id)))) {
    const ids = filter.categoryIds.filter((id) => facetOf.get(id) === facet);
    if (!ids.some((id) => recipe.categoryIds.includes(id))) return false;
  }
  if (filter.languages) {
    const read = new Set(filter.languages.map(primary));
    if (!recipe.languages.some((language) => read.has(primary(language)))) return false;
  }
  if (filter.difficulties.length > 0) {
    if (!recipe.difficulty || !filter.difficulties.includes(recipe.difficulty)) return false;
  }
  if (filter.origin === 'without_ai' && isAi(recipe.origin)) return false;
  if (filter.origin === 'humans' && !['user', 'community'].includes(recipe.origin)) return false;
  if (!filter.tags.every((tag) => recipe.tags.includes(tag))) return false;
  if (filter.sources.length > 0 && !filter.sources.includes(recipe.sourceName ?? '')) return false;
  if (!filter.dietTags.every((tag) => keeps(recipe, tag))) return false;
  if (filter.minMinutes !== null && (recipe.totalMin ?? -1) < filter.minMinutes) return false;
  if (filter.maxMinutes !== null && (recipe.totalMin ?? Infinity) > filter.maxMinutes) return false;
  if (filter.minRating !== null && (recipe.rating ?? 0) < filter.minRating) return false;
  if (filter.cooked === 'never' && recipe.lastCookedAt !== null) return false;
  if (filter.cooked === 'not_recently') {
    if (recipe.lastCookedAt === null || now - recipe.lastCookedAt < NOT_RECENTLY) return false;
  }
  const has = (name: string) => {
    const text = normalize(name);
    return (
      text !== '' &&
      recipe.ingredients.some(
        (ingredient) => ingredient.includes(text) || containsWords(ingredient, joined(name)),
      )
    );
  };
  if (!filter.withIngredients.every(has)) return false;
  if (filter.withoutIngredients.some(has)) return false;
  if (filter.likedBy && !recipe.likedBy.includes(filter.likedBy)) return false;
  for (const tasterId of filter.fitsFor) {
    if (recipe.dislikedBy.includes(tasterId)) return false;
    const needs = needsOf(tasterId);
    if (!needs) continue;
    if (!needs.dietTags.every((tag) => keeps(recipe, tag))) return false;
    if (needs.avoidIngredients.some(has)) return false;
  }
  if (filter.inSeason && !isInSeason(recipe.ingredients, new Date(now).getMonth() + 1))
    return false;
  return !(filter.notDislikedBy && recipe.dislikedBy.includes(filter.notDislikedBy));
}

/** Per serving. Null while too many ingredients are unknown to compare it with others. */
export interface RecipeCosts {
  price: number | null;
  kcal: number | null;
}

export function compareRecipes(
  sort: RecipeSort,
  language: string,
  costs: ReadonlyMap<string, RecipeCosts> = new Map(),
) {
  const byName = new Intl.Collator(language, { numeric: true });
  const name = (a: RecipeSummary, b: RecipeSummary) => byName.compare(a.title, b.title);
  /** The least first, what nobody knows comes last. */
  const least = (a: number | null | undefined, b: number | null | undefined) =>
    (a ?? Infinity) === (b ?? Infinity) ? 0 : (a ?? Infinity) - (b ?? Infinity);
  return (a: RecipeSummary, b: RecipeSummary): number => {
    switch (sort) {
      case 'added':
        return b.createdAt - a.createdAt || name(a, b);
      case 'cooked':
        return (b.lastCookedAt ?? 0) - (a.lastCookedAt ?? 0) || name(a, b);
      case 'rating':
        return (b.rating ?? 0) - (a.rating ?? 0) || name(a, b);
      case 'name':
        return name(a, b);
      case 'time':
        return least(a.totalMin, b.totalMin) || name(a, b);
      case 'price':
        return least(costs.get(a.id)?.price, costs.get(b.id)?.price) || name(a, b);
      case 'energy':
        return least(costs.get(a.id)?.kcal, costs.get(b.id)?.kcal) || name(a, b);
    }
  };
}

/** Sources of the recipes, the most used first. */
export function sourcesOf(recipes: readonly Pick<RecipeSummary, 'sourceName'>[]): string[] {
  const counts = new Map<string, number>();
  for (const { sourceName } of recipes) {
    if (sourceName) counts.set(sourceName, (counts.get(sourceName) ?? 0) + 1);
  }
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)).map(([name]) => name);
}

/** Stops of the time filter, finer where most recipes are. The last one means "and longer". */
export const minuteStops = [0, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 720, 1440] as const;

/** How many recipes take a time between two neighbouring stops, the last bucket open ended. */
export function timeHistogram(recipes: readonly Pick<RecipeSummary, 'totalMin'>[]): number[] {
  const counts = minuteStops.slice(0, -1).map(() => 0);
  for (const { totalMin } of recipes) {
    if (totalMin === null) continue;
    let index = minuteStops.findIndex((stop, i) => i > 0 && totalMin <= stop) - 1;
    if (index < 0) index = counts.length - 1;
    counts[Math.max(0, index)]! += 1;
  }
  return counts;
}
