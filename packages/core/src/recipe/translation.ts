import type { RecipeContent, RecipeTranslation } from './content';

export type TranslatedTexts = Pick<
  RecipeTranslation,
  'title' | 'description' | 'notes' | 'yieldText' | 'groups' | 'ingredients' | 'steps'
>;

export const emptyTranslation: TranslatedTexts = {
  title: '',
  description: '',
  notes: '',
  yieldText: null,
  groups: {},
  ingredients: {},
  steps: {},
};

/** Shows a recipe in another language. Parts without a translation stay in the original. */
export function applyTranslation<T extends RecipeContent>(
  content: T,
  translation: TranslatedTexts & { language: string },
): T {
  return {
    ...content,
    language: translation.language,
    title: translation.title || content.title,
    description: translation.description || content.description,
    notes: translation.notes || content.notes,
    yieldText: translation.yieldText ?? content.yieldText,
    ingredientGroups: content.ingredientGroups.map((group, index) => ({
      name: translation.groups[index] ?? group.name,
      items: group.items.map((item) => ({ ...item, ...translation.ingredients[item.id] })),
    })),
    steps: content.steps.map((step) => {
      const translated = translation.steps[step.id];
      if (!translated) return step;
      return {
        ...step,
        text: translated.text,
        timers: step.timers.map((timer) => ({
          ...timer,
          label: translated.timerLabels[timer.id] ?? timer.label,
        })),
      };
    }),
  };
}

/** Number of texts that have no translation yet. */
export function countMissing(content: RecipeContent, translation: TranslatedTexts): number {
  const missing = [
    !translation.title,
    content.description !== '' && !translation.description,
    content.notes !== '' && !translation.notes,
    content.yieldText !== null && !translation.yieldText,
    ...content.ingredientGroups.flatMap((group, index) => [
      group.name !== null && !translation.groups[index],
      ...group.items.map((item) => !translation.ingredients[item.id]),
    ]),
    ...content.steps.map((step) => !translation.steps[step.id]),
  ];
  return missing.filter(Boolean).length;
}

/** Keeps the translation of everything whose original text did not change in a new version. */
export function carryTranslation(
  before: RecipeContent,
  after: RecipeContent,
  translation: TranslatedTexts,
): TranslatedTexts {
  const oldItems = new Map(
    before.ingredientGroups.flatMap(({ items }) => items.map((item) => [item.id, item])),
  );
  const oldSteps = new Map(before.steps.map((step) => [step.id, step]));
  const keep = (a: string | null, b: string | null, text: string | null) => (a === b ? text : null);
  return {
    title: keep(before.title, after.title, translation.title) ?? '',
    description: keep(before.description, after.description, translation.description) ?? '',
    notes: keep(before.notes, after.notes, translation.notes) ?? '',
    yieldText: keep(before.yieldText, after.yieldText, translation.yieldText),
    groups: Object.fromEntries(
      after.ingredientGroups.flatMap(({ name }, index) => {
        const old = before.ingredientGroups.findIndex((group) => group.name === name);
        const text = name === null || old < 0 ? undefined : translation.groups[old];
        return text ? [[String(index), text]] : [];
      }),
    ),
    ingredients: Object.fromEntries(
      after.ingredientGroups.flatMap(({ items }) =>
        items.flatMap((item) => {
          const old = oldItems.get(item.id);
          const text = translation.ingredients[item.id];
          const unchanged =
            old?.displayName === item.displayName &&
            old.preparation === item.preparation &&
            old.note === item.note;
          return text && unchanged ? [[item.id, text]] : [];
        }),
      ),
    ),
    steps: Object.fromEntries(
      after.steps.flatMap((step) => {
        const text = translation.steps[step.id];
        return text && oldSteps.get(step.id)?.text === step.text ? [[step.id, text]] : [];
      }),
    ),
  };
}

/** The first language a person reads, otherwise the original. */
export function pickLanguage(
  original: string,
  translated: readonly string[],
  preferred: readonly string[],
): string {
  const available = [original, ...translated];
  for (const wanted of preferred) {
    const match =
      available.find((language) => language === wanted) ??
      available.find((language) => language.split('-')[0] === wanted.split('-')[0]);
    if (match) return match;
  }
  return original;
}
