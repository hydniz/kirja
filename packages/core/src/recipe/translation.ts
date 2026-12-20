import type { StepTimer } from '@kirja/contracts';
import type { RecipeContent, RecipeTranslation } from './content';
import { detectDurations, timerLabel } from './detect';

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

/** All texts of a recipe, in the form a translation has. */
export function textsOf(content: RecipeContent): TranslatedTexts {
  const { title, description, notes, yieldText } = content;
  return {
    title,
    description,
    notes,
    yieldText,
    groups: Object.fromEntries(
      content.ingredientGroups.flatMap(({ name }, index) => (name ? [[String(index), name]] : [])),
    ),
    ingredients: Object.fromEntries(
      content.ingredientGroups.flatMap(({ items }) =>
        items.map(({ id, displayName, preparation, note }) => [
          id,
          { displayName, preparation, note },
        ]),
      ),
    ),
    steps: Object.fromEntries(
      content.steps.map(({ id, text, timers }) => [
        id,
        { text, timerLabels: Object.fromEntries(timers.map((timer) => [timer.id, timer.label])) },
      ]),
    ),
  };
}

/**
 * Splits a recipe that was edited in a translation: amounts, order and times belong to the recipe
 * itself, texts to the translation. Only lines that are new have no text in the original yet, they
 * keep what was typed.
 */
export function splitTranslatedEdit(
  original: RecipeContent,
  translation: TranslatedTexts & { language: string },
  edited: RecipeContent,
): { content: RecipeContent; texts: TranslatedTexts } {
  const shown = applyTranslation(original, translation);
  const items = new Map(
    original.ingredientGroups.flatMap((group) => group.items.map((item) => [item.id, item])),
  );
  const steps = new Map(original.steps.map((step) => [step.id, step]));
  const content: RecipeContent = {
    ...edited,
    language: original.language,
    title: original.title,
    description: original.description,
    notes: original.notes,
    yieldText: edited.yieldText && (original.yieldText ?? edited.yieldText),
    ingredientGroups: edited.ingredientGroups.map((group) => {
      const index = shown.ingredientGroups.findIndex(({ name }) => name === group.name);
      return {
        name: group.name && (original.ingredientGroups[index]?.name ?? group.name),
        items: group.items.map((item) => {
          const old = items.get(item.id);
          if (!old) return item;
          return {
            ...item,
            ingredientId: old.ingredientId,
            displayName: old.displayName,
            preparation: item.preparation && (old.preparation ?? item.preparation),
            note: item.note && (old.note ?? item.note),
          };
        }),
      };
    }),
    steps: edited.steps.map((step) => {
      const old = steps.get(step.id);
      if (!old) return step;
      const labels = new Map(old.timers.map((timer) => [timer.id, timer.label]));
      return {
        ...step,
        text: old.text,
        timers: step.timers.map((timer) => ({
          ...timer,
          label: labels.get(timer.id) ?? timer.label,
        })),
      };
    }),
  };
  return { content, texts: textsOf(edited) };
}

/** Short names for the timers of a translated step, found by their duration. */
export function translateTimerLabels(
  timers: readonly StepTimer[],
  text: string,
  language: string,
): Record<string, string> {
  const found = detectDurations(text);
  return Object.fromEntries(
    timers.flatMap((timer) => {
      const match = found.find(
        ({ value }) =>
          value.seconds === timer.durationSec && value.maxSeconds === timer.maxDurationSec,
      );
      const label = match && timerLabel(text, match, language);
      return label ? [[timer.id, label]] : [];
    }),
  );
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
