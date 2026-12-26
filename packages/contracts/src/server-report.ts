import { z } from 'zod';

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const serverProblemKindSchema = z.enum([
  'database',
  'request',
  'ai_key',
  'ai_unavailable',
  'collection',
  'cleanup',
]);

/** Written by kirja.sh after a backup of the night. */
export const nightlyBackupSchema = z.object({
  problem: z
    .enum(['backup', 'check', 'copy'])
    .nullable()
    .describe('What failed last night, null when everything worked'),
  checkedAt: z.number().nullable().describe('When a backup was last restored as a test'),
  recipes: z.number().int().nullable().describe('Recipes found in it'),
  photos: z.number().int().nullable().describe('Files of photos found in it'),
  copiedAt: z.number().nullable().describe('When a backup last reached the second place'),
});
export type NightlyBackup = z.infer<typeof nightlyBackupSchema>;

/** Limits of AI of which most is used up, as parts of 1. */
export const aiWarningsSchema = z.object({
  server: z.number().nullable(),
  people: z.array(z.object({ name: z.string(), share: z.number() })),
});
export type AiWarnings = z.infer<typeof aiWarningsSchema>;

export const serverReportQuerySchema = z.object({ month: month.optional() });
export const serverReportSchema = z.object({
  month: month.describe('Calendar month in UTC'),
  months: z.array(month).describe('Months with a report, the newest first'),
  backups: z.number().int().describe('Backups of the night that worked'),
  failedBackups: z.number().int().describe('Nights in which backup, check or copy failed'),
  problems: z.array(z.object({ kind: serverProblemKindSchema, count: z.number().int() })),
  freeBytes: z.number().nullable().describe('Free space at the end of the month'),
  ai: z
    .object({
      requests: z.number().int(),
      cost: z.number().nullable().describe('Estimate, null without any price'),
      currency: z.string(),
      isComplete: z.boolean().describe('False when a price is missing'),
    })
    .nullable()
    .describe('Null when nobody used AI'),
});
export type ServerReport = z.infer<typeof serverReportSchema>;
export { month as reportMonthSchema };
