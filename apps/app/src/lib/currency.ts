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

/** For example "Euro", the code where names are not available. */
export function currencyName(code: string, language: string): string {
  try {
    return new Intl.DisplayNames(language, { type: 'currency' }).of(code) ?? code;
  } catch {
    return code;
  }
}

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
