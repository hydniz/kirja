import type { MenuFile } from '@kirja/contracts';
import { REQUIRED_LANGUAGES, type CollectionRecipe, type FileProblem } from './recipe-file';

/** Problems of a menu: missing languages and courses that point at nothing. */
export function checkMenuFile(
  menu: MenuFile,
  recipes: ReadonlyMap<string, CollectionRecipe>,
): FileProblem[] {
  const problems: FileProblem[] = [];
  for (const language of REQUIRED_LANGUAGES) {
    if (!menu.texts[language]) problems.push({ path: `texts.${language}`, message: 'is missing' });
  }
  const seen = new Set<string>();
  for (const [index, course] of menu.courses.entries()) {
    const path = `courses.${index}`;
    const recipe = recipes.get(course.recipe);
    if (!recipe) {
      problems.push({ path, message: `unknown recipe "${course.recipe}"` });
      continue;
    }
    if (course.variant && !recipe.variants.some((variant) => variant.key === course.variant)) {
      problems.push({ path, message: `"${course.recipe}" has no variant "${course.variant}"` });
    }
    const key = `${course.recipe}/${course.variant ?? ''}`;
    if (seen.has(key)) problems.push({ path, message: `"${course.recipe}" is listed twice` });
    seen.add(key);
  }
  return problems;
}
