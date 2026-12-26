import type { ExchangeRates } from '@kirja/contracts';

/** The currency sums are shown in, and how to get there from others. */
export interface Money {
  currency: string;
  rates: ExchangeRates['rates'];
}

/** Null without a rate for one of the two. */
export function convertMoney(amount: number, from: string, to: Money): number | null {
  if (from === to.currency) return amount;
  const rateOf = (code: string) => (code === 'EUR' ? 1 : to.rates[code]);
  const [source, target] = [rateOf(from), rateOf(to.currency)];
  return source && target ? (amount / source) * target : null;
}
