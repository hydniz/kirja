import type { RecipeChange } from '@kirja/contracts';
import type { RecipeContent } from '@kirja/core';
import {
  emptyIngredient,
  emptyStep,
  toContent,
  toDraft,
  writeStep,
  type Draft,
} from '@/features/recipes/editor/draft';

/**
 * Applies the accepted changes the way a person would type them into the editor, so amounts are
 * parsed and timers found the same way.
 */
export function applyChanges(
  content: RecipeContent,
  changes: readonly RecipeChange[],
  newId: () => string,
): RecipeContent {
  const { language } = content;
  let draft: Draft = toDraft(content, newId);
  for (const change of changes) {
    const text = change.text.trim();
    if (change.target === 'title') {
      if (text) draft = { ...draft, title: text };
    } else if (change.target === 'notes') {
      draft = { ...draft, notes: change.action === 'remove' ? '' : text };
    } else if (change.target === 'ingredient') {
      const rows = draft.ingredients;
      if (change.action === 'remove') {
        draft = { ...draft, ingredients: rows.filter((row) => row.id !== change.targetId) };
      } else if (change.action === 'change') {
        draft = {
          ...draft,
          ingredients: rows.map((row) => (row.id === change.targetId ? { ...row, text } : row)),
        };
      } else if (text) {
        const row = { ...emptyIngredient(newId()), text };
        const at = rows.findIndex((other) => other.id === change.targetId);
        draft = {
          ...draft,
          ingredients: at < 0 ? [...rows, row] : rows.toSpliced(at + 1, 0, row),
        };
      }
    } else {
      const rows = draft.steps;
      if (change.action === 'remove') {
        draft = { ...draft, steps: rows.filter((row) => row.id !== change.targetId) };
      } else if (change.action === 'change') {
        draft = {
          ...draft,
          steps: rows.map((row) =>
            row.id === change.targetId ? writeStep(row, text, language, newId) : row,
          ),
        };
      } else if (text) {
        const row = writeStep(emptyStep(newId()), text, language, newId);
        const at = rows.findIndex((other) => other.id === change.targetId);
        draft = { ...draft, steps: at < 0 ? [...rows, row] : rows.toSpliced(at + 1, 0, row) };
      }
    }
  }
  return toContent(draft, newId);
}

/** The line a change refers to, as it reads now. */
export function currentText(content: RecipeContent, change: RecipeChange): string {
  const draft = toDraft(content, () => '');
  if (change.target === 'title') return content.title;
  if (change.target === 'notes') return content.notes;
  const rows = change.target === 'ingredient' ? draft.ingredients : draft.steps;
  return rows.find((row) => row.id === change.targetId)?.text ?? '';
}
