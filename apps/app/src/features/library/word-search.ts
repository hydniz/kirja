import type { AiResult, Category } from '@kirja/contracts';
import { noFilter, type RecipeFilter } from '@kirja/core';

/** Fewer words are found by the search itself. */
const ENOUGH_WORDS = 3;
export const isSentence = (text: string) =>
  text.trim().split(/\s+/).filter(Boolean).length >= ENOUGH_WORDS;

const words = (list: readonly string[]) => [
  ...new Set(list.map((word) => word.replace(/,/g, ' ').trim()).filter(Boolean)),
];
const minutes = (value: number | null) =>
  value !== null && value > 0 && value < 1440 ? Math.round(value) : null;

/** What the filter shows after a search in words. Everything that was set before goes. */
export function filterFrom(
  answer: AiResult<'search_words'>,
  categories: readonly Pick<Category, 'id' | 'key'>[],
): RecipeFilter {
  const { minRating } = answer;
  const [from, to] = [minutes(answer.minMinutes), minutes(answer.maxMinutes)];
  const withIngredients = words(answer.withIngredients);
  return {
    ...noFilter,
    search: answer.search.trim().slice(0, 100),
    minMinutes: from !== null && to !== null && from >= to ? null : from,
    maxMinutes: to,
    difficulties: [...new Set(answer.difficulties)],
    dietTags: [...new Set(answer.dietTags)],
    withIngredients,
    withoutIngredients: words(answer.withoutIngredients).filter(
      (word) => !withIngredients.includes(word),
    ),
    categoryIds: categories
      .filter(({ key }) => answer.categories.includes(key))
      .map(({ id }) => id),
    minRating: minRating === null || minRating < 3 ? null : Math.min(5, Math.round(minRating)),
    cooked: answer.cooked,
    inSeason: answer.inSeason,
  };
}
