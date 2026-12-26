import { z } from 'zod';
import { energySchema, unitSchema } from './model/recipe-content';

/** What is known about a package with a barcode. */
export const packagedProductSchema = z.object({
  name: z.string().min(1).max(200),
  quantity: z.number().positive().nullable().describe('What is in one package'),
  unit: unitSchema.nullable(),
  energy: energySchema.nullable(),
});
export type PackagedProduct = z.infer<typeof packagedProductSchema>;

export const productAnswerSchema = z.object({
  product: packagedProductSchema.nullable(),
  reason: z
    .enum(['unknown', 'unavailable', 'off'])
    .nullable()
    .describe('Why there is no product: nobody entered it, no answer, or turned off here'),
});
export type ProductAnswer = z.infer<typeof productAnswerSchema>;
