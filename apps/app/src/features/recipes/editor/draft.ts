import type { Pan, Step, StepTimer } from '@kirja/contracts';
import type { IngredientGroup, IngredientLine } from '@kirja/contracts';
import {
  detectTemperatures,
  findIngredients,
  formatNumber,
  ingredientToText,
  parseAmountInput,
  timersForStep,
  updateIngredient,
  type RecipeContent,
  waitingMinutes,
} from '@kirja/core';

/** A line of the ingredient editor: an ingredient, or the name of a group. */
export interface IngredientRow {
  id: string;
  text: string;
  isGroup: boolean;
  /** The ingredient before this edit, null for a new line. */
  line: IngredientLine | null;
}

export interface StepRow {
  id: string;
  text: string;
  step: Step;
  /** Text and timers when the timers were last set by hand, so that typing does not undo that. */
  base: { text: string; timers: StepTimer[] };
}

/** A recipe while it is edited. Numbers are kept as typed. */
export interface Draft {
  language: string;
  title: string;
  description: string;
  servings: string;
  yieldText: string;
  difficulty: RecipeContent['difficulty'];
  times: Record<keyof RecipeContent['times'], string>;
  pan: Pan | null;
  ingredients: IngredientRow[];
  steps: StepRow[];
  notes: string;
}

export const emptyIngredient = (id: string, isGroup = false): IngredientRow => ({
  id,
  text: '',
  isGroup,
  line: null,
});

export const emptyStep = (id: string): StepRow => ({
  id,
  text: '',
  step: {
    id,
    text: '',
    ingredientLineIds: [],
    mediaIds: [],
    timers: [],
    temperature: null,
    dependsOnStepIds: null,
    canHoldMin: null,
    equipment: [],
  },
  base: { text: '', timers: [] },
});

export function newDraft(language: string, newId: () => string): Draft {
  return {
    language,
    title: '',
    description: '',
    servings: '4',
    yieldText: '',
    difficulty: null,
    times: { prepMin: '', activeMin: '', passiveMin: '', totalMin: '' },
    pan: null,
    ingredients: [emptyIngredient(newId())],
    steps: [emptyStep(newId())],
    notes: '',
  };
}

export function toDraft(content: RecipeContent, newId: () => string): Draft {
  const { language, times } = content;
  const show = (value: number | null) => (value === null ? '' : String(value));
  return {
    language,
    title: content.title,
    description: content.description,
    servings: formatNumber(content.servings, language, false),
    yieldText: content.yieldText ?? '',
    difficulty: content.difficulty,
    times: {
      prepMin: show(times.prepMin),
      activeMin: show(times.activeMin),
      passiveMin: show(times.passiveMin),
      totalMin: show(times.totalMin),
    },
    pan: content.pan,
    ingredients: content.ingredientGroups.flatMap(({ name, items }) => [
      ...(name ? [{ ...emptyIngredient(newId(), true), text: name }] : []),
      ...items.map((line) => ({
        id: line.id,
        text: ingredientToText(line, language),
        isGroup: false,
        line,
      })),
    ]),
    steps: content.steps.map((step) => ({
      id: step.id,
      text: step.text,
      step,
      base: { text: step.text, timers: step.timers },
    })),
    notes: content.notes,
  };
}

/** Applies a new text to a step and finds the times and the temperature in it. */
export function writeStep(
  row: StepRow,
  text: string,
  language: string,
  newId: () => string,
): StepRow {
  if (text === row.text) return row;
  const timers = timersForStep(text, language, row.base.text, row.base.timers, newId);
  // A half typed number would otherwise replace the id of the timer with every key.
  const kept = timers.map((timer) => {
    const same = row.step.timers.find(
      ({ durationSec, maxDurationSec }) =>
        durationSec === timer.durationSec && maxDurationSec === timer.maxDurationSec,
    );
    return same ? { ...timer, id: same.id } : timer;
  });
  const temperature = detectTemperatures(text)[0]?.value ?? null;
  return { ...row, text, step: { ...row.step, text, timers: kept, temperature } };
}

/** Takes over what was set by hand. */
export const setStep = (row: StepRow, changes: Partial<Step>): StepRow => {
  const step = { ...row.step, ...changes };
  return { ...row, step, base: { text: row.text, timers: step.timers } };
};

const minutes = (text: string): number | null => {
  const value = parseAmountInput(text);
  return value === null ? null : Math.round(value);
};

export function toContent(draft: Draft, newId: () => string): RecipeContent {
  const { language } = draft;
  const groups: IngredientGroup[] = [];
  for (const row of draft.ingredients) {
    const text = row.text.trim();
    if (text === '') continue;
    if (row.isGroup) {
      groups.push({ name: text.replace(/:$/, '').slice(0, 120), items: [] });
      continue;
    }
    if (groups.length === 0) groups.push({ name: null, items: [] });
    const line = updateIngredient(row.line, text.slice(0, 200), language, newId);
    groups.at(-1)!.items.push({ ...line, id: row.line?.id ?? row.id });
  }
  const ingredientGroups = groups.filter((group) => group.items.length > 0);
  const lines = ingredientGroups.flatMap((group) => group.items);

  const rows = draft.steps.filter((row) => row.text.trim() !== '');
  const isThere = new Set(rows.map((row) => row.id));
  const steps = rows.map(({ step, text: raw }): Step => {
    const text = raw.trim().slice(0, 4000);
    return {
      ...step,
      text,
      ingredientLineIds: findIngredients(text, lines).map(({ value }) => value),
      dependsOnStepIds: step.dependsOnStepIds?.filter((id) => isThere.has(id)) ?? null,
    };
  });
  const { times } = draft;
  return {
    language,
    title: draft.title.trim(),
    description: draft.description.trim(),
    servings: parseAmountInput(draft.servings) || 1,
    yieldText: draft.yieldText.trim() || null,
    difficulty: draft.difficulty,
    times: {
      prepMin: minutes(times.prepMin),
      activeMin: minutes(times.activeMin),
      passiveMin: minutes(times.passiveMin),
      totalMin: minutes(times.totalMin),
    },
    pan: draft.pan,
    ingredientGroups,
    steps,
    notes: draft.notes.trim(),
  };
}

/** Preparation, work and waiting together, null while none of them is given. */
export function summedMinutes({ times, steps }: Pick<Draft, 'times' | 'steps'>): number | null {
  const prep = minutes(times.prepMin);
  const active = minutes(times.activeMin);
  const passive = minutes(times.passiveMin);
  if (prep === null && active === null && passive === null) return null;
  // Waiting that nobody wrote down comes from the timers in the steps.
  const waiting = passive ?? waitingMinutes(steps.map((row) => row.step));
  return (prep ?? 0) + (active ?? 0) + waiting || null;
}

/**
 * Lets the total time follow its parts. A total someone typed in stays, because work and waiting
 * can overlap; clearing it hands it back to the calculation.
 */
export function followTotal(before: Draft, after: Draft): Draft {
  if (before.times.totalMin !== after.times.totalMin) return after;
  const old = summedMinutes(before);
  const sum = summedMinutes(after);
  if (old === sum) return after;
  const total = minutes(after.times.totalMin);
  if (total !== null && total !== old) return after;
  return { ...after, times: { ...after.times, totalMin: sum === null ? '' : String(sum) } };
}
