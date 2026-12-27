import { z } from 'zod';
import { defineEntity, type Entity, type Row } from './entity';
import { f } from './fields';
import * as content from './recipe-content';

/** BCP 47 language tag such as "de" or "pt-BR". */
export const languageSchema = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/);
const localizedNameSchema = z.object({
  de: z.string().min(1).max(120),
  en: z.string().min(1).max(120),
});
const originFields = {
  origin: f.oneOf(content.originValues, 'Who wrote this: a person, an import or AI'),
  aiModel: f.nullable(f.text('Provider and model, when AI was involved')),
  aiTask: f.nullable(f.text('Task the AI worked on, for example create_variant', 60)),
};
const recipeId = f.id('Recipe this belongs to, decides who may see the row', 'recipes');
const householdId = f.id('Household this belongs to', 'households');
const language = (description: string) => f.json(languageSchema, description);

export const households = defineEntity('households', {
  description: 'People who cook and shop together. They share plan, shopping, pantry and tasters.',
  scope: 'household',
  merge: 'row',
  fields: {
    name: f.name('Name chosen by the members, for example "My kitchen"'),
    hiddenCategoryKeys: f.json(z.array(z.string()), 'Built-in categories this household hides'),
  },
});

export const householdMembers = defineEntity('household_members', {
  description: 'A user in a household. Carries the display name, so members see who cooked.',
  scope: 'household',
  merge: 'row',
  serverManaged: true,
  fields: {
    householdId,
    userId: f.id('The member', 'users'),
    role: f.oneOf(['owner', 'member'], 'Owners invite people and change roles'),
    displayName: f.name('Name shown to the other members'),
  },
  indexes: [['householdId'], ['userId']],
});

export const userSettings = defineEntity('user_settings', {
  description: 'Settings of one user, the same on all devices. The id equals the user id.',
  scope: 'user',
  merge: 'field',
  fields: {
    userId: f.id('The user', 'users'),
    recipeLanguages: f.json(z.array(languageSchema), 'Languages the user reads, in order'),
    units: f.oneOf(['metric', 'imperial'], 'Units amounts are shown in'),
    currency: f.nullable(
      f.text('Currency prices are entered and shown in, null for the one probably used', 3),
    ),
    ovenMode: f.oneOf(content.ovenModes, 'Oven mode temperatures are converted to'),
    defaultLibraryId: f.nullable(f.id('Library new recipes go to', 'libraries')),
    activeHouseholdId: f.nullable(f.id('Household shown at the moment', 'households')),
    showCollectionInAll: f.boolean('Include the collection when all libraries are shown'),
    burners: f.integer('Number of burners, for the cooking timeline'),
    ovens: f.integer('Number of ovens, for the cooking timeline'),
    cooks: f.integer('People cooking at the same time, for the cooking timeline'),
    timerSound: f.text('Sound of finished timers', 40),
    purchasesToPantry: f.boolean('Put checked off items into the pantry'),
    disabledAiFeatures: f.json(
      z.array(z.string()),
      'Groups of AI features the user switched off, `all` for every one',
    ),
    seenTips: f.nullable(
      f.json(z.array(z.string().max(60)).max(500), 'Explanations of pages the user has read'),
    ),
    nutrientHints: f.nullable(
      f.boolean('Say so when the planned dishes bring little of a nutrient for weeks'),
    ),
  },
});

export const tasters = defineEntity('tasters', {
  description: 'Someone who eats along, with or without an account.',
  scope: 'household',
  merge: 'row',
  fields: {
    householdId,
    name: f.name('Name of the person'),
    linkedUserId: f.nullable(f.id('Account of the person, if there is one', 'users')),
    preferencesText: f.longText('What the person likes, in free words'),
    dietTags: f.json(z.array(content.dietTagSchema), 'Diets the person follows'),
    avoidIngredients: f.json(z.array(z.string().max(120)), 'Ingredients the person avoids'),
  },
  indexes: [['householdId']],
});

export const libraries = defineEntity('libraries', {
  description: 'A named collection of recipes. Its kind decides who may see the recipes in it.',
  scope: 'library',
  merge: 'row',
  fields: {
    name: f.name('Name shown in the library switcher'),
    description: f.longText('Optional description'),
    sortOrder: f.integer('Position in the library switcher'),
    kind: f.oneOf(
      ['personal', 'household', 'collection'],
      'Private, shared with a household, or provided read-only by the server',
    ),
    ownerUserId: f.nullable(f.id('Owner of a personal library', 'users')),
    householdId: f.nullable(f.id('Owner of a household library', 'households')),
    collectionKey: f.nullable(f.text('Stable key of a collection', 80)),
    archivedAt: f.nullable(f.timestamp('Set while the library is archived')),
  },
  indexes: [['ownerUserId'], ['householdId']],
});

export const categories = defineEntity('categories', {
  description: 'A value of one facet, for example "Dessert" of the facet course.',
  scope: 'category',
  merge: 'row',
  fields: {
    facet: f.oneOf(
      ['course', 'flavor', 'type', 'cuisine', 'occasion', 'custom'],
      'Group the category belongs to',
    ),
    key: f.text('Stable key, for example "dessert"', 80),
    names: f.json(localizedNameSchema, 'Name in German and English'),
    householdId: f.nullable(f.id('Set for categories a household created itself', 'households')),
    sortOrder: f.integer('Position within the facet'),
    archivedAt: f.nullable(f.timestamp('Set when the category is no longer offered')),
  },
  indexes: [['householdId']],
});

export const recipes = defineEntity('recipes', {
  description: 'The dish. Its text lives in versions, this row holds what all of them share.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    libraryId: f.id('Library the recipe lives in', 'libraries'),
    createdByUserId: f.nullable(f.id('Who added it, null for the collection', 'users')),
    titleCache: f.name('Title of the best version of the default variant, for lists'),
    originalLanguage: language('Language the recipe was written in'),
    coverMediaId: f.nullable(f.id('Picture shown in lists', 'media')),
    tags: f.json(z.array(z.string().min(1).max(60)), 'Free tags'),
    sourceName: f.nullable(f.text('Where the recipe comes from, such as a person or a book', 120)),
    ...originFields,
    authors: f.json(
      z.array(z.object({ name: z.string().max(120), github: z.string().max(60).nullable() })),
      'Authors named in a collection recipe',
    ),
    forkedFromRecipeId: f.nullable(f.id('Recipe this is a copy of')),
    forkedFromVersionId: f.nullable(f.id('Version this copy started from')),
    defaultVariantId: f.nullable(f.id('Variant shown first')),
    collectionSlug: f.nullable(f.text('File name in the collection', 120)),
    archivedAt: f.nullable(f.timestamp('Set while the recipe is archived')),
  },
  indexes: [['libraryId']],
});

export const recipeVariants = defineEntity('recipe_variants', {
  description: 'A branch of a recipe, such as "Original" or "Vegan", with its own versions.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    recipeId,
    name: f.name('Name in the original language of the recipe'),
    description: f.longText('What makes this variant different'),
    dietTags: f.json(z.array(content.dietTagSchema), 'Diets this variant is meant for'),
    excludedIngredients: f.json(z.array(z.string().max(120)), 'Ingredients it must not contain'),
    forkedFromVersionId: f.nullable(f.id('Version it started from, null for the first variant')),
    bestVersionId: f.nullable(f.id('Pinned best version, null means the latest')),
    sortOrder: f.integer('Position in the variant switcher'),
  },
  indexes: [['recipeId']],
});

export const recipeVersions = defineEntity('recipe_versions', {
  description: 'An immutable snapshot of a variant. Editing a recipe creates a new version.',
  scope: 'recipe',
  merge: 'append',
  fields: {
    recipeId,
    variantId: f.id('Variant this is a version of', 'recipe_variants'),
    parentVersionId: f.nullable(f.id('Version this was made from')),
    number: f.integer('Counts up from 1 within the variant'),
    isMinor: f.boolean('A small correction that does not move the best version'),
    language: language('Language of the texts in this version'),
    title: f.name('Title'),
    description: f.longText('Short introduction'),
    servings: f.real('Number of servings or pieces the amounts are for'),
    yieldText: f.nullable(f.text('What the recipe makes, for example "pieces"', 80)),
    difficulty: f.nullable(f.oneOf(['easy', 'medium', 'hard'], 'How hard it is to cook')),
    times: f.json(content.timesSchema, 'Times in minutes'),
    pan: f.nullable(f.json(content.panSchema, 'Baking pan the amounts are for')),
    ingredientGroups: f.json(z.array(content.ingredientGroupSchema).max(40), 'Ingredients'),
    steps: f.json(z.array(content.stepSchema).max(120), 'Steps in order'),
    notes: f.longText('Notes of the author'),
    source: f.json(content.sourceSchema, 'Where the recipe came from'),
    ...originFields,
    changeSummary: f.json(z.array(content.changeSchema), 'What changed compared to the parent'),
    changeNote: f.nullable(f.text('Why it was changed, in the words of the cook', 500)),
    createdFromSessionId: f.nullable(f.id('Cook log this version came from')),
    createdByUserId: f.nullable(f.id('Who created it', 'users')),
  },
  indexes: [['recipeId'], ['variantId']],
});

export const recipeTranslations = defineEntity('recipe_translations', {
  description: 'The texts of one version in another language. Amounts are never translated.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    recipeId,
    versionId: f.id('Version that is translated', 'recipe_versions'),
    language: language('Language of this translation'),
    title: f.text('Title, empty while it has no translation', 200),
    description: f.longText('Short introduction'),
    notes: f.longText('Notes of the author'),
    yieldText: f.nullable(f.text('What the recipe makes', 80)),
    groups: f.json(z.record(z.string(), z.string().max(120)), 'Group names by index'),
    ingredients: f.json(
      z.record(z.string(), content.translatedIngredientSchema),
      'Texts by ingredient line id',
    ),
    steps: f.json(z.record(z.string(), content.translatedStepSchema), 'Texts by step id'),
    origin: f.oneOf(['user', 'ai', 'ai_edited', 'community'], 'Who translated it'),
    aiModel: f.nullable(f.text('Provider and model, when AI was involved')),
    translatedFromLanguage: language('Language it was translated from'),
    createdByUserId: f.nullable(f.id('Who created it', 'users')),
  },
  indexes: [['recipeId'], ['versionId']],
});

export const variantTranslations = defineEntity('variant_translations', {
  description: 'Name and description of a variant in another language.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    recipeId,
    variantId: f.id('Variant that is translated', 'recipe_variants'),
    language: language('Language of this translation'),
    name: f.name('Name of the variant'),
    description: f.longText('What makes this variant different'),
    origin: f.oneOf(['user', 'ai', 'ai_edited', 'community'], 'Who translated it'),
  },
  indexes: [['recipeId'], ['variantId']],
});

export const recipeCategories = defineEntity('recipe_categories', {
  description: 'Puts a recipe into a category.',
  scope: 'recipe',
  merge: 'row',
  fields: { recipeId, categoryId: f.id('The category', 'categories') },
  indexes: [['recipeId'], ['categoryId']],
});

export const versionNutrition = defineEntity('version_nutrition', {
  description: 'Estimated nutrition per serving of one version.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    recipeId,
    versionId: f.id('The version', 'recipe_versions'),
    kcal: f.real('Energy in kilocalories'),
    proteinG: f.real('Protein in grams'),
    carbsG: f.real('Carbohydrates in grams'),
    fatG: f.real('Fat in grams'),
    fiberG: f.real('Fiber in grams'),
    assumptions: f.json(z.array(z.string().max(300)), 'What the estimate assumes'),
    origin: f.oneOf(['ai', 'user'], 'Estimated by AI or entered by a person'),
    aiModel: f.nullable(f.text('Provider and model, when AI was involved')),
  },
  indexes: [['recipeId'], ['versionId']],
});

export const media = defineEntity('media', {
  description: 'A photo. The file is uploaded separately, this row says what is known about it.',
  scope: 'media',
  merge: 'row',
  fields: {
    ownerUserId: f.nullable(f.id('Who added the photo, null for the collection', 'users')),
    recipeId: f.nullable(f.id('Recipe it belongs to, decides who else may see it')),
    kind: f.oneOf(['photo'], 'Type of file'),
    width: f.nullable(f.integer('Width in pixels, known after the upload')),
    height: f.nullable(f.integer('Height in pixels, known after the upload')),
    blurhash: f.nullable(f.text('Tiny preview shown while loading', 120)),
    takenAt: f.nullable(f.timestamp('When the photo was taken')),
    uploadedAt: f.nullable(f.timestamp('Set by the server once it has the file')),
    copiedFromMediaId: f.nullable(f.id('Photo this one shares its file with')),
  },
  indexes: [['recipeId'], ['ownerUserId']],
});

export const recipeMedia = defineEntity('recipe_media', {
  description: 'A picture in the gallery of a recipe, or a photographed cookbook page.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    recipeId,
    mediaId: f.id('The photo', 'media'),
    sortOrder: f.integer('Position in the gallery'),
    role: f.oneOf(['gallery', 'source_scan'], 'Own picture or photographed page'),
    caption: f.nullable(f.text('Caption', 300)),
    variantId: f.nullable(f.id('Variant the picture shows')),
    versionId: f.nullable(f.id('Version the picture shows')),
  },
  indexes: [['recipeId'], ['mediaId']],
});

export const ingredients = defineEntity('ingredients', {
  description:
    'Catalog entry of a household: where an ingredient is in the store, how it converts.',
  scope: 'household',
  merge: 'row',
  fields: {
    householdId,
    baseKey: f.nullable(f.text('Key in the built-in catalog, when it came from there', 80)),
    names: f.json(
      z.object({
        de: z.string().max(120).nullable(),
        en: z.string().max(120).nullable(),
        aliases: z.array(z.string().max(120)),
      }),
      'Names the ingredient is recognized by',
    ),
    aisle: f.text('Aisle in the store, for example "produce"', 60),
    densityGPerMl: f.nullable(f.real('Grams per milliliter, to convert volume and weight')),
    pieceWeightG: f.nullable(f.real('Weight of one piece in grams')),
    flags: f.json(z.array(content.ingredientFlagSchema), 'What it contains, for diet checks'),
    perishability: f.oneOf(['low', 'medium', 'high'], 'How fast it spoils'),
    defaultUnit: f.nullable(f.oneOf(content.unitCodes, 'Unit it is usually bought in')),
    price: f.nullable(f.json(content.priceSchema, 'What it cost the last time')),
    energy: f.nullable(f.json(content.energySchema, 'Energy per 100 grams or milliliters')),
    staple: f.nullable(
      f.json(content.stapleSchema, 'Always wanted at home, goes on the list when it runs low'),
    ),
    packages: f.nullable(
      f.json(z.array(content.packageSchema).max(50), 'Packages it was recognized by a barcode'),
    ),
    origin: f.nullable(
      f.oneOf(
        ['user', 'ai', 'ai_edited'],
        'Who described it, null when nobody did or it is built in',
      ),
    ),
  },
  indexes: [['householdId']],
});

export const cookSessions = defineEntity('cook_sessions', {
  description: 'One time a version was cooked: ratings, notes and what was done differently.',
  scope: 'recipe',
  merge: 'append',
  fields: {
    recipeId,
    variantId: f.id('Variant that was cooked', 'recipe_variants'),
    versionId: f.id('Version that was cooked', 'recipe_versions'),
    userId: f.id('Who cooked', 'users'),
    householdId: f.nullable(f.id('Household it was cooked in', 'households')),
    startedAt: f.nullable(f.timestamp('Start of cook mode, null when logged afterwards')),
    finishedAt: f.timestamp('When the dish was done'),
    activeSeconds: f.nullable(f.integer('Time measured in cook mode')),
    servings: f.real('Servings that were cooked'),
    deviations: f.json(z.array(content.deviationSchema), 'What was done differently'),
    ratingOverall: f.nullable(f.integer('1 to 5')),
    ratingTaste: f.nullable(f.integer('1 to 5')),
    effort: f.nullable(f.oneOf(['easy', 'ok', 'hard'], 'How much work it was')),
    result: f.nullable(f.oneOf(['failed', 'ok', 'great'], 'How it turned out')),
    cookAgain: f.nullable(f.oneOf(['yes', 'maybe', 'no'], 'Whether to cook it again')),
    notes: f.longText('Notes for the next time'),
    resultingVersionId: f.nullable(f.id('Version that was created from this log')),
  },
  indexes: [['recipeId'], ['versionId'], ['userId']],
});

export const tasterFeedback = defineEntity('taster_feedback', {
  description: 'What one person thought of one cooked dish.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    recipeId,
    sessionId: f.id('The cook log', 'cook_sessions'),
    tasterId: f.id('The person', 'tasters'),
    verdict: f.oneOf(
      ['loved', 'liked', 'neutral', 'disliked'],
      'Neutral is stored when someone ate along without a verdict',
    ),
    note: f.nullable(f.text('Remark, for example "too sweet"', 500)),
  },
  indexes: [['recipeId'], ['sessionId'], ['tasterId']],
});

export const sessionMedia = defineEntity('session_media', {
  description: 'A photo of one cooked dish.',
  scope: 'recipe',
  merge: 'row',
  fields: {
    recipeId,
    sessionId: f.id('The cook log', 'cook_sessions'),
    mediaId: f.id('The photo', 'media'),
    sortOrder: f.integer('Position'),
    caption: f.nullable(f.text('Caption', 300)),
  },
  indexes: [['recipeId'], ['sessionId']],
});

export const timers = defineEntity('timers', {
  description: 'A kitchen timer. Stored by its end time, so it survives restarts and syncs.',
  scope: 'user',
  merge: 'row',
  fields: {
    userId: f.id('Whose timer it is', 'users'),
    label: f.text('Name, for example "Potatoes"', 80),
    colorKey: f.integer('Color of the dish, as an index into the palette'),
    recipeId: f.nullable(f.id('Recipe it was started from')),
    stepId: f.nullable(f.text('Step it was started from', 64)),
    sessionId: f.nullable(f.id('Cook mode it was started in')),
    durationSec: f.integer('Duration it was started with'),
    rangeMinSec: f.nullable(f.integer('Lower end of a range, gives a soft alert')),
    state: f.oneOf(['running', 'paused', 'finished', 'dismissed'], 'Current state'),
    startedAt: f.timestamp('Start of the current run'),
    endsAt: f.nullable(f.timestamp('End while running')),
    remainingSecWhenPaused: f.nullable(f.integer('Rest while paused')),
  },
  indexes: [['userId']],
});

export const bookmarks = defineEntity('bookmarks', {
  description: 'A recipe someone wants to find again, only for that person.',
  scope: 'user',
  merge: 'row',
  fields: {
    userId: f.id('Who saved it', 'users'),
    // Not enforced, so that a bookmark never keeps anyone from deleting a recipe.
    recipeId: f.id('The recipe'),
  },
  indexes: [['userId']],
});

export const cookDrafts = defineEntity('cook_drafts', {
  description: 'How far someone is in cook mode, to go on with it on another device.',
  scope: 'user',
  merge: 'row',
  fields: {
    userId: f.id('Who is cooking', 'users'),
    // Not enforced, like the recipe of a timer.
    recipeId: f.id('The recipe'),
    variantId: f.id('Variant that is being cooked'),
    versionId: f.id('Version that is being cooked'),
    language: f.text('Language the recipe is read in', 35),
    servings: f.real('Servings that are being cooked'),
    startedAt: f.timestamp('Start of cook mode'),
    activeSeconds: f.integer('Time measured so far'),
    deviations: f.json(z.array(content.deviationSchema), 'What is done differently so far'),
    checked: f.json(z.array(z.string().max(64)).max(1000), 'Ids of what was checked off'),
    step: f.integer('Index of the current step, -1 while preparing'),
  },
  indexes: [['userId'], ['recipeId']],
});

export const menus = defineEntity('menus', {
  description: 'Several dishes of the collection that make one meal, for the cooking timeline.',
  scope: 'category',
  merge: 'row',
  serverManaged: true,
  fields: {
    householdId: f.nullable(f.id('Always null, menus come from a collection', 'households')),
    collectionKey: f.text('Collection it belongs to', 80),
    slug: f.text('File name in the collection', 120),
    texts: f.json(
      z.record(languageSchema, z.object({ title: z.string(), description: z.string() })),
      'Title and description per language',
    ),
    serveAt: f.text('When it goes on the table, for example 19:30', 5),
    servings: f.real('Number of people it is for'),
    courses: f.json(
      z.array(z.object({ recipeId: z.uuid(), variantId: z.uuid().nullable() })),
      'Its dishes, null means the default variant',
    ),
  },
});

export const mealPlanEntries = defineEntity('meal_plan_entries', {
  description: 'A dish on a day of the plan.',
  scope: 'household',
  merge: 'row',
  fields: {
    householdId,
    date: f.date('Day, for example 2026-12-24'),
    slot: f.oneOf(['breakfast', 'lunch', 'dinner', 'snack', 'custom'], 'Meal of the day'),
    recipeId: f.id('The dish'),
    variantId: f.nullable(f.id('Variant, null means the default one')),
    versionId: f.nullable(f.id('Version, null means always the best one')),
    recipeTitle: f.name('Title, for members who may not see the recipe itself'),
    servings: f.real('Servings to cook'),
    tasterIds: f.json(z.array(z.uuid()), 'Who eats along'),
    note: f.text('Note', 500),
    isLeftoverMeal: f.boolean('Planned to use up leftovers'),
  },
  indexes: [['householdId', 'date']],
});

export const mealWishes = defineEntity('meal_wishes', {
  description: 'A dish someone would like to eat. Done once it was planned or cooked.',
  scope: 'household',
  merge: 'row',
  fields: {
    householdId,
    userId: f.id('Who wishes for it', 'users'),
    // Not enforced, so that a wish never keeps anyone from deleting a recipe.
    recipeId: f.id('The dish'),
    recipeTitle: f.name('Title, for members who may not see the recipe itself'),
  },
  indexes: [['householdId']],
});

export const shoppingLists = defineEntity('shopping_lists', {
  description: 'A shopping list of a household.',
  scope: 'household',
  merge: 'row',
  fields: {
    householdId,
    name: f.text('Name, empty for the main list', 120),
    isMain: f.boolean('The list plans and recipes write to'),
    storeId: f.nullable(f.id('Store whose aisle order is used')),
    archivedAt: f.nullable(f.timestamp('Set when the list is done')),
  },
  indexes: [['householdId']],
});

const bought = 'Only set when it differs from what was needed';
export const shoppingItems = defineEntity('shopping_items', {
  description: 'Something to buy, with exactly the amount the recipes need.',
  scope: 'household',
  merge: 'field',
  fields: {
    householdId,
    listId: f.id('List it is on', 'shopping_lists'),
    ingredientId: f.nullable(f.id('Catalog entry', 'ingredients')),
    text: f.name('Name shown on the list'),
    quantity: f.nullable(f.real('Amount needed, never rounded to packages')),
    unit: f.nullable(f.oneOf(content.unitCodes, 'Unit of the amount')),
    boughtQuantity: f.nullable(f.real(`Amount bought. ${bought}`)),
    boughtUnit: f.nullable(f.oneOf(content.unitCodes, `Unit of the bought amount. ${bought}`)),
    sources: f.json(
      z.array(
        z.object({
          planEntryId: z.uuid().nullable(),
          recipeId: z.uuid().nullable(),
          versionId: z.uuid().nullable(),
          title: z.string().max(200),
          quantity: z.number().nullable(),
          unit: content.unitSchema.nullable(),
        }),
      ),
      'Dishes that need it and how much each of them needs',
    ),
    aisle: f.text('Aisle in the store', 60),
    manual: f.boolean('Typed in by a person, not from a recipe'),
    ignorePantry: f.boolean('Buy the full amount although some is in the pantry'),
    checkedAt: f.nullable(f.timestamp('When it was checked off')),
    checkedBy: f.nullable(f.id('Who checked it off', 'users')),
    pantryItemId: f.nullable(f.id('Pantry item the purchase was added to')),
    note: f.nullable(f.text('What to look for, for example "lactose-free"', 200)),
    storeId: f.nullable(f.id('Store that was chosen when it was checked off')),
  },
  indexes: [['householdId'], ['listId']],
});

export const pantryItems = defineEntity('pantry_items', {
  description: 'Something the household has at home.',
  scope: 'household',
  merge: 'field',
  fields: {
    householdId,
    ingredientId: f.nullable(f.id('Catalog entry', 'ingredients')),
    text: f.name('Name shown in the pantry'),
    quantity: f.nullable(f.real('Amount, null when nobody counted')),
    unit: f.nullable(f.oneOf(content.unitCodes, 'Unit of the amount')),
    location: f.oneOf(['fridge', 'freezer', 'pantry'], 'Where it is kept'),
    expiresOn: f.nullable(f.date('Best before')),
    expiresIsGuess: f.nullable(f.boolean('The date is what Kirja expects, not from the package')),
    openedOn: f.nullable(f.date('Day it was opened')),
    checkedOn: f.nullable(f.date('Day someone last looked whether it is still there')),
  },
  indexes: [['householdId']],
});

export const stores = defineEntity('stores', {
  description: 'A store with its own order of aisles.',
  scope: 'household',
  merge: 'row',
  fields: {
    householdId,
    name: f.name('Name of the store'),
    aisleOrder: f.json(z.array(z.string().max(60)), 'Aisles in walking order'),
  },
  indexes: [['householdId']],
});

/** All synced tables. Parents come before the tables that point to them. */
export const entities = {
  households,
  householdMembers,
  libraries,
  userSettings,
  tasters,
  categories,
  recipes,
  recipeVariants,
  recipeVersions,
  recipeTranslations,
  variantTranslations,
  recipeCategories,
  versionNutrition,
  media,
  recipeMedia,
  ingredients,
  cookSessions,
  tasterFeedback,
  sessionMedia,
  timers,
  bookmarks,
  cookDrafts,
  menus,
  mealPlanEntries,
  mealWishes,
  shoppingLists,
  shoppingItems,
  pantryItems,
  stores,
};
export type Entities = typeof entities;
export type EntityKey = keyof Entities;
export type RowOf<K extends EntityKey> = Row<Entities[K]>;

export const entityKeys = Object.keys(entities) as [EntityKey, ...EntityKey[]];
export const entityByKey = (key: EntityKey): Entity => entities[key] as unknown as Entity;

export type Household = RowOf<'households'>;
export type HouseholdMember = RowOf<'householdMembers'>;
export type UserSettings = RowOf<'userSettings'>;
export type Taster = RowOf<'tasters'>;
export type Library = RowOf<'libraries'>;
export type Category = RowOf<'categories'>;
export type Recipe = RowOf<'recipes'>;
export type RecipeVariant = RowOf<'recipeVariants'>;
export type RecipeVersion = RowOf<'recipeVersions'>;
export type RecipeTranslation = RowOf<'recipeTranslations'>;
export type VariantTranslation = RowOf<'variantTranslations'>;
export type RecipeCategory = RowOf<'recipeCategories'>;
export type VersionNutrition = RowOf<'versionNutrition'>;
export type Media = RowOf<'media'>;
export type RecipeMedia = RowOf<'recipeMedia'>;
export type Ingredient = RowOf<'ingredients'>;
export type CookSession = RowOf<'cookSessions'>;
export type TasterFeedback = RowOf<'tasterFeedback'>;
export type SessionMedia = RowOf<'sessionMedia'>;
export type Timer = RowOf<'timers'>;
export type Bookmark = RowOf<'bookmarks'>;
export type CookDraft = RowOf<'cookDrafts'>;
export type Menu = RowOf<'menus'>;
export type MealPlanEntry = RowOf<'mealPlanEntries'>;
export type MealWish = RowOf<'mealWishes'>;
export type ShoppingList = RowOf<'shoppingLists'>;
export type ShoppingItem = RowOf<'shoppingItems'>;
export type PantryItem = RowOf<'pantryItems'>;
export type Store = RowOf<'stores'>;
