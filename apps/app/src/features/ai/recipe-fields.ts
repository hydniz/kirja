import type { Category, RecipeField } from '@kirja/contracts';
import type { RecipeContent } from '@kirja/core';

/** A proposed time, difficulty or category that makes sense for the recipe as it is. */
export type FieldProposal = { reason: string } & (
  | { field: 'prepMin' | 'activeMin' | 'passiveMin' | 'totalMin'; minutes: number }
  | { field: 'difficulty'; difficulty: 'easy' | 'medium' | 'hard' }
  | { field: 'category'; category: Category }
);

const LONGEST = 60 * 24 * 14;

/** Leaves out what says nothing new, cannot be read or belongs to no category that is offered. */
export function usableFields(
  fields: readonly RecipeField[],
  { times, difficulty }: Pick<RecipeContent, 'times' | 'difficulty'>,
  chosen: readonly Category[],
  offered: readonly Category[],
): FieldProposal[] {
  const seen = new Set<string>();
  return fields.flatMap(({ field, value: raw, reason }): FieldProposal[] => {
    const value = raw.trim();
    const id = field === 'category' ? `category ${value}` : field;
    if (seen.has(id)) return [];
    seen.add(id);
    if (field === 'category') {
      const category = offered.find((item) => item.householdId === null && item.key === value);
      if (!category || chosen.some((item) => item.id === category.id)) return [];
      return [{ field, category, reason }];
    }
    if (field === 'difficulty') {
      if (value !== 'easy' && value !== 'medium' && value !== 'hard') return [];
      return value === difficulty ? [] : [{ field, difficulty: value, reason }];
    }
    const minutes = /^\d+$/.test(value) ? Number(value) : NaN;
    if (!(minutes >= 0 && minutes <= LONGEST) || minutes === times[field]) return [];
    return [{ field, minutes, reason }];
  });
}

/** Writes accepted times and the difficulty into a recipe. Categories belong to all versions. */
export function applyFields(
  content: RecipeContent,
  fields: readonly FieldProposal[],
): RecipeContent {
  const result = { ...content, times: { ...content.times } };
  for (const proposal of fields) {
    if (proposal.field === 'category') continue;
    if (proposal.field === 'difficulty') result.difficulty = proposal.difficulty;
    else result.times[proposal.field] = proposal.minutes;
  }
  return result;
}
