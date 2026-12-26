import { z } from 'zod';
import { currencySchema } from './money';

const price = z.number().min(0).max(100_000);

export const aiPriceSchema = z.object({
  input: price.describe('Price of a million tokens that the model reads'),
  output: price.describe('Price of a million tokens that the model writes'),
});
export type AiPrice = z.infer<typeof aiPriceSchema>;

export const aiPricesSchema = z.object({
  currency: currencySchema,
  models: z.record(z.string().min(1).max(200), aiPriceSchema).describe('By the name of the model'),
});
export type AiPrices = z.infer<typeof aiPricesSchema>;

const limit = z.number().positive().max(1e12).nullable();

export const aiLimitsSchema = z.object({
  unit: z.enum(['cost', 'tokens']).describe('What the limits count, cost in the currency above'),
  perPerson: limit.describe('For every person in a calendar month, null without a limit'),
  server: limit.describe('For all together in a calendar month, null without a limit'),
});
export type AiLimits = z.infer<typeof aiLimitsSchema>;

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const aiAmountSchema = z.object({
  requests: z.number().int().describe('Answers of the model, a repeated question counts again'),
  estimated: z.number().int().describe('Of these, how many the provider told no tokens for'),
  inputTokens: z.number(),
  outputTokens: z.number(),
  cost: z.number().nullable().describe('With the prices of today, null when none is known'),
  isComplete: z.boolean().describe('False when a model without a price is part of it'),
});
export type AiAmount = z.infer<typeof aiAmountSchema>;

export const aiUsageOverviewSchema = z.object({
  month: month.describe('Calendar month in UTC'),
  months: z.array(month).describe('Months with entries and the current one, newest first'),
  currency: currencySchema,
  limits: aiLimitsSchema,
  total: aiAmountSchema,
  tasks: z.array(aiAmountSchema.extend({ task: z.string() })),
  people: z.array(
    aiAmountSchema.extend({
      userId: z.string().nullable().describe('Null for deleted accounts together'),
      name: z.string(),
    }),
  ),
  models: z.array(
    aiAmountSchema.extend({
      model: z.string(),
      price: aiPriceSchema.nullable(),
      isInUse: z.boolean().describe('Whether the server is set up with it'),
    }),
  ),
});
export type AiUsageOverview = z.infer<typeof aiUsageOverviewSchema>;

export const aiUsageQuerySchema = z.object({ month: month.optional() });
export const aiUsageChangeSchema = z.object({
  prices: aiPricesSchema.optional(),
  limits: aiLimitsSchema.optional(),
});
export type AiUsageChange = z.infer<typeof aiUsageChangeSchema>;

/** Task name of the test on the server page. */
export const AI_TEST = 'test';
