import type { Price } from '@kirja/contracts';
import { getLocales } from 'expo-localization';

const byRegion: Record<string, string> = {
  AU: 'AUD',
  CA: 'CAD',
  CH: 'CHF',
  CZ: 'CZK',
  DK: 'DKK',
  GB: 'GBP',
  LI: 'CHF',
  NO: 'NOK',
  NZ: 'NZD',
  PL: 'PLN',
  SE: 'SEK',
  US: 'USD',
};

export const isCurrency = (code: string) => /^[A-Z]{3}$/.test(code);

/** The currency someone probably pays in: as the last time, or that of the country. */
export function usualCurrency(prices: readonly (Price | null)[]): string {
  const [last] = prices
    .filter((price) => price !== null)
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn));
  if (last) return last.currency;
  const [locale] = getLocales();
  // Browsers only tell the region, if at all.
  return locale?.currencyCode ?? byRegion[locale?.regionCode ?? ''] ?? 'EUR';
}
