import type { Pan, Quantity, Unit } from '@kirja/contracts';
import { mapQuantity, upperEnd } from './numbers';
import {
  convert,
  tidy,
  toBase,
  units,
  type Amount,
  type ConversionHints,
  type UnitSystem,
} from './units';

export interface ScaledAmount extends Amount {
  /** The calculated value before rounding, set only when rounding changed it noticeably. */
  exact: Quantity | null;
}

export interface ScaleOptions extends ConversionHints {
  factor: number;
  system: UnitSystem;
  /** Things like eggs that nobody halves. */
  indivisible?: boolean;
}

/** Amount for other servings, in the units of the reader, rounded to what a cook can measure. */
export function scaleAmount(amount: Amount, options: ScaleOptions): ScaledAmount {
  const { factor, system, indivisible = false } = options;
  const converted = convert(
    { ...amount, quantity: mapQuantity(amount.quantity, (value) => value * factor) },
    system,
    options,
  );
  const isConverted = converted.unit !== amount.unit && toBase(amount) !== null;
  // What the author wrote is shown as written.
  if (factor === 1 && (!isConverted || isSameSystem(amount.unit, converted.unit))) {
    return { ...converted, exact: null };
  }
  const rounded = mapQuantity(converted.quantity, (value) =>
    roundFor(value, converted.unit, indivisible),
  );
  const result = tidy({ quantity: rounded, unit: converted.unit });
  return {
    ...result,
    exact: isNoticeable(converted.quantity, rounded) ? converted.quantity : null,
  };
}

const isSameSystem = (a: Unit | null, b: Unit | null) =>
  a !== null && b !== null && units[a].system === units[b].system;

function isNoticeable(exact: Quantity, rounded: Quantity): boolean {
  const pairs =
    typeof exact === 'number' || typeof rounded === 'number'
      ? [[exact as number, rounded as number]]
      : [
          [exact.min, rounded.min],
          [exact.max, rounded.max],
        ];
  return pairs.some(([a, b]) => a! > 0 && Math.abs(a! - b!) / a! > 0.04);
}

const toStep = (value: number, step: number) => Math.round(value / step) * step;

function roundFor(value: number, unit: Unit | null, indivisible: boolean): number {
  if (value === 0) return 0;
  if (unit === 'g' || unit === 'ml') return Math.max(roundMeasured(value), 0.1);
  if (unit === 'kg' || unit === 'l') return roundMeasured(value * 1000) / 1000;
  if (unit === 'oz' || unit === 'fl_oz') return toStep(value, value < 2 ? 0.25 : 0.5) || 0.25;
  if (unit === 'cup') return roundCups(value);
  if (unit === 'lb' || unit === 'pint' || unit === 'quart') return toStep(value, 0.25) || 0.25;
  if (unit === 'tbsp' || unit === 'tsp') {
    if (value < 0.2) return 0.125;
    return value < 0.75 ? toStep(value, 0.25) : toStep(value, 0.5);
  }
  if (unit === 'cm') return toStep(value, 0.5) || 0.5;
  if (unit === 'mg' || unit === 'cl' || unit === 'dl') return toStep(value, 0.1) || 0.1;
  if (indivisible || unit === 'drop' || unit === 'leaf') return Math.max(1, Math.round(value));
  // Pieces, cans, bunches: halves are fine while there are few of them.
  if (value < 0.4) return 0.25;
  return value < 4 ? toStep(value, 0.5) : Math.round(value);
}

/** Steps that stay within about two percent, so that doughs still work. */
function roundMeasured(value: number): number {
  if (value < 1) return toStep(value, 0.1);
  if (value < 10) return toStep(value, 0.5);
  if (value < 50) return Math.round(value);
  if (value < 250) return toStep(value, 5);
  if (value < 1000) return toStep(value, 10);
  return toStep(value, 25);
}

function roundCups(value: number): number {
  const whole = Math.floor(value);
  const steps = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1];
  const rest = value - whole;
  const nearest = steps.reduce((best, step) =>
    Math.abs(step - rest) < Math.abs(best - rest) ? step : best,
  );
  return whole + nearest || 1 / 4;
}

export function panArea(pan: Pan): number {
  switch (pan.shape) {
    case 'round':
      return Math.PI * (pan.diameterCm / 2) ** 2;
    case 'rect':
      return pan.widthCm * pan.lengthCm;
    case 'square':
      return pan.sideCm ** 2;
  }
}

/** The height of the cake stays the same, so amounts follow the area. */
export const panFactor = (from: Pan, to: Pan): number => panArea(to) / panArea(from);

/**
 * What the recipe has to be multiplied with so that `wanted` of one ingredient is what it takes.
 * Null when the two cannot be compared, such as grams of something counted in pieces.
 */
export function factorFor(
  amount: Amount,
  wanted: Amount,
  { densityGPerMl }: ConversionHints = {},
): number | null {
  const ratio = (to: Quantity, from: Quantity) => {
    const factor = upperEnd(to) / upperEnd(from);
    return Number.isFinite(factor) && factor > 0 ? factor : null;
  };
  if (amount.unit === wanted.unit) return ratio(wanted.quantity, amount.quantity);
  const from = toBase(amount);
  const to = toBase(wanted);
  if (!from || !to) return null;
  if (from.kind === to.kind) return ratio(to.quantity, from.quantity);
  if (!densityGPerMl) return null;
  const grams = ({ kind, quantity }: typeof from) =>
    kind === 'mass' ? quantity : mapQuantity(quantity, (ml) => ml * densityGPerMl);
  return ratio(grams(to), grams(from));
}
