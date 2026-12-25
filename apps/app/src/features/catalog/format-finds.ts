import type { Price } from '@kirja/contracts';
import { formatAmount } from '@kirja/core';
import { formatMoney } from '@/lib/format';

/** For example "0,79 €, 1 kg". */
export const formatAmountPrice = ({ amount, currency, quantity, unit }: Price, language: string) =>
  [formatMoney(amount, currency), formatAmount({ quantity, unit }, language)].join(', ');
