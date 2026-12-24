import type { Unit } from '@kirja/contracts';
import {
  convert,
  formatAmount,
  nameWithAmount,
  parseAmount,
  upperEnd,
  type ConversionHints,
  type Product,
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

/** Writes a product with its amount: "6 Eier", "200 g Feta", "Olivenöl". */
export function useProductText(): (item: CountedAmount & { product: Product }) => string {
  const amountText = useAmountText();
  return useCallback(
    (item) =>
      [amountText(item, item.product), nameWithAmount(item.product, item.quantity, item.unit)]
        .filter(Boolean)
        .join(' '),
    [amountText],
  );
}

/** Reads "500 g", "2" or nothing at all. Undefined for anything else. */
export function readAmount(text: string): CountedAmount | undefined {
  if (text.trim() === '') return { quantity: null, unit: null };
  const amount = parseAmount(text, i18next.language);
  return amount ? { quantity: upperEnd(amount.quantity), unit: amount.unit } : undefined;
}
