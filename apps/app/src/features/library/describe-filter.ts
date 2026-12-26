import type { DietTag } from '@kirja/contracts';
import type { RecipeFilter } from '@kirja/core';

export interface FilterWords {
  time: (from: number | null, to: number | null) => string;
  diet: (tag: DietTag) => string;
  difficulty: (value: RecipeFilter['difficulties'][number]) => string;
  category: (id: string) => string | null;
  rating: (from: number) => string;
  with: string;
  without: string;
  never: string;
  longAgo: string;
  inSeason: string;
}

/** The parts of a filter that a search in words can set, in the words of the filter page. */
export function describeFilter(filter: RecipeFilter, words: FilterWords): string[] {
  const { minMinutes, maxMinutes, withIngredients, withoutIngredients, minRating } = filter;
  return [
    ...filter.dietTags.map(words.diet),
    ...(minMinutes === null && maxMinutes === null ? [] : [words.time(minMinutes, maxMinutes)]),
    ...filter.difficulties.map(words.difficulty),
    ...filter.categoryIds.flatMap((id) => words.category(id) ?? []),
    ...withIngredients.map((name) => `${words.with} ${name}`),
    ...withoutIngredients.map((name) => `${words.without} ${name}`),
    ...(minRating === null ? [] : [words.rating(minRating)]),
    ...(filter.cooked === 'never' ? [words.never] : []),
    ...(filter.cooked === 'not_recently' ? [words.longAgo] : []),
    ...(filter.inSeason ? [words.inSeason] : []),
  ];
}
