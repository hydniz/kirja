import { z } from 'zod';

/** The euro and the currencies the European Central Bank publishes a rate for. */
export const currencies = [
  ...['EUR', 'CHF', 'USD', 'GBP', 'DKK', 'SEK', 'NOK', 'PLN', 'CZK', 'HUF', 'RON'],
  ...['TRY', 'ISK', 'CAD', 'AUD', 'NZD', 'JPY', 'CNY', 'HKD', 'SGD', 'KRW', 'INR'],
  ...['IDR', 'MYR', 'PHP', 'THB', 'ILS', 'ZAR', 'BRL', 'MXN'],
] as const;
export type Currency = (typeof currencies)[number];

export const currencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .describe('ISO 4217 code');

export const exchangeRatesSchema = z.object({
  day: z.iso.date().nullable().describe('Day of the rates, null when there are none'),
  rates: z
    .record(currencySchema, z.number().positive())
    .describe('How much of a currency one euro is worth'),
});
export type ExchangeRates = z.infer<typeof exchangeRatesSchema>;
