import { z } from 'zod';
import { languageSchema } from './model/entities';
import { dietTagSchema, equipmentKinds, ovenModeSchema, unitSchema } from './model/recipe-content';

/*
 * Files of a recipe collection, as people write them in YAML. Keys are snake_case because that
 * is what YAML authors expect. Structure and amounts are written once, the texts once per
 * language, so that adding a language never touches the amounts.
 */

const key = z
  .string()
  .regex(/^[a-z0-9][a-z0-9_]*$/, 'lower case letters, digits and _ only')
  .max(64);
const text = (max: number) => z.string().trim().min(1).max(max);
const minutes = z.number().int().nonnegative();

export const fileRangeSchema = z
  .object({ min: z.number().nonnegative(), max: z.number().nonnegative() })
  .strict()
  .describe('From min to max, for example 15 to 20 minutes');
export const fileAmountSchema = z
  .union([z.number().nonnegative(), fileRangeSchema])
  .describe('A number or a range. Leave it out for "to taste".');

const ingredientFields = {
  amount: fileAmountSchema.optional(),
  unit: unitSchema.optional().describe('Unit code. Leave it out for counts such as 3 eggs.'),
  optional: z.boolean().optional().describe('Can be left out'),
};

export const fileIngredientSchema = z
  .object({
    id: key.describe('Stays the same when the file changes. Texts refer to it.'),
    ...ingredientFields,
  })
  .strict();

export const fileGroupSchema = z
  .object({
    id: key.optional().describe('Gives the group a name, the texts then need groups.<id>'),
    items: z.array(fileIngredientSchema).min(1).max(200),
  })
  .strict();

export const fileTimerSchema = z
  .object({
    id: key.describe('Unique in the recipe. Texts need timers.<id> as its label.'),
    minutes: z
      .union([z.number().positive(), fileRangeSchema])
      .describe('Duration in minutes, a range such as { min: 15, max: 20 } or 0.5'),
    kind: z.enum(['passive', 'active']).describe('Whether the cook is busy meanwhile'),
  })
  .strict();

export const fileTemperatureSchema = z
  .object({
    value: z.number(),
    unit: z.enum(['C', 'F']).describe('As the recipe was written. The app converts.'),
    oven_mode: ovenModeSchema.optional().describe('Only for the oven'),
  })
  .strict();

export const fileStepSchema = z
  .object({
    id: key.describe('Stays the same when the file changes. Texts refer to it.'),
    uses: z.array(key).max(60).optional().describe('Ingredients used in this step'),
    timers: z.array(fileTimerSchema).max(10).optional(),
    temperature: fileTemperatureSchema.optional(),
    depends_on: z
      .array(key)
      .max(60)
      .optional()
      .describe('Earlier steps that must be done first. Without it: the step before.'),
    can_hold_min: minutes.optional().describe('Minutes the result can wait'),
    equipment: z.array(z.enum(equipmentKinds)).max(6).optional(),
  })
  .strict();

export const fileIngredientTextSchema = z.union([
  text(200),
  z
    .object({
      name: text(200),
      preparation: text(300).optional().describe('For example "finely chopped"'),
      note: text(500).optional(),
    })
    .strict(),
]);

const textFields = {
  ingredients: z
    .record(key, fileIngredientTextSchema)
    .describe('Name of every ingredient, or { name, preparation, note }'),
  steps: z.record(key, text(4000)).describe('Text of every step'),
  timers: z.record(key, text(80)).optional().describe('Short label of every timer'),
  groups: z.record(key, text(120)).optional().describe('Name of every group with an id'),
};

export const fileTextsSchema = z
  .object({
    title: text(200),
    description: text(5000).optional(),
    notes: text(5000).optional(),
    yield: text(80).optional().describe('What the recipe makes, for example "pieces"'),
    variant: text(120).optional().describe('Name of the main variant, "Original" when left out'),
    ...textFields,
  })
  .strict();

export const fileVariantTextsSchema = z
  .object({
    name: text(120),
    description: text(5000).optional(),
    notes: text(5000).optional(),
    ingredients: textFields.ingredients.optional(),
    steps: textFields.steps.optional(),
    timers: textFields.timers,
    groups: textFields.groups,
  })
  .strict();

const panFields = {
  round: z.object({ shape: z.literal('round'), diameter_cm: z.number().positive() }).strict(),
  rect: z
    .object({
      shape: z.literal('rect'),
      width_cm: z.number().positive(),
      length_cm: z.number().positive(),
    })
    .strict(),
  square: z.object({ shape: z.literal('square'), side_cm: z.number().positive() }).strict(),
};
export const filePanSchema = z
  .discriminatedUnion('shape', [panFields.round, panFields.rect, panFields.square])
  .describe('Baking pan the amounts are for');

export const fileVariantSchema = z
  .object({
    id: key,
    diet_tags: z.array(dietTagSchema).optional(),
    excluded_ingredients: z
      .array(text(120))
      .optional()
      .describe('Ingredients it must not contain, in the original language'),
    ingredients: z
      .array(
        fileIngredientSchema.extend({
          group: key.optional().describe('Group of a new ingredient, the last one when left out'),
        }),
      )
      .optional()
      .describe('An ingredient with a known id replaces it, a new id adds one'),
    remove_ingredients: z.array(key).optional(),
    steps: z
      .array(fileStepSchema.extend({ after: key.optional().describe('Where a new step goes') }))
      .optional()
      .describe('A step with a known id replaces it, a new id adds one'),
    remove_steps: z.array(key).optional(),
    servings: z.number().positive().optional(),
    texts: z.record(languageSchema, fileVariantTextsSchema),
  })
  .strict();

const provenance = {
  origin: z
    .enum(['ai', 'human', 'ai_reviewed'])
    .describe('ai: written by AI. ai_reviewed: written by AI, checked by a person.'),
  authors: z
    .array(
      z
        .object({
          name: text(120).describe('For AI the model, for example "AI (model-name)"'),
          github: z
            .string()
            .regex(/^[A-Za-z0-9-]{1,39}$/)
            .optional(),
        })
        .strict(),
    )
    .min(1),
  license: z.literal('CC-BY-4.0'),
};

export const recipeFileSchema = z
  .object({
    $schema: z.string().optional(),
    original_language: languageSchema.describe('Language the recipe was written in'),
    ...provenance,
    source: z
      .object({
        url: z.url({ protocol: /^https?$/ }).optional(),
        attribution: text(300),
      })
      .strict()
      .optional()
      .describe('Only for recipes the author may share. Never copied from books or websites.'),
    categories: z.array(key).min(1).describe('Keys of built-in categories'),
    tags: z.array(text(60)).max(20).optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    servings: z.number().positive(),
    times: z
      .object({
        prep_min: minutes.optional(),
        active_min: minutes.optional(),
        passive_min: minutes.optional(),
        total_min: minutes.optional(),
      })
      .strict(),
    pan: filePanSchema.optional(),
    diet_tags: z.array(dietTagSchema).optional().describe('Diets the main variant fits'),
    ingredient_groups: z.array(fileGroupSchema).min(1).max(40),
    steps: z.array(fileStepSchema).min(1).max(120),
    texts: z
      .record(languageSchema, fileTextsSchema)
      .describe('Texts per language. German and English are required.'),
    variants: z.array(fileVariantSchema).max(20).optional(),
  })
  .strict();
export type RecipeFile = z.infer<typeof recipeFileSchema>;
export type FileStep = z.infer<typeof fileStepSchema>;
export type FileIngredient = z.infer<typeof fileIngredientSchema>;
export type FileVariant = z.infer<typeof fileVariantSchema>;

export const menuFileSchema = z
  .object({
    $schema: z.string().optional(),
    ...provenance,
    serve_at: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'HH:MM')
      .describe('When the meal goes on the table, local time'),
    servings: z.number().positive(),
    courses: z
      .array(
        z
          .object({
            recipe: z
              .string()
              .regex(/^[a-z0-9-]+$/)
              .describe('File name without .yaml'),
            variant: key.optional(),
          })
          .strict(),
      )
      .min(2)
      .max(12),
    texts: z.record(
      languageSchema,
      z.object({ title: text(200), description: text(2000).optional() }).strict(),
    ),
  })
  .strict();
export type MenuFile = z.infer<typeof menuFileSchema>;

export const collectionFileSchema = z
  .object({
    $schema: z.string().optional(),
    key: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .max(80)
      .describe('Stable key, never change it'),
    name: text(80).describe('Name of the library in the app'),
  })
  .strict();
export type CollectionFile = z.infer<typeof collectionFileSchema>;
