import type { z } from 'zod';
import type * as s from './schemas';

/** Made-up answers for the documentation. */
type One<S extends z.ZodType> = { data: z.input<S> };
type List<S extends z.ZodType> = { data: z.input<S>[]; nextCursor: string | null };

const uuid = (last: string) => `01942f00-0000-7000-8000-${last.padStart(12, '0')}`;
const person = uuid('a1');
const household = uuid('b1');
const library = uuid('c1');
const recipe1 = uuid('d1');
const variant = uuid('e1');
const version = uuid('f2');
const photo = uuid('91');
const taster = uuid('71');
const lentils = uuid('51');
const soups = uuid('61');

export const key: One<typeof s.keyInfoSchema> = {
  data: {
    name: 'Kitchen display',
    permissions: ['recipes:read', 'plan:read', 'shopping:read'],
    householdIds: [household],
    libraryIds: null,
    expiresAt: '2027-12-31T23:59:59.999Z',
    createdAt: '2027-01-01T09:30:00.000Z',
  },
};

export const profile: One<typeof s.profileSchema> = {
  data: {
    id: person,
    name: 'Mia',
    email: 'you@example.com',
    languages: ['en', 'de'],
    units: 'metric',
    currency: 'EUR',
  },
};

export const households: List<typeof s.householdSchema> = {
  data: [
    {
      id: household,
      name: 'Our kitchen',
      members: [{ userId: person, name: 'Mia', role: 'owner' }],
    },
  ],
  nextCursor: null,
};

export const tasters: List<typeof s.tasterSchema> = {
  data: [
    {
      id: taster,
      householdId: household,
      name: 'Jona',
      userId: null,
      preferences: 'Likes it mild',
      diets: ['vegetarian'],
      avoids: ['mushrooms'],
    },
  ],
  nextCursor: null,
};

export const libraries: List<typeof s.librarySchema> = {
  data: [
    {
      id: library,
      name: 'Our recipes',
      kind: 'household',
      householdId: household,
      isArchived: false,
    },
  ],
  nextCursor: null,
};

export const categories: List<typeof s.categorySchema> = {
  data: [{ id: soups, group: 'type', names: { de: 'Suppe', en: 'Soup' }, householdId: null }],
  nextCursor: null,
};

const summary: z.input<typeof s.recipeSummarySchema> = {
  id: recipe1,
  libraryId: library,
  title: 'Red lentil dal',
  language: 'en',
  originalLanguage: 'de',
  tags: ['weeknight'],
  categoryIds: [soups],
  diets: ['vegan'],
  servings: 2,
  yield: null,
  difficulty: 'easy',
  totalMinutes: 30,
  sourceName: null,
  coverPhotoId: photo,
  isBookmarked: true,
  isArchived: false,
  createdAt: '2026-11-03T17:12:45.120Z',
  updatedAt: '2026-12-20T18:02:10.004Z',
};

export const recipes: List<typeof s.recipeSummarySchema> = {
  data: [summary],
  nextCursor: recipe1,
};

export const recipe: One<typeof s.recipeSchema> = {
  data: {
    ...summary,
    servings: 4,
    description: 'Creamy, mild and done in half an hour.',
    notes: '',
    times: { preparation: 10, active: 5, waiting: 15 },
    pan: null,
    ingredientGroups: [
      {
        name: null,
        ingredients: [
          {
            id: 'lentils',
            name: 'red lentils',
            quantity: 300,
            quantityMax: null,
            unit: 'g',
            preparation: 'rinsed',
            note: null,
            isOptional: false,
            ingredientId: lentils,
          },
        ],
      },
    ],
    steps: [
      {
        id: 'simmer',
        text: 'Simmer the lentils in the stock for 15 minutes.',
        ingredientIds: ['lentils'],
        photoIds: [],
        timers: [{ label: 'Lentils', seconds: 900, secondsMax: null, isWaiting: true }],
        temperature: null,
        equipment: ['burner'],
      },
    ],
    nutrition: {
      kcal: 420,
      proteinG: 21,
      carbsG: 58,
      fatG: 11,
      fiberG: 12,
      isEstimate: true,
    },
    source: { url: null, attribution: null, origin: 'user' },
    versionId: version,
    variantId: variant,
    variants: [{ id: variant, name: 'Original', description: '', diets: [], isDefault: true }],
    languages: ['de', 'en'],
  },
};

export const recipeVersions: List<typeof s.recipeVersionSchema> = {
  data: [
    {
      id: version,
      variantId: variant,
      number: 2,
      title: 'Rotes Linsen-Dal',
      isShown: true,
      changeNote: 'Less water',
      origin: 'user',
      createdByUserId: person,
      createdAt: '2026-12-20T18:02:10.004Z',
    },
  ],
  nextCursor: null,
};

export const recipePhotos: List<typeof s.photoSchema> = {
  data: [
    {
      id: photo,
      kind: 'gallery',
      isCover: true,
      caption: null,
      width: 4032,
      height: 3024,
      takenAt: '2026-12-20T17:58:00.000Z',
    },
  ],
  nextCursor: null,
};

export const cookLog: List<typeof s.cookLogSchema> = {
  data: [
    {
      id: uuid('81'),
      recipeId: recipe1,
      recipeTitle: 'Red lentil dal',
      variantId: variant,
      versionId: version,
      householdId: household,
      cookedByUserId: person,
      cookedAt: '2026-12-20T18:05:00.000Z',
      servings: 2,
      activeMinutes: 14,
      rating: 5,
      tasteRating: 5,
      effort: 'easy',
      result: 'great',
      cookAgain: 'yes',
      notes: 'A little more lemon next time',
      photoIds: [],
      feedback: [{ tasterId: taster, verdict: 'loved', note: null }],
    },
  ],
  nextCursor: null,
};

export const mealPlan: List<typeof s.planEntrySchema> = {
  data: [
    {
      id: uuid('41'),
      householdId: household,
      date: '2027-01-04',
      meal: 'dinner',
      recipeId: recipe1,
      recipeTitle: 'Red lentil dal',
      variantId: null,
      servings: 2,
      tasterIds: [taster],
      note: '',
      isLeftovers: false,
    },
  ],
  nextCursor: null,
};

export const mealWishes: List<typeof s.wishSchema> = {
  data: [
    {
      id: uuid('42'),
      householdId: household,
      userId: person,
      recipeId: recipe1,
      recipeTitle: 'Red lentil dal',
      createdAt: '2027-01-01T10:00:00.000Z',
    },
  ],
  nextCursor: null,
};

const mainList: z.input<typeof s.shoppingListSchema> = {
  id: uuid('31'),
  householdId: household,
  name: '',
  isMain: true,
  isArchived: false,
  openItems: 1,
  checkedItems: 4,
};

export const shoppingLists: List<typeof s.shoppingListSchema> = {
  data: [mainList],
  nextCursor: null,
};

export const shoppingList: One<typeof s.shoppingListWithItemsSchema> = {
  data: {
    ...mainList,
    items: [
      {
        id: uuid('32'),
        name: 'Red lentils',
        quantity: 150,
        unit: 'g',
        note: null,
        aisle: 'grains',
        isChecked: false,
        checkedAt: null,
        isManual: false,
        ingredientId: lentils,
        neededFor: [{ recipeId: recipe1, title: 'Red lentil dal', quantity: 150, unit: 'g' }],
      },
    ],
  },
};

export const stores: List<typeof s.storeSchema> = {
  data: [
    {
      id: uuid('33'),
      householdId: household,
      name: 'Corner shop',
      aisles: ['produce', 'bakery', 'dairy'],
    },
  ],
  nextCursor: null,
};

export const pantry: List<typeof s.pantryItemSchema> = {
  data: [
    {
      id: uuid('21'),
      householdId: household,
      name: 'Coconut milk',
      quantity: 400,
      unit: 'ml',
      place: 'pantry',
      bestBefore: '2027-08-31',
      isBestBeforeGuessed: false,
      openedOn: null,
      ingredientId: null,
      updatedAt: '2026-12-19T16:20:00.000Z',
    },
  ],
  nextCursor: null,
};

export const ingredients: List<typeof s.ingredientSchema> = {
  data: [
    {
      id: lentils,
      householdId: household,
      names: { de: 'Rote Linsen', en: 'Red lentils', others: [] },
      aisle: 'grains',
      contains: [],
      gramsPerMilliliter: 0.8,
      gramsPerPiece: null,
      price: { amount: 1.99, currency: 'EUR', quantity: 500, unit: 'g', paidOn: '2026-12-19' },
      energy: {
        kcal: 340,
        per: 'g',
        proteinG: 25,
        carbsG: 50,
        fatG: 2,
        isEstimate: false,
      },
      staple: { quantity: 200, unit: 'g' },
      barcodes: [],
      updatedAt: '2026-12-19T16:20:00.000Z',
    },
  ],
  nextCursor: null,
};
