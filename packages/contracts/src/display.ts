import { z } from 'zod';

/** Colors of the most important button, of what is chosen and of links. */
export const accents = ['red', 'green', 'petrol', 'blue', 'violet', 'brown'] as const;
export type Accent = (typeof accents)[number];

/** How Kirja is shown on one device. Everything left out is as designed. */
export const displaySchema = z.object({
  textSize: z.enum(['normal', 'large', 'huge']).default('normal').catch('normal'),
  accent: z.enum(accents).default('red').catch('red'),
  /** Darker grays and clearer outlines. */
  contrast: z.boolean().default(false).catch(false),
  /** Messages wait until they are closed, and everything works without swiping. */
  calm: z.boolean().default(false).catch(false),
  /** Only what is needed to cook and shop. */
  simple: z.boolean().default(false).catch(false),
});
export type Display = z.infer<typeof displaySchema>;
