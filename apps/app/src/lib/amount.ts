import type { Unit } from '@kirja/contracts';
import {
  convert,
  formatAmount,
  parseIngredient,
  upperEnd,
  type ConversionHints,
} from '@kirja/core';
import { useCallback } from 'react';
import { useSettings } from '@/features/settings/use-settings';
import i18next from '@/i18n';

/** An amount in the store or at home. Null when nobody counted. */
export interface CountedAmount {
  quantity: number | null;
  unit: Unit | null;
}

/** Writes amounts in the units of the reader, empty for uncounted ones. */
export function useAmountText(): (amount: CountedAmount, hints?: ConversionHints) => string {
  const system = useSettings()?.units ?? 'metric';
  return useCallback(
    ({ quantity, unit }, hints) =>
      quantity === null
        ? ''
        : formatAmount(convert({ quantity, unit }, system, hints), i18next.language),
    [system],
  );
}

/** Reads "500 g", "2" or nothing at all. Undefined for anything else. */
export function readAmount(text: string): CountedAmount | undefined {
  if (text.trim() === '') return { quantity: null, unit: null };
  const { quantity, unit, name } = parseIngredient(text, i18next.language);
  if (quantity === null || name.trim() !== '') return undefined;
  return { quantity: upperEnd(quantity), unit };
}
