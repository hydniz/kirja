import type { Deviation } from '@kirja/contracts';
import { formatAmount, formatClock } from '@kirja/core';
import type { TFunction } from 'i18next';

type Named = { displayName?: string; quantity?: unknown; unit?: string | null } | null;

/** One short line for a deviation in the cook log. */
export function describeDeviation(deviation: Deviation, t: TFunction, language: string): string {
  const from = deviation.from as Named;
  const to = deviation.to as Named;
  const name = from?.displayName ?? '';
  switch (deviation.kind) {
    case 'quantity_change':
      return t('cook.changedAmount', {
        name,
        amount: formatAmount(
          { quantity: to?.quantity as never, unit: (to?.unit ?? null) as never },
          language,
        ),
      });
    case 'substitution':
      return t('cook.swapped', { from: name, to: to?.displayName ?? '' });
    case 'omission':
      return t('cook.without', { name });
    case 'addition':
      return t('cook.with', { name: to?.displayName ?? '' });
    case 'time_change':
      return t('cook.changedTime', {
        time: formatClock((deviation.to as { durationSec: number }).durationSec),
      });
    case 'temperature_change': {
      const { value, unit } = deviation.to as { value: number; unit: string };
      return t('cook.changedTemperature', { value: `${value} °${unit}` });
    }
    case 'step_change':
      return (deviation.to as { text: string }).text;
    default:
      return deviation.note ?? '';
  }
}

/** Deviations that change the recipe, unlike free notes. */
export const changesRecipe = (deviation: Deviation) => deviation.kind !== 'free_text';
