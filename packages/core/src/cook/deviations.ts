import type { Deviation, IngredientLine, Quantity, Step, Unit } from '@kirja/contracts';
import type { RecipeContent } from '../recipe/content';
import { mapQuantity } from '../recipe/numbers';

/** Amount as stored in deviations, always for the servings of the cooked version. */
export interface DeviationAmount {
  quantity: Quantity | null;
  unit: Unit | null;
}

export interface SubstitutionValue extends DeviationAmount {
  displayName: string;
}

export interface TemperatureValue {
  value: number;
  unit: 'C' | 'F';
}

type DeviationKind = Deviation['kind'];

const asAmount = (value: unknown) => value as DeviationAmount;

/** The content with the deviations of a cook log applied, for saving them as a version. */
export function applyDeviations(
  content: RecipeContent,
  deviations: readonly Deviation[],
  newId: () => string,
): RecipeContent {
  let groups = content.ingredientGroups.map((group) => ({ ...group, items: [...group.items] }));
  let steps: Step[] = content.steps.map((step) => ({ ...step, timers: [...step.timers] }));
  const notes: string[] = [];

  const changeLine = (
    id: string | null,
    change: (line: IngredientLine) => IngredientLine | null,
  ) => {
    groups = groups.map((group) => ({
      ...group,
      items: group.items.flatMap((line) => {
        if (line.id !== id) return [line];
        const next = change(line);
        return next ? [next] : [];
      }),
    }));
  };
  const changeStep = (id: string | null, change: (step: Step) => Step) => {
    steps = steps.map((step) => (step.id === id ? change(step) : step));
  };

  for (const deviation of deviations) {
    const { kind, targetId } = deviation;
    if (kind === 'quantity_change') {
      const to = asAmount(deviation.to);
      changeLine(targetId, (line) => ({ ...line, quantity: to.quantity, unit: to.unit }));
    } else if (kind === 'substitution') {
      const to = deviation.to as unknown as SubstitutionValue;
      changeLine(targetId, (line) => ({
        ...line,
        displayName: to.displayName,
        quantity: to.quantity ?? line.quantity,
        unit: to.quantity === null ? line.unit : to.unit,
        ingredientId: null,
        preparation: null,
      }));
    } else if (kind === 'omission') {
      changeLine(targetId, () => null);
    } else if (kind === 'addition') {
      const to = deviation.to as unknown as SubstitutionValue;
      const last = groups.at(-1);
      if (last) {
        last.items.push({
          id: newId(),
          quantity: to.quantity,
          unit: to.unit,
          ingredientId: null,
          displayName: to.displayName,
          preparation: null,
          optional: false,
          note: null,
        });
      }
    } else if (kind === 'time_change') {
      const seconds = (deviation.to as { durationSec: number }).durationSec;
      changeStep(targetId, (step) => ({
        ...step,
        timers: step.timers.map((timer) =>
          timer.id === deviation.timerId
            ? { ...timer, durationSec: seconds, maxDurationSec: null }
            : timer,
        ),
      }));
    } else if (kind === 'temperature_change') {
      const to = deviation.to as unknown as TemperatureValue;
      changeStep(targetId, (step) => ({
        ...step,
        temperature: step.temperature ? { ...step.temperature, ...to } : null,
      }));
    } else if (kind === 'step_change') {
      const text = (deviation.to as { text?: string } | null)?.text;
      if (text) changeStep(targetId, (step) => ({ ...step, text }));
    } else if (deviation.note) {
      notes.push(deviation.note);
    }
  }

  const extra = notes.join('\n');
  return {
    ...content,
    ingredientGroups: groups,
    steps,
    notes: extra ? [content.notes, extra].filter(Boolean).join('\n\n') : content.notes,
  };
}

/** Amounts of the cooked servings back to the servings of the version, and the other way. */
export function scaleDeviationAmount(amount: DeviationAmount, factor: number): DeviationAmount {
  const { quantity } = amount;
  return {
    ...amount,
    quantity: quantity === null ? null : mapQuantity(quantity, (value) => value * factor),
  };
}

export interface RepeatedDeviation {
  /** The latest of the repeated deviations, ready to apply. */
  deviation: Deviation;
  count: number;
}

const upper = (quantity: Quantity | null) =>
  quantity === null ? null : typeof quantity === 'number' ? quantity : quantity.max;

/** Whether a change went up or down, for amounts and times. Null when that cannot be told. */
function direction(deviation: Deviation): number | null {
  if (deviation.kind === 'quantity_change') {
    const from = upper(asAmount(deviation.from).quantity);
    const to = upper(asAmount(deviation.to).quantity);
    if (
      from === null ||
      to === null ||
      asAmount(deviation.from).unit !== asAmount(deviation.to).unit
    ) {
      return null;
    }
    return Math.sign(to - from);
  }
  if (deviation.kind === 'time_change' || deviation.kind === 'temperature_change') {
    const value = (side: unknown) =>
      (side as { durationSec?: number; value?: number }).durationSec ??
      (side as { value?: number }).value ??
      0;
    return Math.sign(value(deviation.to) - value(deviation.from));
  }
  return 0;
}

const comparable: readonly DeviationKind[] = [
  'quantity_change',
  'substitution',
  'omission',
  'time_change',
  'temperature_change',
];

/**
 * The same change in at least `min` of the last `window` logs, always in the same direction.
 * `sessions` holds the deviations of each log, newest first.
 */
export function repeatedDeviations(
  sessions: readonly (readonly Deviation[])[],
  { min = 2, window = 5 } = {},
): RepeatedDeviation[] {
  const groups = new Map<string, Deviation[]>();
  for (const deviations of sessions.slice(0, window)) {
    const seen = new Set<string>();
    for (const deviation of deviations) {
      if (!comparable.includes(deviation.kind) || deviation.targetId === null) continue;
      const key = `${deviation.kind}:${deviation.targetId}:${deviation.timerId ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      groups.set(key, [...(groups.get(key) ?? []), deviation]);
    }
  }
  return [...groups.values()]
    .filter((list) => list.length >= min)
    .filter((list) => new Set(list.map(direction)).size === 1 && direction(list[0]!) !== null)
    .map((list) => ({ deviation: list[0]!, count: list.length }));
}

export interface EffortCheck {
  statedMin: number;
  measuredMin: number;
}

/**
 * Compares the stated working time with what cook mode measured. Speaks up when at least two
 * logs agree that it takes a quarter longer or shorter, and at least five minutes.
 */
export function effortCheck(
  statedMin: number | null,
  measuredSeconds: readonly (number | null)[],
): EffortCheck | null {
  const values = measuredSeconds
    .filter((value): value is number => value !== null && value > 60)
    .map((value) => value / 60)
    .sort((a, b) => a - b);
  if (statedMin === null || statedMin <= 0 || values.length < 2) return null;
  const middle = values.length / 2;
  const median =
    values.length % 2 === 0
      ? (values[middle - 1]! + values[middle]!) / 2
      : values[Math.floor(middle)]!;
  const measuredMin = Math.round(median / 5) * 5 || Math.round(median);
  const gap = Math.abs(median - statedMin);
  if (gap < 5 || gap / statedMin < 0.25) return null;
  return { statedMin, measuredMin };
}
