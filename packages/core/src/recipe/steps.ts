import type { IngredientLine, Step, StepTimer, Temperature } from '@kirja/contracts';
import { normalize } from '../text';
import { detectDurations, detectTemperatures, type Found } from './detect';

export type StepPart =
  | { kind: 'text'; text: string }
  | { kind: 'timer'; text: string; timer: StepTimer }
  | { kind: 'temperature'; text: string; temperature: Temperature }
  | { kind: 'ingredient'; text: string; lineId: string };

/** Adjectives and units that do not identify an ingredient. */
const commonWords = new Set(
  'frisch frische frischer frisches klein kleine gross grosse gemahlen gemahlener getrocknet rote roter rotes gruene weisse fresh dried ground large small white black red green of und and oder or type'.split(
    ' ',
  ),
);
const stem = (word: string) => (word.length > 4 ? word.replace(/(?:en|es|e|n|s)$/, '') : word);

/** Where the text mentions ingredients of the recipe, each line at most once. */
export function findIngredients(
  text: string,
  lines: readonly Pick<IngredientLine, 'id' | 'displayName'>[],
): Found<string>[] {
  const words = [...text.matchAll(/\p{L}[\p{L}-]*/gu)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    stem: stem(normalize(match[0])),
  }));
  const found: Found<string>[] = [];
  const isFree = (word: { start: number; end: number }) =>
    !found.some((other) => word.start < other.end && word.end > other.start);
  const keys = lines.map((line) => ({
    id: line.id,
    words: normalize(line.displayName)
      .split(' ')
      .filter((word) => word.length > 1 && !commonWords.has(word) && !/^\d+$/.test(word))
      .map(stem),
  }));
  // Whole names first, then the last word of the name, then parts of German compounds.
  const rules: ((word: string, key: string) => boolean)[] = [
    (word, key) => word === key,
    (word, key) => word.length > 3 && key.length > word.length + 2 && key.endsWith(word),
  ];
  for (const rule of rules) {
    for (const key of keys) {
      if (found.some((item) => item.value === key.id)) continue;
      const last = key.words.at(-1);
      const word = last && words.find((item) => isFree(item) && rule(item.stem, last));
      if (word) found.push({ start: word.start, end: word.end, value: key.id });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Cuts the text of a step into plain text, times, temperatures and ingredients. */
export function splitStep(
  step: Pick<Step, 'text' | 'timers' | 'temperature'>,
  lines: readonly Pick<IngredientLine, 'id' | 'displayName'>[],
): StepPart[] {
  const { text } = step;
  const timers = [...step.timers];
  const parts: (Found<StepPart> | null)[] = [
    ...(detectDurations(text).map(({ start, end, value }) => {
      const index = timers.findIndex(
        (timer) => timer.durationSec === value.seconds && timer.maxDurationSec === value.maxSeconds,
      );
      if (index < 0) return null;
      const [timer] = timers.splice(index, 1);
      return { start, end, value: { kind: 'timer', text: text.slice(start, end), timer: timer! } };
    }) as (Found<StepPart> | null)[]),
    ...detectTemperatures(text).map(({ start, end, value }): Found<StepPart> => ({
      start,
      end,
      value: { kind: 'temperature', text: text.slice(start, end), temperature: value },
    })),
    ...findIngredients(text, lines).map(({ start, end, value }): Found<StepPart> => ({
      start,
      end,
      value: { kind: 'ingredient', text: text.slice(start, end), lineId: value },
    })),
  ];
  const result: StepPart[] = [];
  let position = 0;
  const ordered = parts.filter((part) => part !== null).sort((a, b) => a.start - b.start);
  for (const { start, end, value } of ordered) {
    if (start < position) continue;
    if (start > position) result.push({ kind: 'text', text: text.slice(position, start) });
    result.push(value);
    position = end;
  }
  if (position < text.length) result.push({ kind: 'text', text: text.slice(position) });
  return result;
}
