import type { RecipeText } from '@kirja/contracts';
import { ingredientToText, type RecipeContent } from '@kirja/core';

/** A recipe as text lines with ids, the form the server sends to the model. */
export function toRecipeText(content: RecipeContent): RecipeText {
  const { language } = content;
  return {
    language,
    title: content.title,
    servings: content.servings,
    ingredients: content.ingredientGroups
      .flatMap((group) => group.items)
      .map((line) => ({ id: line.id, text: ingredientToText(line, language) })),
    steps: content.steps.map((step) => ({ id: step.id, text: step.text })),
    notes: content.notes,
  };
}
