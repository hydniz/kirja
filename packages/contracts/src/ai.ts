import { z } from 'zod';
import { dietTagSchema, equipmentKinds, ingredientFlagSchema } from './model/recipe-content';

/**
 * Everything the server asks an AI model for, and the shape of every answer. Answers are kept
 * flat and free of length limits, which structured output of the providers cannot express;
 * the server checks the limits afterwards.
 */

export const aiTasks = [
  'import_photo',
  'import_url',
  'import_text',
  'create_variant',
  'suggest_improvements',
  'estimate_nutrition',
  'enrich_ingredient',
  'substitution',
  'translate_recipe',
  'infer_step_structure',
  'leftover_recipe',
  'pantry_photo',
  'receipt_photo',
  'food_photo',
  'find_duplicates',
  'tidy_recipe',
  'search_words',
  'cooking_question',
] as const;
export const aiTaskSchema = z.enum(aiTasks);
export type AiTask = z.infer<typeof aiTaskSchema>;

/** What a person turns on or off together. A task belongs to exactly one group. */
export const aiGroups = [
  'import',
  'recipes',
  'translate',
  'cooking',
  'photos',
  'ingredients',
  'search',
] as const;
export type AiGroup = (typeof aiGroups)[number];

export const aiGroupOf: Readonly<Record<AiTask, AiGroup>> = {
  import_photo: 'import',
  import_url: 'import',
  import_text: 'import',
  create_variant: 'recipes',
  suggest_improvements: 'recipes',
  tidy_recipe: 'recipes',
  leftover_recipe: 'recipes',
  infer_step_structure: 'recipes',
  translate_recipe: 'translate',
  cooking_question: 'cooking',
  substitution: 'cooking',
  pantry_photo: 'photos',
  receipt_photo: 'photos',
  food_photo: 'photos',
  estimate_nutrition: 'ingredients',
  enrich_ingredient: 'ingredients',
  find_duplicates: 'ingredients',
  search_words: 'search',
};

/** Among the groups a person turned off this stands for every AI feature. */
export const ALL_AI_FEATURES = 'all';
export const isAiGroupOn = (disabled: readonly string[], group: AiGroup): boolean =>
  !disabled.includes(ALL_AI_FEATURES) && !disabled.includes(group);

const confidence = z.enum(['high', 'low']).describe('Low when the source was hard to read');

/** A recipe as text lines, the way a person would type it into the editor. */
export const recipeDraftSchema = z.object({
  language: z.string().describe('BCP 47 code of the language the recipe is written in'),
  title: z.string(),
  description: z.string().describe('One or two sentences, empty when the source has none'),
  servings: z.number().nullable().describe('Number of servings or pieces, null when unknown'),
  yieldText: z
    .string()
    .describe('What the number counts when it is not servings, such as "buns", else empty'),
  prepMin: z.number().nullable(),
  activeMin: z.number().nullable().describe('Minutes of work'),
  passiveMin: z.number().nullable().describe('Minutes of waiting, such as rising or baking'),
  totalMin: z.number().nullable(),
  ingredientGroups: z.array(
    z.object({
      name: z.string().describe('Name of the group, empty when the recipe has only one'),
      lines: z
        .array(z.string())
        .describe('One ingredient per line as written, for example "200 g flour, sifted"'),
    }),
  ),
  steps: z.array(z.string()).describe('One step per entry, with times and temperatures as written'),
  notes: z.string().describe('Tips and storage notes, empty when there are none'),
  attribution: z.string().describe('Author or book named in the source, else empty'),
  categories: z.array(z.string()).describe('Keys of fitting categories from the given list'),
  confidence: z.object({
    title: confidence,
    servings: confidence,
    times: confidence,
    ingredients: confidence,
    steps: confidence,
  }),
});
export type RecipeDraft = z.infer<typeof recipeDraftSchema>;

/** One change to a recipe with the reason for it, for variants and improvements. */
export const recipeChangeSchema = z.object({
  target: z.enum(['ingredient', 'step', 'title', 'notes']),
  /** Id of the ingredient line or step, empty for added lines and the title. */
  targetId: z.string(),
  action: z.enum(['change', 'add', 'remove']),
  /** The new text of the line, as a person would type it. Empty for removals. */
  text: z.string(),
  reason: z.string().describe('One short sentence'),
});
export type RecipeChange = z.infer<typeof recipeChangeSchema>;

export const variantAnswerSchema = z.object({
  name: z.string().describe('Short name of the variant, such as "Vegan"'),
  changes: z.array(recipeChangeSchema),
});
export type VariantAnswer = z.infer<typeof variantAnswerSchema>;

export const improvementsAnswerSchema = z.object({
  changes: z.array(recipeChangeSchema).describe('Small, concrete changes, at most five'),
});

/** Something about a recipe that is not one of its lines. */
export const recipeFieldSchema = z.object({
  field: z.enum(['prepMin', 'activeMin', 'passiveMin', 'totalMin', 'difficulty', 'category']),
  value: z
    .string()
    .describe('Whole minutes for times; easy, medium or hard; or the key of one category'),
  reason: z.string().describe('One short sentence'),
});
export type RecipeField = z.infer<typeof recipeFieldSchema>;

export const tidyAnswerSchema = z.object({
  changes: z.array(recipeChangeSchema).describe('Corrections of lines, at most ten'),
  fields: z.array(recipeFieldSchema).describe('Missing details, one entry per value'),
});

/** A search in words as filters of the recipe list. */
export const searchAnswerSchema = z.object({
  search: z.string().describe('Words of a dish name to look for, empty when filters say it all'),
  minMinutes: z.number().nullable(),
  maxMinutes: z.number().nullable(),
  difficulties: z.array(z.enum(['easy', 'medium', 'hard'])),
  dietTags: z.array(dietTagSchema),
  withIngredients: z.array(z.string()).describe('Single ingredients that must be in it'),
  withoutIngredients: z.array(z.string()).describe('Single ingredients that must not be in it'),
  categories: z.array(z.string()).describe('Keys from the given list'),
  minRating: z.number().nullable().describe('3, 4 or 5'),
  cooked: z.enum(['all', 'never', 'not_recently']),
  inSeason: z.boolean(),
});
export type SearchAnswer = z.infer<typeof searchAnswerSchema>;

export const cookingAnswerSchema = z.object({
  answer: z.string().describe('At most three short sentences'),
});

export const nutritionSchema = z.object({
  kcal: z.number(),
  proteinG: z.number(),
  fatG: z.number(),
  carbsG: z.number(),
  fiberG: z.number(),
  assumptions: z.array(z.string()).describe('What was assumed, one short sentence each'),
});
export type Nutrition = z.infer<typeof nutritionSchema>;

export const enrichmentSchema = z.object({
  aisle: z.enum([
    'produce',
    'bakery',
    'meat',
    'fish',
    'dairy',
    'grains',
    'canned',
    'baking',
    'spices',
    'sauces',
    'snacks',
    'frozen',
    'drinks',
    'other',
  ]),
  densityGPerMl: z.number().nullable().describe('Only for liquids and powders, else null'),
  pieceWeightG: z.number().nullable().describe('Only for things counted in pieces, else null'),
  flags: z.array(ingredientFlagSchema).describe('Every flag that applies'),
  perishability: z.enum(['low', 'medium', 'high']),
  kcalPer100G: z
    .number()
    .nullable()
    .describe('Typical kilocalories per 100 g as bought, null for things nobody eats'),
});
export type Enrichment = z.infer<typeof enrichmentSchema>;

export const substitutionsSchema = z.object({
  options: z
    .array(
      z.object({
        text: z.string().describe('The replacement with its amount, as a person would type it'),
        note: z.string().describe('What changes in the dish, one short sentence, may be empty'),
      }),
    )
    .describe('Two to four options'),
});
export type Substitutions = z.infer<typeof substitutionsSchema>;

const translatedIngredient = z.object({
  id: z.string(),
  displayName: z.string(),
  preparation: z.string().nullable(),
  note: z.string().nullable(),
});

export const translationAnswerSchema = z.object({
  title: z.string(),
  description: z.string(),
  yieldText: z.string(),
  groups: z.array(z.string()).describe('Group names in the same order, empty where none'),
  ingredients: z.array(translatedIngredient),
  steps: z.array(z.object({ id: z.string(), text: z.string() })),
  notes: z.string(),
});
export type TranslationAnswer = z.infer<typeof translationAnswerSchema>;

export const stepStructureSchema = z.object({
  steps: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['active', 'passive']).describe('Passive when the cook only waits'),
      minutes: z.number().nullable().describe('How long the step takes, null when unclear'),
      dependsOn: z.array(z.string()).describe('Ids of steps that must be done before'),
      canHoldMin: z.number().nullable().describe('Minutes the result can wait, null if unclear'),
      equipment: z.array(z.enum(equipmentKinds)).describe('What is occupied during the step'),
    }),
  ),
});
export type StepStructure = z.infer<typeof stepStructureSchema>;

/** Food seen in photos of a fridge, freezer or cupboard. */
export const pantryAnswerSchema = z.object({
  items: z.array(
    z.object({
      text: z
        .string()
        .describe('One product with its amount if it can be told, for example "3 eggs"'),
      kcalPer100: z
        .number()
        .nullable()
        .describe('Kilocalories per 100 g, or per 100 ml of a drink or oil, null when unknown'),
      kcalPer: z.enum(['g', 'ml']),
      kcalFromLabel: z.boolean().describe('Read from the label, not a typical value'),
      expiresOn: z
        .string()
        .nullable()
        .describe('Date printed on the package as YYYY-MM-DD, null when it cannot be read'),
      place: z
        .enum(['fridge', 'freezer', 'pantry'])
        .describe('Where it is kept at home, pantry for everything without cooling'),
      confidence,
    }),
  ),
});
export type PantryAnswer = z.infer<typeof pantryAnswerSchema>;

/** One food, seen from several sides: the front, the nutrition label, the weight. */
export const foodAnswerSchema = z.object({
  isFood: z.boolean().describe('False when the photos show no food or drink'),
  kcalPer100: z.number().nullable().describe('Kilocalories per 100 g or 100 ml'),
  per: z.enum(['g', 'ml']).describe('What the label counts in, ml for drinks and oils'),
  fromLabel: z.boolean().describe('Read from the label, not a typical value'),
  proteinG: z.number().nullable().describe('Per 100 g or 100 ml'),
  fatG: z.number().nullable().describe('Per 100 g or 100 ml'),
  carbsG: z.number().nullable().describe('Per 100 g or 100 ml'),
  packageAmount: z.number().nullable().describe('Net content printed on the package'),
  packageUnit: z.enum(['g', 'kg', 'ml', 'l']).nullable(),
});
export type FoodAnswer = z.infer<typeof foodAnswerSchema>;

/** Names of ingredients that mean the same thing. */
export const duplicatesAnswerSchema = z.object({
  pairs: z.array(
    z.object({
      name: z.string().describe('A name from <own>, exactly as written there'),
      sameAs: z.string().describe('The better name for it, from <own> or <known>, as written'),
    }),
  ),
});

/** Food on a receipt from a store. */
export const receiptAnswerSchema = z.object({
  currency: z.string().nullable().describe('ISO 4217 code, null when it cannot be told'),
  paidOn: z.string().nullable().describe('Date on the receipt as YYYY-MM-DD, null without one'),
  items: z.array(
    z.object({
      text: z.string().describe('One product with the bought amount, for example "500 g butter"'),
      printed: z.string().describe('The words on the receipt, without the price'),
      price: z.number().nullable().describe('Paid for this amount after discounts'),
      place: z.enum(['fridge', 'freezer', 'pantry']).describe('Where it is kept at home'),
      confidence,
    }),
  ),
});
export type ReceiptAnswer = z.infer<typeof receiptAnswerSchema>;

/** A recipe as the AI sees it: lines with their ids, so changes can point at them. */
const recipeText = z.object({
  language: z.string(),
  title: z.string().max(200),
  servings: z.number(),
  ingredients: z.array(z.object({ id: z.string(), text: z.string().max(400) })).max(200),
  steps: z.array(z.object({ id: z.string(), text: z.string().max(4000) })).max(100),
  notes: z.string().max(10000),
});
export type RecipeText = z.infer<typeof recipeText>;

const sessionText = z.object({
  date: z.string(),
  rating: z.number().nullable(),
  notes: z.string().max(4000),
  changes: z.array(z.string().max(400)).max(50),
  tasters: z.array(z.string().max(400)).max(20),
});

/** Part of a photo, as shares of its width and height. */
export const pageCropSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0.05).max(1),
  height: z.number().min(0.05).max(1),
});
export type PageCrop = z.infer<typeof pageCropSchema>;

/** Uploaded photos with what the person set for each of them. */
const photoPages = z
  .array(
    z.object({
      mediaId: z.uuid(),
      /** Quarter turns clockwise. */
      turns: z.number().int().min(0).max(3),
      /** Part of the turned photo to read, as shares of its width and height. */
      crop: pageCropSchema.nullable(),
    }),
  )
  .min(1)
  .max(8);

/** What a client sends for each task. */
export const aiInputSchemas = {
  import_photo: z.object({
    pages: photoPages,
    language: z.string(),
  }),
  import_url: z.object({ url: z.url({ protocol: /^https?$/ }), language: z.string() }),
  import_text: z.object({ text: z.string().min(20).max(40000), language: z.string() }),
  create_variant: z.object({
    recipe: recipeText,
    dietTags: z.array(dietTagSchema).max(10),
    without: z.array(z.string().max(80)).max(20),
    wish: z.string().max(500),
  }),
  suggest_improvements: z.object({ recipe: recipeText, sessions: z.array(sessionText).max(10) }),
  estimate_nutrition: z.object({ recipe: recipeText }),
  enrich_ingredient: z.object({ name: z.string().min(1).max(120), language: z.string() }),
  substitution: z.object({
    recipe: recipeText,
    lineId: z.string(),
    language: z.string(),
  }),
  translate_recipe: z.object({
    source: z.object({
      language: z.string(),
      title: z.string().max(200),
      description: z.string().max(10000),
      yieldText: z.string().max(80),
      groups: z.array(z.string().max(120)).max(30),
      ingredients: z
        .array(translatedIngredient.extend({ displayName: z.string().max(200) }))
        .max(200),
      steps: z.array(z.object({ id: z.string(), text: z.string().max(4000) })).max(100),
      notes: z.string().max(10000),
    }),
    target: z.string(),
  }),
  infer_step_structure: z.object({ recipe: recipeText }),
  leftover_recipe: z.object({
    leftovers: z.array(z.string().min(1).max(200)).min(1).max(40),
    dietTags: z.array(dietTagSchema).max(10),
    without: z.array(z.string().max(80)).max(40),
    servings: z.number().int().min(1).max(50),
    language: z.string(),
  }),
  pantry_photo: z.object({
    pages: photoPages,
    place: z
      .enum(['fridge', 'freezer', 'pantry', 'bought'])
      .describe('What the photos show, "bought" for groceries that are not put away yet'),
    today: z.iso.date().optional().describe('To tell the year of a printed date'),
    language: z.string(),
  }),
  receipt_photo: z.object({ pages: photoPages, language: z.string() }),
  food_photo: z.object({ pages: photoPages, name: z.string().min(1).max(200) }),
  tidy_recipe: z.object({
    recipe: recipeText,
    times: z.object({
      prepMin: z.number().nullable(),
      activeMin: z.number().nullable(),
      passiveMin: z.number().nullable(),
      totalMin: z.number().nullable(),
    }),
    difficulty: z.enum(['easy', 'medium', 'hard']).nullable(),
    categories: z.array(z.string().max(80)).max(60),
  }),
  cooking_question: z.object({
    recipe: recipeText,
    /** Servings that are being cooked, the amounts are those of the recipe. */
    servings: z.number().positive().max(999),
    /** The step the cook is at, null while preparing. */
    stepId: z.string().nullable(),
    question: z.string().min(1).max(500),
    language: z.string(),
  }),
  search_words: z.object({
    text: z.string().min(1).max(300),
    /** Categories that recipes in the list have, only those make sense. */
    categories: z.array(z.object({ key: z.string().max(80), name: z.string().max(80) })).max(200),
    language: z.string(),
  }),
  find_duplicates: z.object({
    names: z.array(z.string().min(1).max(120)).min(1).max(300),
    language: z.string(),
  }),
} satisfies Record<AiTask, z.ZodType>;

/** What the server answers for each task. */
export const aiResultSchemas = {
  import_photo: recipeDraftSchema,
  import_url: recipeDraftSchema.extend({ url: z.string() }),
  import_text: recipeDraftSchema,
  create_variant: variantAnswerSchema,
  suggest_improvements: improvementsAnswerSchema,
  estimate_nutrition: nutritionSchema,
  enrich_ingredient: enrichmentSchema,
  substitution: substitutionsSchema,
  translate_recipe: translationAnswerSchema,
  infer_step_structure: stepStructureSchema,
  leftover_recipe: recipeDraftSchema,
  pantry_photo: pantryAnswerSchema,
  receipt_photo: receiptAnswerSchema,
  food_photo: foodAnswerSchema,
  find_duplicates: duplicatesAnswerSchema,
  tidy_recipe: tidyAnswerSchema,
  search_words: searchAnswerSchema,
  cooking_question: cookingAnswerSchema,
} satisfies Record<AiTask, z.ZodType>;

export type AiInput<T extends AiTask> = z.infer<(typeof aiInputSchemas)[T]>;
export type AiResult<T extends AiTask> = z.infer<(typeof aiResultSchemas)[T]>;

export const aiJobSchema = z.object({
  id: z.uuid(),
  task: aiTaskSchema,
  status: z.enum(['queued', 'running', 'done', 'failed']),
  result: z.unknown().nullable(),
  error: z.string().nullable().describe('Error code when the job failed'),
  model: z.string().nullable().describe('Model that answered, null when none was needed'),
  createdAt: z.number(),
});
export type AiJob = z.infer<typeof aiJobSchema>;

/** The input is checked against `aiInputSchemas` of its task by the server. */
export const startAiJobSchema = z.object({ task: aiTaskSchema, input: z.unknown() });
