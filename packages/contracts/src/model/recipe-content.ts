import { z } from 'zod';
import { currencySchema } from '../money';

/** Canonical unit codes. Display names and conversions live in packages/core. */
export const unitCodes = [
  'g',
  'kg',
  'mg',
  'ml',
  'cl',
  'dl',
  'l',
  'oz',
  'lb',
  'fl_oz',
  'cup',
  'pint',
  'quart',
  'tbsp',
  'tsp',
  'knife_tip',
  'pinch',
  'dash',
  'drop',
  'handful',
  'piece',
  'bunch',
  'clove',
  'can',
  'pack',
  'cube',
  'tub',
  'slice',
  'sprig',
  'stalk',
  'leaf',
  'head',
  'sheet',
  'bottle',
  'jar',
  'cm',
] as const;
export const unitSchema = z.enum(unitCodes);
export type Unit = z.infer<typeof unitSchema>;

export const rangeSchema = z
  .object({
    min: z.number().nonnegative().describe('Lower end'),
    max: z.number().nonnegative().describe('Upper end'),
  })
  .refine((range) => range.min <= range.max, 'min must not be above max');
export const quantitySchema = z.union([z.number().nonnegative(), rangeSchema]);
export type Quantity = z.infer<typeof quantitySchema>;

export const priceSchema = z.object({
  amount: z.number().nonnegative().max(1e6).describe('Paid for the quantity, in the currency'),
  currency: currencySchema,
  quantity: z.number().positive().describe('How much that bought'),
  unit: unitSchema.nullable(),
  paidOn: z.iso.date().describe('Day of the receipt, or when it was typed in'),
});
export type Price = z.infer<typeof priceSchema>;

export const stapleSchema = z.object({
  quantity: z.number().positive().nullable().describe('Buy more below this, null when it is gone'),
  unit: unitSchema.nullable(),
});
export type Staple = z.infer<typeof stapleSchema>;

export const packageSchema = z.object({
  code: z
    .string()
    .regex(/^(\d{8}|\d{13})$/)
    .describe('Number under the barcode'),
  text: z.string().min(1).max(200).describe('Name it got in the pantry'),
  quantity: z.number().positive().nullable().describe('What is in one package'),
  unit: unitSchema.nullable(),
});
export type Package = z.infer<typeof packageSchema>;

export const nutrientsSchema = z.object({
  proteinG: z.number().nonnegative().max(100).nullable(),
  fatG: z.number().nonnegative().max(100).nullable(),
  carbsG: z.number().nonnegative().max(100).nullable(),
});
export type Nutrients = z.infer<typeof nutrientsSchema>;

export const energySchema = z.object({
  kcal: z.number().nonnegative().max(1000).describe('Per 100 of the unit'),
  per: z.enum(['g', 'ml']),
  isEstimate: z.boolean().describe('Guessed by AI, not read from a label or typed in'),
  nutrients: nutrientsSchema.optional().describe('Grams per 100 of the unit, where known'),
});
export type Energy = z.infer<typeof energySchema>;

const id = z.string().min(1).max(64);

export const ingredientLineSchema = z.object({
  id: id.describe('Stays the same across versions, so that versions can be compared'),
  quantity: quantitySchema.nullable().describe('Number, range, or null for "to taste"'),
  unit: unitSchema.nullable().describe('Unit code, null for plain counts or no amount'),
  ingredientId: z.uuid().nullable().describe('Entry in the ingredient catalog'),
  displayName: z.string().min(1).max(200).describe('Name as written in the recipe'),
  preparation: z.string().max(300).nullable().describe('For example "finely chopped"'),
  optional: z.boolean().describe('Can be left out'),
  note: z.string().max(500).nullable().describe('Remark of the author'),
});
export type IngredientLine = z.infer<typeof ingredientLineSchema>;

export const ingredientGroupSchema = z.object({
  name: z.string().max(120).nullable().describe('For example "For the dough"'),
  items: z.array(ingredientLineSchema).max(200).describe('Ingredients in order'),
});
export type IngredientGroup = z.infer<typeof ingredientGroupSchema>;

export const ovenModes = ['top_bottom', 'fan', 'grill'] as const;
export const ovenModeSchema = z.enum(ovenModes);
export type OvenMode = z.infer<typeof ovenModeSchema>;

export const temperatureSchema = z.object({
  value: z.number().describe('Degrees in the given unit'),
  unit: z.enum(['C', 'F']).describe('Celsius or Fahrenheit, as the author gave it'),
  ovenMode: ovenModeSchema.nullable().describe('Heating mode, null when it is not an oven'),
});
export type Temperature = z.infer<typeof temperatureSchema>;

export const stepTimerSchema = z.object({
  id: id.describe('Stays the same across versions'),
  label: z.string().max(80).describe('Short name shown on the running timer'),
  durationSec: z.number().int().positive().describe('Duration, the lower end for ranges'),
  maxDurationSec: z.number().int().positive().nullable().describe('Upper end of a range'),
  kind: z.enum(['passive', 'active']).describe('Whether the cook is busy during this time'),
});
export type StepTimer = z.infer<typeof stepTimerSchema>;

export const equipmentKinds = ['oven', 'burner', 'mixer', 'grill', 'fridge', 'freezer'] as const;

export const stepSchema = z.object({
  id: id.describe('Stays the same across versions, so that versions can be compared'),
  text: z.string().min(1).max(4000).describe('Instruction as shown'),
  ingredientLineIds: z.array(id).max(60).describe('Ingredients used in this step'),
  mediaIds: z.array(z.uuid()).max(20).describe('Photos of this step'),
  timers: z.array(stepTimerSchema).max(10).describe('Durations found in the text or added'),
  temperature: temperatureSchema.nullable().describe('Temperature this step needs'),
  dependsOnStepIds: z
    .array(id)
    .max(60)
    .nullable()
    .describe('Steps that must be done before, null means the previous one'),
  canHoldMin: z.number().int().nonnegative().nullable().describe('Minutes the result can wait'),
  equipment: z.array(z.enum(equipmentKinds)).max(6).describe('What is occupied meanwhile'),
});
export type Step = z.infer<typeof stepSchema>;

export const timesSchema = z.object({
  prepMin: z.number().int().nonnegative().nullable().describe('Preparation'),
  activeMin: z.number().int().nonnegative().nullable().describe('Work at the stove or table'),
  passiveMin: z.number().int().nonnegative().nullable().describe('Waiting, for example resting'),
  totalMin: z.number().int().nonnegative().nullable().describe('From start to finish'),
});
export type Times = z.infer<typeof timesSchema>;

export const panSchema = z.discriminatedUnion('shape', [
  z.object({ shape: z.literal('round'), diameterCm: z.number().positive() }),
  z.object({
    shape: z.literal('rect'),
    widthCm: z.number().positive(),
    lengthCm: z.number().positive(),
  }),
  z.object({ shape: z.literal('square'), sideCm: z.number().positive() }),
]);
export type Pan = z.infer<typeof panSchema>;

export const sourceSchema = z.object({
  kind: z.enum(['manual', 'photo', 'url', 'text', 'ai_variant', 'ai_leftovers', 'collection']),
  url: z
    .url({ protocol: /^https?$/ })
    .nullable()
    .describe('Page the recipe came from'),
  mediaIds: z.array(z.uuid()).describe('Photographed pages'),
  attribution: z.string().max(300).nullable().describe('Author or book'),
});
export type Source = z.infer<typeof sourceSchema>;

export const originValues = [
  'user',
  'imported_url',
  'imported_text',
  'imported_photo',
  'ai',
  'ai_edited',
  'community',
] as const;
export const originSchema = z.enum(originValues);
export type Origin = z.infer<typeof originSchema>;

export const dietTags = [
  'vegan',
  'vegetarian',
  'gluten_free',
  'lactose_free',
  'nut_free',
  'low_carb',
] as const;
export const dietTagSchema = z.enum(dietTags);
export type DietTag = z.infer<typeof dietTagSchema>;

export const ingredientFlags = [
  'meat',
  'fish',
  'animal',
  'dairy',
  'lactose',
  'egg',
  'gluten',
  'nuts',
  'alcohol',
  'high_carb',
] as const;
export const ingredientFlagSchema = z.enum(ingredientFlags);
export type IngredientFlag = z.infer<typeof ingredientFlagSchema>;

export const deviationSchema = z.object({
  id,
  kind: z.enum([
    'quantity_change',
    'substitution',
    'omission',
    'addition',
    'step_change',
    'time_change',
    'temperature_change',
    'free_text',
  ]),
  targetId: id.nullable().describe('Ingredient line or step that was changed'),
  timerId: id.nullable().describe('Timer of the step, for changed times'),
  from: z.json().describe('Value in the cooked version'),
  to: z.json().describe('What was done instead'),
  note: z.string().max(1000).nullable(),
});
export type Deviation = z.infer<typeof deviationSchema>;

/** One entry of a structured diff between two versions. */
export const changeSchema = z.object({
  target: z.enum(['ingredient', 'step', 'title', 'servings', 'pan', 'times', 'notes']),
  targetId: id.nullable(),
  kind: z.enum(['added', 'removed', 'changed', 'moved']),
  field: z.string().max(40).nullable(),
  from: z.json(),
  to: z.json(),
  reason: z.string().max(500).nullable().describe('Why, for changes proposed by AI'),
});
export type Change = z.infer<typeof changeSchema>;

export const translatedIngredientSchema = z.object({
  displayName: z.string().min(1).max(200),
  preparation: z.string().max(300).nullable(),
  note: z.string().max(500).nullable(),
});
export const translatedStepSchema = z.object({
  text: z.string().min(1).max(4000),
  timerLabels: z.record(z.string(), z.string().max(80)),
});
