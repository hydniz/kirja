import { formatNumber } from '@kirja/core';
import {
  emptyIngredient,
  emptyStep,
  writeStep,
  type Draft,
  type IngredientRow,
} from '@/features/recipes/editor/draft';
import type { ImportResult } from './store';

/** Fields of an import the model was unsure about, highlighted for checking. */
export type Uncertain = keyof ImportResult['confidence'];

export function uncertainOf(result: ImportResult): ReadonlySet<Uncertain> {
  return new Set(
    (Object.entries(result.confidence) as [Uncertain, 'high' | 'low'][])
      .filter(([, level]) => level === 'low')
      .map(([field]) => field),
  );
}

/** Turns what was read into the editor's draft, line by line as if typed. */
export function fromImport(result: ImportResult, newId: () => string): Draft {
  const { language } = result;
  const show = (value: number | null) => (value === null ? '' : String(Math.round(value)));
  const ingredients: IngredientRow[] = result.ingredientGroups.flatMap((group) => [
    ...(group.name.trim() ? [{ ...emptyIngredient(newId(), true), text: group.name.trim() }] : []),
    ...group.lines
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text) => ({ ...emptyIngredient(newId()), text })),
  ]);
  const steps = result.steps
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => writeStep(emptyStep(newId()), text, language, newId));
  return {
    language,
    title: result.title.trim().slice(0, 200),
    description: result.description.trim(),
    servings: result.servings ? formatNumber(result.servings, language, false) : '4',
    yieldText: result.yieldText.trim().slice(0, 80),
    difficulty: null,
    times: {
      prepMin: show(result.prepMin),
      activeMin: show(result.activeMin),
      passiveMin: show(result.passiveMin),
      totalMin: show(result.totalMin),
    },
    pan: null,
    ingredients: ingredients.length > 0 ? ingredients : [emptyIngredient(newId())],
    steps: steps.length > 0 ? steps : [emptyStep(newId())],
    notes: result.notes.trim(),
  };
}

const INGREDIENT_HEADING =
  /^(zutaten|ingredients|einkaufsliste|f[üu]r (den|die|das) .+|for the .+)\s*:?$/i;
const STEP_HEADING =
  /^(zubereitung|anleitung|so geht'?s|instructions|method|directions|preparation|steps)\s*:?$/i;
const AMOUNT_START =
  /^([\d½¼¾⅓⅔⅛]|(eine?|etwas|prise|some|a pinch|pinch|handful|eine handvoll)\b)/i;
const SERVINGS = /(\d+)\s*(portionen|personen|stück|servings|people|portions|pieces)/i;

/**
 * Splits pasted text into title, ingredients and steps without AI. Headings such as "Zutaten"
 * decide where they are; without them, short lines that start with an amount are ingredients.
 */
export function splitRecipeText(text: string, language: string): ImportResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);
  const title = lines.shift() ?? '';
  const groups: { name: string; lines: string[] }[] = [];
  const steps: string[] = [];
  const notes: string[] = [];
  let servings: number | null = null;
  let mode: 'start' | 'ingredients' | 'steps' = 'start';
  const hasHeadings = lines.some((line) => INGREDIENT_HEADING.test(line));

  for (const line of lines) {
    const portions = SERVINGS.exec(line);
    if (portions && line.length < 40 && servings === null) {
      servings = Number(portions[1]);
      continue;
    }
    if (STEP_HEADING.test(line)) {
      mode = 'steps';
      continue;
    }
    if (INGREDIENT_HEADING.test(line)) {
      const name = /^(zutaten|ingredients|einkaufsliste)\s*:?$/i.test(line)
        ? ''
        : line.replace(/:$/, '');
      groups.push({ name, lines: [] });
      mode = 'ingredients';
      continue;
    }
    const looksLikeIngredient = line.length <= 80 && AMOUNT_START.test(line);
    if (mode !== 'steps' && (looksLikeIngredient || (hasHeadings && mode === 'ingredients'))) {
      if (groups.length === 0) groups.push({ name: '', lines: [] });
      groups.at(-1)!.lines.push(line);
      mode = 'ingredients';
      continue;
    }
    if (mode === 'start' && line.length <= 200) {
      notes.push(line);
      continue;
    }
    mode = 'steps';
    steps.push(line.replace(/^\d+[.)]\s*/, ''));
  }
  const unsure = 'low' as const;
  return {
    language,
    title,
    description: notes.join(' '),
    servings,
    yieldText: '',
    prepMin: null,
    activeMin: null,
    passiveMin: null,
    totalMin: null,
    ingredientGroups: groups.filter((group) => group.lines.length > 0),
    steps,
    notes: '',
    attribution: '',
    categories: [],
    confidence: {
      title: 'high',
      servings: servings === null ? unsure : 'high',
      times: 'high',
      ingredients: unsure,
      steps: unsure,
    },
  };
}
