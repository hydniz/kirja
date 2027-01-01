import { z } from 'zod';
import type { ApiPermission } from '../api-keys';
import { languageSchema } from '../model/entities';
import * as examples from './examples';
import * as s from './schemas';
import { d } from './schemas';

/** A text in the languages the documentation exists in. */
export interface DocText {
  en: string;
  de: string;
}

/** An address of the public API. From these come the routes, the documentation and OpenAPI. */
export interface PublicEndpoint {
  readonly path: string;
  readonly section: PublicSection;
  /** Null when every key may use it. */
  readonly permission: ApiPermission | null;
  readonly title: DocText;
  readonly text: DocText;
  readonly params?: z.ZodObject;
  readonly query?: z.ZodObject;
  /** Missing when the answer is a file. */
  readonly response?: z.ZodType;
  /** Shown in the documentation, tests hold it against the schema. */
  readonly example?: unknown;
  /** Id in the example call. */
  readonly exampleId?: string;
  /** Query of the example call. */
  readonly exampleQuery?: string;
}

const byId = (en: string, de: string) => z.object({ id: d(z.uuid(), en, de) });
const one = <T extends z.ZodType>(schema: T) => z.object({ data: schema });
const list = <T extends z.ZodType>(schema: T) =>
  z.object({ data: z.array(schema), nextCursor: z.string().nullable() });

export const MAX_PAGE = 200;
const paging = {
  limit: d(
    z.coerce.number().int().min(1).max(MAX_PAGE).default(50),
    'Entries per page',
    'Einträge je Seite',
  ),
  cursor: d(
    z.string().min(1).max(200).optional(),
    'The nextCursor of the page before',
    'nextCursor der Seite davor',
  ),
};
const householdId = d(
  z.uuid().optional(),
  'Only this household, otherwise all the key may read',
  'Nur dieser Haushalt, sonst alle, die der Schlüssel lesen darf',
);
const search = (en: string, de: string) => d(z.string().trim().min(1).max(200).optional(), en, de);
const choice = <const V extends readonly [string, ...string[]]>(
  values: V,
  preset: V[number],
  en: string,
  de: string,
) => d(z.enum(values).default(preset as never), en, de);
const archived = choice(
  ['no', 'yes', 'all'],
  'no',
  'Whether things that were put aside are included',
  'Ob Weggelegtes dabei ist',
);
const language = d(
  languageSchema.optional(),
  'Preferred language such as de or en. Without it the languages in the settings of the person decide. What has no translation stays in the original',
  'Gewünschte Sprache wie de oder en. Ohne sie gelten die Sprachen aus den Einstellungen der Person. Was nicht übersetzt ist, bleibt im Original',
);

const define = <const T extends Record<string, PublicEndpoint>>(endpoints: T): T => endpoints;

export const publicSections = [
  'key',
  'people',
  'recipes',
  'photos',
  'cookLog',
  'plan',
  'shopping',
  'pantry',
  'ingredients',
] as const;
export type PublicSection = (typeof publicSections)[number];
export const sectionTitles: Record<PublicSection, DocText> = {
  key: { en: 'Key', de: 'Schlüssel' },
  people: { en: 'People and households', de: 'Personen und Haushalte' },
  recipes: { en: 'Recipes', de: 'Rezepte' },
  photos: { en: 'Photos', de: 'Fotos' },
  cookLog: { en: 'Cook log', de: 'Kochverlauf' },
  plan: { en: 'Meal plan', de: 'Essensplan' },
  shopping: { en: 'Shopping', de: 'Einkauf' },
  pantry: { en: 'Pantry', de: 'Vorrat' },
  ingredients: { en: 'Ingredients', de: 'Zutaten' },
};

/** The same names as in the app, a test compares them. */
export const permissionTexts: Record<ApiPermission, { title: DocText; text: DocText }> = {
  'recipes:read': {
    title: { en: 'Recipes', de: 'Rezepte' },
    text: {
      en: 'Recipes with variants, versions, translations and nutrition, libraries and categories',
      de: 'Rezepte mit Varianten, Versionen, Übersetzungen und Nährwerten, Bibliotheken und Kategorien',
    },
  },
  'photos:read': {
    title: { en: 'Photos', de: 'Fotos' },
    text: { en: 'Pictures of recipes and cooked dishes', de: 'Bilder von Rezepten und Gekochtem' },
  },
  'cookLog:read': {
    title: { en: 'Cook log', de: 'Kochverlauf' },
    text: {
      en: 'What was cooked when, with ratings and notes',
      de: 'Was wann gekocht wurde, mit Bewertungen und Notizen',
    },
  },
  'plan:read': {
    title: { en: 'Meal plan', de: 'Essensplan' },
    text: { en: 'Planned dishes and wishes', de: 'Geplante Gerichte und Wünsche' },
  },
  'shopping:read': {
    title: { en: 'Shopping', de: 'Einkauf' },
    text: { en: 'Shopping lists and stores', de: 'Einkaufslisten und Läden' },
  },
  'pantry:read': {
    title: { en: 'Pantry', de: 'Vorrat' },
    text: {
      en: 'What is at home and how long it keeps',
      de: 'Was zu Hause ist und wie lange es hält',
    },
  },
  'ingredients:read': {
    title: { en: 'Ingredients', de: 'Zutaten' },
    text: {
      en: 'Own ingredients with prices, nutrition and staples',
      de: 'Eigene Zutaten mit Preisen, Nährwerten und Grundvorrat',
    },
  },
  'households:read': {
    title: { en: 'Households', de: 'Haushalte' },
    text: { en: 'Names and members', de: 'Namen und Mitglieder' },
  },
  'tasters:read': {
    title: { en: 'People who eat along', de: 'Mitesser' },
    text: {
      en: 'Who eats along, with diets, dislikes and verdicts on dishes',
      de: 'Wer mitisst, mit Ernährung, Abneigungen und Urteilen über Gerichte',
    },
  },
  'profile:read': {
    title: { en: 'Profile', de: 'Profil' },
    text: {
      en: 'Own name, email address, languages and units',
      de: 'Eigener Name, E-Mail-Adresse, Sprachen und Einheiten',
    },
  },
};

export const publicApi = define({
  key: {
    path: '/api/v1/key',
    section: 'key',
    permission: null,
    title: { en: 'Show the key', de: 'Schlüssel ansehen' },
    text: {
      en: 'Says what the key may read and when it ends. Every key can ask this, which makes it a good first call.',
      de: 'Sagt, was der Schlüssel lesen darf und wann er endet. Das darf jeder Schlüssel, darum eignet es sich als erster Versuch.',
    },
    response: one(s.keyInfoSchema),
    example: examples.key,
  },
  profile: {
    path: '/api/v1/profile',
    section: 'people',
    permission: 'profile:read',
    title: { en: 'Show the profile', de: 'Profil ansehen' },
    text: {
      en: 'The person the key belongs to.',
      de: 'Die Person, der der Schlüssel gehört.',
    },
    response: one(s.profileSchema),
    example: examples.profile,
  },
  households: {
    path: '/api/v1/households',
    section: 'people',
    permission: 'households:read',
    title: { en: 'List households', de: 'Haushalte auflisten' },
    text: {
      en: 'Households of the person that the key may read, with their members.',
      de: 'Haushalte der Person, die der Schlüssel lesen darf, mit ihren Mitgliedern.',
    },
    response: list(s.householdSchema),
    example: examples.households,
  },
  tasters: {
    path: '/api/v1/tasters',
    section: 'people',
    permission: 'tasters:read',
    title: { en: 'List people who eat along', de: 'Mitesser auflisten' },
    text: {
      en: 'Everyone a household cooks for, with or without an account.',
      de: 'Alle, für die ein Haushalt kocht, mit oder ohne Konto.',
    },
    query: z.object({ householdId }),
    response: list(s.tasterSchema),
    example: examples.tasters,
  },
  libraries: {
    path: '/api/v1/libraries',
    section: 'recipes',
    permission: 'recipes:read',
    title: { en: 'List libraries', de: 'Bibliotheken auflisten' },
    text: {
      en: 'Libraries the key may read: private ones, those of households and the collection of the server.',
      de: 'Bibliotheken, die der Schlüssel lesen darf: private, die von Haushalten und die Sammlung des Servers.',
    },
    response: list(s.librarySchema),
    example: examples.libraries,
  },
  categories: {
    path: '/api/v1/categories',
    section: 'recipes',
    permission: 'recipes:read',
    title: { en: 'List categories', de: 'Kategorien auflisten' },
    text: {
      en: 'Built-in categories and those the households created.',
      de: 'Eingebaute Kategorien und die, die Haushalte angelegt haben.',
    },
    response: list(s.categorySchema),
    example: examples.categories,
  },
  recipes: {
    path: '/api/v1/recipes',
    section: 'recipes',
    permission: 'recipes:read',
    title: { en: 'List recipes', de: 'Rezepte auflisten' },
    text: {
      en: 'Recipes in the order they were created, without ingredients and steps. Filters can be combined, a recipe has to match all of them. To keep a copy up to date, ask with updatedSince. Recipes that were deleted are missing from the full list.',
      de: 'Rezepte in der Reihenfolge, in der sie angelegt wurden, ohne Zutaten und Schritte. Filter lassen sich verbinden, ein Rezept muss dann zu allen passen. Um eine Kopie aktuell zu halten, frag mit updatedSince. Gelöschte Rezepte fehlen in der vollständigen Liste.',
    },
    query: z.object({
      search: search(
        'Words in the title, in any language it has',
        'Wörter im Titel, in jeder Sprache, die es gibt',
      ),
      libraryId: d(z.uuid().optional(), 'Only this library', 'Nur diese Bibliothek'),
      categoryId: d(z.uuid().optional(), 'Only this category', 'Nur diese Kategorie'),
      tag: search('Only with this tag', 'Nur mit diesem Schlagwort'),
      bookmarked: choice(
        ['yes', 'all'],
        'all',
        'Only recipes the person saved',
        'Nur Rezepte, die sich die Person gemerkt hat',
      ),
      archived,
      updatedSince: d(
        z.iso.datetime({ offset: true }).optional(),
        'Only what changed at or after this moment. Changes made without a connection arrive later with the time they were made, so ask for some days more',
        'Nur, was ab diesem Zeitpunkt geändert wurde. Änderungen ohne Verbindung kommen später mit ihrer eigenen Zeit an, frag also für ein paar Tage mehr',
      ),
      language,
      ...paging,
    }),
    response: list(s.recipeSummarySchema),
    example: examples.recipes,
    exampleQuery: 'search=dal&limit=1',
  },
  recipe: {
    path: '/api/v1/recipes/:id',
    section: 'recipes',
    permission: 'recipes:read',
    title: { en: 'Show a recipe', de: 'Rezept ansehen' },
    text: {
      en: 'Everything needed to cook it. Without variantId and versionId it is what the app shows first. With servings all amounts are calculated for that number, not rounded to what can be measured.',
      de: 'Alles, was man zum Kochen braucht. Ohne variantId und versionId ist es das, was die App zuerst zeigt. Mit servings werden alle Mengen dafür berechnet, ohne sie auf Messbares zu runden.',
    },
    params: byId('Id of the recipe', 'Kennung des Rezepts'),
    query: z.object({
      variantId: d(
        z.uuid().optional(),
        'Variant to show, otherwise the default one',
        'Gewünschte Variante, sonst die normale',
      ),
      versionId: d(
        z.uuid().optional(),
        'Version to show, otherwise the best one of the variant',
        'Gewünschte Version, sonst die beste der Variante',
      ),
      servings: d(
        z.coerce.number().positive().max(1000).optional(),
        'Calculate the amounts for this many servings',
        'Mengen für so viele Portionen berechnen',
      ),
      language,
    }),
    response: one(s.recipeSchema),
    example: examples.recipe,
    exampleId: examples.recipes.data[0]!.id,
    exampleQuery: 'servings=4',
  },
  recipeVersions: {
    path: '/api/v1/recipes/:id/versions',
    section: 'recipes',
    permission: 'recipes:read',
    title: { en: 'List versions', de: 'Versionen auflisten' },
    text: {
      en: 'How a recipe changed, newest version first. Read a single one with versionId at the recipe.',
      de: 'Wie sich ein Rezept verändert hat, neueste Version zuerst. Eine einzelne liest du mit versionId beim Rezept.',
    },
    params: byId('Id of the recipe', 'Kennung des Rezepts'),
    response: list(s.recipeVersionSchema),
    example: examples.recipeVersions,
    exampleId: examples.recipes.data[0]!.id,
  },
  recipePhotos: {
    path: '/api/v1/recipes/:id/photos',
    section: 'photos',
    permission: 'photos:read',
    title: { en: 'List photos of a recipe', de: 'Fotos eines Rezepts auflisten' },
    text: {
      en: 'Pictures and photographed pages of a recipe in their order.',
      de: 'Bilder und abfotografierte Seiten eines Rezepts in ihrer Reihenfolge.',
    },
    params: byId('Id of the recipe', 'Kennung des Rezepts'),
    response: list(s.photoSchema),
    example: examples.recipePhotos,
    exampleId: examples.recipes.data[0]!.id,
  },
  photo: {
    path: '/api/v1/photos/:id',
    section: 'photos',
    permission: 'photos:read',
    title: { en: 'Load a photo', de: 'Foto laden' },
    text: {
      en: 'The picture itself, as JPEG or, when the Accept header names image/webp, as WebP. A photo never changes and can be kept.',
      de: 'Das Bild selbst, als JPEG oder als WebP, wenn der Header Accept image/webp nennt. Ein Foto ändert sich nie und kann aufgehoben werden.',
    },
    params: byId('Id of the photo', 'Kennung des Fotos'),
    query: z.object({
      size: choice(
        ['320', '960', '1920'],
        '960',
        'Longest side in pixels, at most',
        'Längste Seite in Pixeln, höchstens',
      ),
    }),
    exampleId: examples.recipes.data[0]!.coverPhotoId!,
    exampleQuery: 'size=960',
  },
  cookLog: {
    path: '/api/v1/cook-log',
    section: 'cookLog',
    permission: 'cookLog:read',
    title: { en: 'List what was cooked', de: 'Gekochtes auflisten' },
    text: {
      en: 'What was cooked, latest first. What people thought of it needs tasters:read as well.',
      de: 'Was gekocht wurde, das Neueste zuerst. Was andere davon hielten, braucht zusätzlich tasters:read.',
    },
    query: z.object({
      recipeId: d(z.uuid().optional(), 'Only this recipe', 'Nur dieses Rezept'),
      from: d(z.iso.date().optional(), 'First day, in UTC', 'Erster Tag, in UTC'),
      to: d(z.iso.date().optional(), 'Last day, in UTC', 'Letzter Tag, in UTC'),
      ...paging,
    }),
    response: list(s.cookLogSchema),
    example: examples.cookLog,
  },
  mealPlan: {
    path: '/api/v1/meal-plan',
    section: 'plan',
    permission: 'plan:read',
    title: { en: 'List the meal plan', de: 'Essensplan auflisten' },
    text: {
      en: 'Planned dishes by day and meal. Without from and to it is today and the six days after, in UTC. At most 366 days at once.',
      de: 'Geplante Gerichte nach Tag und Mahlzeit. Ohne from und to sind es heute und die sechs Tage danach, in UTC. Höchstens 366 Tage auf einmal.',
    },
    query: z.object({
      householdId,
      from: d(z.iso.date().optional(), 'First day', 'Erster Tag'),
      to: d(
        z.iso.date().optional(),
        'Last day, otherwise six days after from',
        'Letzter Tag, sonst sechs Tage nach from',
      ),
    }),
    response: list(s.planEntrySchema),
    example: examples.mealPlan,
    exampleQuery: 'from=2027-01-04&to=2027-01-10',
  },
  mealWishes: {
    path: '/api/v1/meal-wishes',
    section: 'plan',
    permission: 'plan:read',
    title: { en: 'List wishes', de: 'Wünsche auflisten' },
    text: {
      en: 'Dishes someone would like to eat and that are not planned yet.',
      de: 'Gerichte, die sich jemand wünscht und die noch nicht geplant sind.',
    },
    query: z.object({ householdId }),
    response: list(s.wishSchema),
    example: examples.mealWishes,
  },
  shoppingLists: {
    path: '/api/v1/shopping-lists',
    section: 'shopping',
    permission: 'shopping:read',
    title: { en: 'List shopping lists', de: 'Einkaufslisten auflisten' },
    text: {
      en: 'Lists with the number of things on them. Read a single one to get what is on it.',
      de: 'Listen mit der Anzahl der Einträge. Was darauf steht, liest du bei der einzelnen Liste.',
    },
    query: z.object({ householdId, archived }),
    response: list(s.shoppingListSchema),
    example: examples.shoppingLists,
  },
  shoppingList: {
    path: '/api/v1/shopping-lists/:id',
    section: 'shopping',
    permission: 'shopping:read',
    title: { en: 'Show a shopping list', de: 'Einkaufsliste ansehen' },
    text: {
      en: 'Everything on the list, what is still to buy first. Use main instead of an id for the main list, together with householdId when the key reads more than one household.',
      de: 'Alles auf der Liste, zuerst was noch fehlt. Mit main statt einer Kennung kommt die Hauptliste, zusammen mit householdId, wenn der Schlüssel mehrere Haushalte liest.',
    },
    params: z.object({
      id: d(
        z.union([z.literal('main'), z.uuid()]),
        'Id of the list, or main',
        'Kennung der Liste oder main',
      ),
    }),
    query: z.object({
      householdId: d(
        z.uuid().optional(),
        'Household whose main list is meant',
        'Haushalt, dessen Hauptliste gemeint ist',
      ),
      items: choice(
        ['all', 'open'],
        'all',
        'Everything, or only what is still to buy',
        'Alles oder nur, was noch zu kaufen ist',
      ),
    }),
    response: one(s.shoppingListWithItemsSchema),
    example: examples.shoppingList,
    exampleId: 'main',
    exampleQuery: 'items=open',
  },
  stores: {
    path: '/api/v1/stores',
    section: 'shopping',
    permission: 'shopping:read',
    title: { en: 'List stores', de: 'Läden auflisten' },
    text: {
      en: 'Stores with the order of their aisles.',
      de: 'Läden mit der Reihenfolge ihrer Gänge.',
    },
    query: z.object({ householdId }),
    response: list(s.storeSchema),
    example: examples.stores,
  },
  pantry: {
    path: '/api/v1/pantry',
    section: 'pantry',
    permission: 'pantry:read',
    title: { en: 'List the pantry', de: 'Vorrat auflisten' },
    text: {
      en: 'What is at home. Things with a date come first, the earliest at the top.',
      de: 'Was zu Hause ist. Zuerst kommt, was ein Datum hat, das früheste oben.',
    },
    query: z.object({
      householdId,
      place: d(
        z.enum(['fridge', 'freezer', 'pantry']).optional(),
        'Only what is kept there',
        'Nur was dort liegt',
      ),
      bestBeforeUntil: d(
        z.iso.date().optional(),
        'Only what has to be used up by this day',
        'Nur was bis zu diesem Tag verbraucht sein soll',
      ),
    }),
    response: list(s.pantryItemSchema),
    example: examples.pantry,
  },
  ingredients: {
    path: '/api/v1/ingredients',
    section: 'ingredients',
    permission: 'ingredients:read',
    title: { en: 'List ingredients', de: 'Zutaten auflisten' },
    text: {
      en: 'Ingredients a household knows something about, for example a price. Ingredients that only Kirja itself knows are not in this list.',
      de: 'Zutaten, zu denen ein Haushalt etwas weiß, zum Beispiel einen Preis. Zutaten, die nur Kirja selbst kennt, stehen nicht in dieser Liste.',
    },
    query: z.object({
      householdId,
      search: search('Words in one of the names', 'Wörter in einem der Namen'),
      staples: choice(
        ['yes', 'all'],
        'all',
        'Only what should always be at home',
        'Nur was immer da sein soll',
      ),
      ...paging,
    }),
    response: list(s.ingredientSchema),
    example: examples.ingredients,
  },
});
export type PublicApi = typeof publicApi;
