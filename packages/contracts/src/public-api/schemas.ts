import { z } from 'zod';
import {
  dietTagSchema,
  equipmentKinds,
  ingredientFlagSchema,
  originSchema,
  ovenModeSchema,
  panSchema,
  unitSchema,
} from '../model/recipe-content';

/**
 * What the public API answers. Programs of other people rely on it, so it is described on its own
 * and not derived from the tables: a field here is only ever added, never renamed or removed.
 */

/** Describes a field in both languages of the documentation. */
export const d = <S extends z.ZodType>(schema: S, en: string, de: string): S =>
  schema.meta({ description: en, de });

const text = z.string();
const id = z.uuid();
const moment = z.iso.datetime();
const day = z.iso.date();
const number = z.number();
const integer = z.number().int();
const yes = z.boolean();

const householdId = d(id, 'Household it belongs to', 'Haushalt, zu dem es gehört');
const quantity = d(
  number.nullable(),
  'Amount, null when none was given',
  'Menge, null ohne Angabe',
);
const unit = d(
  unitSchema.nullable(),
  'Unit, null for things that are counted',
  'Einheit, null bei Gezähltem',
);
const ingredientId = d(
  id.nullable(),
  'Entry in the ingredients of the household',
  'Eintrag in den Zutaten des Haushalts',
);
const createdAt = d(moment, 'When it was created', 'Wann es angelegt wurde');
const updatedAt = d(moment, 'When it last changed', 'Wann es zuletzt geändert wurde');

export const keyInfoSchema = z.object({
  name: d(text, 'Name of the key', 'Name des Schlüssels'),
  permissions: d(z.array(text), 'What it may read', 'Was er lesen darf'),
  householdIds: d(
    z.array(id).nullable(),
    'Households it is limited to, null for all',
    'Haushalte, auf die er beschränkt ist, null für alle',
  ),
  libraryIds: d(
    z.array(id).nullable(),
    'Libraries it is limited to, null for all',
    'Bibliotheken, auf die er beschränkt ist, null für alle',
  ),
  expiresAt: d(moment.nullable(), 'When it ends, null for never', 'Wann er endet, null für nie'),
  createdAt,
});

export const profileSchema = z.object({
  id: d(id, 'Id of the person', 'Kennung der Person'),
  name: d(text, 'Name other members see', 'Name, den andere Mitglieder sehen'),
  email: d(
    text.nullable(),
    'Address used to sign in, null for accounts without one',
    'Adresse zum Anmelden, null bei Konten ohne Adresse',
  ),
  languages: d(
    z.array(text),
    'Languages recipes are read in, in order',
    'Sprachen, in denen Rezepte gelesen werden, der Reihe nach',
  ),
  units: d(z.enum(['metric', 'imperial']), 'Units that are shown', 'Angezeigte Einheiten'),
  currency: d(text.nullable(), 'Currency, null when none was chosen', 'Währung, null ohne Auswahl'),
});

export const householdSchema = z.object({
  id: d(id, 'Id of the household', 'Kennung des Haushalts'),
  name: d(text, 'Name of the household', 'Name des Haushalts'),
  members: d(
    z.array(
      z.object({
        userId: d(id, 'Id of the person', 'Kennung der Person'),
        name: d(text, 'Name of the person', 'Name der Person'),
        role: d(
          z.enum(['owner', 'member']),
          'Owners invite people and change roles',
          'Besitzer laden ein und ändern Rollen',
        ),
      }),
    ),
    'Everyone in the household with an account',
    'Alle im Haushalt, die ein Konto haben',
  ),
});

export const tasterSchema = z.object({
  id: d(id, 'Id of the person', 'Kennung der Person'),
  householdId,
  name: d(text, 'Name of the person', 'Name der Person'),
  userId: d(
    id.nullable(),
    'Account of the person, if there is one',
    'Konto der Person, falls es eins gibt',
  ),
  preferences: d(text, 'What the person likes', 'Was die Person mag'),
  diets: d(z.array(dietTagSchema), 'Diets the person follows', 'Ernährungsformen der Person'),
  avoids: d(z.array(text), 'Ingredients the person avoids', 'Zutaten, die die Person meidet'),
});

export const librarySchema = z.object({
  id: d(id, 'Id of the library', 'Kennung der Bibliothek'),
  name: d(text, 'Name of the library', 'Name der Bibliothek'),
  kind: d(
    z.enum(['personal', 'household', 'collection']),
    'Private, shared with a household, or brought along by the server',
    'Privat, mit einem Haushalt geteilt oder vom Server mitgebracht',
  ),
  householdId: d(
    id.nullable(),
    'Household that shares it, otherwise null',
    'Haushalt, der sie teilt, sonst null',
  ),
  isArchived: d(yes, 'Put aside by its owners', 'Von den Besitzern weggelegt'),
});

export const categorySchema = z.object({
  id: d(id, 'Id of the category', 'Kennung der Kategorie'),
  group: d(
    z.enum(['course', 'flavor', 'type', 'cuisine', 'occasion', 'custom']),
    'What the category says about a dish',
    'Was die Kategorie über ein Gericht sagt',
  ),
  names: d(
    z.object({
      de: d(text, 'Name in German', 'Name auf Deutsch'),
      en: d(text, 'Name in English', 'Name auf Englisch'),
    }),
    'Name in both languages',
    'Name in beiden Sprachen',
  ),
  householdId: d(
    id.nullable(),
    'Household that created it, null for built-in ones',
    'Haushalt, der sie angelegt hat, null bei eingebauten',
  ),
});

const minutes = integer.nullable();
export const recipeSummarySchema = z.object({
  id: d(id, 'Id of the recipe', 'Kennung des Rezepts'),
  libraryId: d(id, 'Library it is in', 'Bibliothek, in der es liegt'),
  title: d(
    text,
    'Title, translated when there is a translation into the requested language',
    'Titel, übersetzt, wenn es ihn in der gewünschten Sprache gibt',
  ),
  language: d(text, 'Language of the title', 'Sprache des Titels'),
  originalLanguage: d(text, 'Language it was written in', 'Sprache, in der es geschrieben wurde'),
  tags: d(z.array(text), 'Free tags', 'Freie Schlagwörter'),
  categoryIds: d(z.array(id), 'Categories it is in', 'Kategorien, in denen es ist'),
  diets: d(
    z.array(dietTagSchema),
    'Diets it is meant for',
    'Ernährungsformen, für die es gedacht ist',
  ),
  servings: d(
    number,
    'Servings the recipe is written for',
    'Portionen, für die es geschrieben ist',
  ),
  yield: d(
    text.nullable(),
    'What the servings are, for example pieces',
    'Was die Portionen sind, zum Beispiel Stück',
  ),
  difficulty: d(
    z.enum(['easy', 'medium', 'hard']).nullable(),
    'How hard it is',
    'Wie schwer es ist',
  ),
  totalMinutes: d(minutes, 'Time from start to finish', 'Zeit von Anfang bis Ende'),
  sourceName: d(
    text.nullable(),
    'Person or book it comes from',
    'Person oder Buch, von dem es stammt',
  ),
  coverPhotoId: d(
    id.nullable(),
    'Photo shown in lists, can be loaded with photos:read',
    'Foto in Listen, lässt sich mit photos:read laden',
  ),
  isBookmarked: d(yes, 'Saved by the owner of the key', 'Vom Besitzer des Schlüssels gemerkt'),
  isArchived: d(yes, 'Put aside', 'Weggelegt'),
  createdAt,
  updatedAt: d(
    moment,
    'When the recipe or one of its versions last changed',
    'Wann das Rezept oder eine Version zuletzt geändert wurde',
  ),
});

const recipeIngredientSchema = z.object({
  id: d(
    text,
    'Id within the recipe, steps refer to it',
    'Kennung im Rezept, Schritte verweisen darauf',
  ),
  name: d(text, 'Name as written in the recipe', 'Name, wie er im Rezept steht'),
  quantity,
  quantityMax: d(
    number.nullable(),
    'Upper end when the amount is a range such as 2 to 3',
    'Oberes Ende, wenn die Menge ein Bereich ist, etwa 2 bis 3',
  ),
  unit,
  preparation: d(text.nullable(), 'For example finely chopped', 'Zum Beispiel fein gehackt'),
  note: d(text.nullable(), 'Remark of the author', 'Anmerkung des Autors'),
  isOptional: d(yes, 'Can be left out', 'Kann wegbleiben'),
  ingredientId,
});

const recipeStepSchema = z.object({
  id: d(text, 'Id within the recipe', 'Kennung im Rezept'),
  text: d(text, 'What to do', 'Was zu tun ist'),
  ingredientIds: d(
    z.array(text),
    'Ingredients of the recipe used in this step',
    'Zutaten des Rezepts, die der Schritt braucht',
  ),
  photoIds: d(z.array(id), 'Photos of this step', 'Fotos zu diesem Schritt'),
  timers: d(
    z.array(
      z.object({
        label: d(text, 'Name of the timer', 'Name des Timers'),
        seconds: d(integer, 'Duration, the lower end of a range', 'Dauer, unteres Ende'),
        secondsMax: d(integer.nullable(), 'Upper end of a range', 'Oberes Ende eines Bereichs'),
        isWaiting: d(yes, 'The cook has nothing to do meanwhile', 'Dabei ist nichts zu tun'),
      }),
    ),
    'Times to measure',
    'Zeiten zum Stoppen',
  ),
  temperature: d(
    z
      .object({
        value: d(number, 'Degrees', 'Grad'),
        unit: d(z.enum(['C', 'F']), 'Celsius or Fahrenheit', 'Celsius oder Fahrenheit'),
        ovenMode: d(ovenModeSchema.nullable(), 'Heating mode', 'Betriebsart des Ofens'),
      })
      .nullable(),
    'Temperature the step needs',
    'Temperatur, die der Schritt braucht',
  ),
  equipment: d(z.array(z.enum(equipmentKinds)), 'What is in use', 'Was dabei belegt ist'),
});

export const recipeSchema = recipeSummarySchema.extend({
  description: d(text, 'Short introduction', 'Kurze Einleitung'),
  notes: d(text, 'Notes of the author', 'Notizen des Autors'),
  times: d(
    z.object({
      preparation: d(minutes, 'Minutes to prepare', 'Minuten zum Vorbereiten'),
      active: d(minutes, 'Minutes of work', 'Minuten Arbeit'),
      waiting: d(minutes, 'Minutes of waiting', 'Minuten Wartezeit'),
    }),
    'Parts of the time, null where unknown',
    'Teile der Zeit, null wenn unbekannt',
  ),
  pan: d(
    panSchema.nullable(),
    'Baking pan. Its shape is round with diameterCm, rect with widthCm and lengthCm, or square with sideCm',
    'Backform. Ihre shape ist round mit diameterCm, rect mit widthCm und lengthCm oder square mit sideCm',
  ),
  ingredientGroups: d(
    z.array(
      z.object({
        name: d(text.nullable(), 'For example for the dough', 'Zum Beispiel Für den Teig'),
        ingredients: d(z.array(recipeIngredientSchema), 'In order', 'Der Reihe nach'),
      }),
    ),
    'Ingredients',
    'Zutaten',
  ),
  steps: d(z.array(recipeStepSchema), 'Steps in order', 'Schritte der Reihe nach'),
  nutrition: d(
    z
      .object({
        kcal: d(number, 'Energy', 'Energie'),
        proteinG: d(number, 'Protein in grams', 'Eiweiß in Gramm'),
        carbsG: d(number, 'Carbohydrates in grams', 'Kohlenhydrate in Gramm'),
        fatG: d(number, 'Fat in grams', 'Fett in Gramm'),
        fiberG: d(number, 'Fiber in grams', 'Ballaststoffe in Gramm'),
        isEstimate: d(yes, 'Estimated by AI', 'Von einer KI geschätzt'),
      })
      .nullable(),
    'Nutrition of one serving, null when nobody entered or estimated it',
    'Nährwerte einer Portion, null wenn niemand sie eingetragen oder geschätzt hat',
  ),
  source: d(
    z.object({
      url: d(text.nullable(), 'Page it was read from', 'Seite, von der es gelesen wurde'),
      attribution: d(text.nullable(), 'Author or book', 'Autor oder Buch'),
      origin: d(
        originSchema,
        'Whether a person, an import or AI wrote this version',
        'Ob ein Mensch, ein Import oder KI diese Version geschrieben hat',
      ),
    }),
    'Where the recipe comes from',
    'Woher das Rezept kommt',
  ),
  versionId: d(id, 'Version that is shown', 'Version, die gezeigt wird'),
  variantId: d(id, 'Variant that is shown', 'Variante, die gezeigt wird'),
  variants: d(
    z.array(
      z.object({
        id: d(id, 'Id of the variant', 'Kennung der Variante'),
        name: d(text, 'Name, for example vegan', 'Name, zum Beispiel Vegan'),
        description: d(text, 'What is different', 'Was anders ist'),
        diets: d(z.array(dietTagSchema), 'Diets it is meant for', 'Passende Ernährungsformen'),
        isDefault: d(yes, 'Shown when none is asked for', 'Wird ohne Angabe gezeigt'),
      }),
    ),
    'All variants of the recipe',
    'Alle Varianten des Rezepts',
  ),
  languages: d(
    z.array(text),
    'Languages this version can be read in, the original first',
    'Sprachen, in denen es diese Version gibt, das Original zuerst',
  ),
});

export const recipeVersionSchema = z.object({
  id: d(id, 'Id of the version', 'Kennung der Version'),
  variantId: d(id, 'Variant it belongs to', 'Variante, zu der sie gehört'),
  number: d(integer, 'Counts up within the variant', 'Zählt in der Variante hoch'),
  title: d(text, 'Title in this version', 'Titel in dieser Version'),
  isShown: d(yes, 'The one people see', 'Diese sehen alle'),
  changeNote: d(text.nullable(), 'Why it was changed', 'Warum etwas geändert wurde'),
  origin: d(originSchema, 'Who wrote it', 'Wer sie geschrieben hat'),
  createdByUserId: d(
    id.nullable(),
    'Who saved it, null for the collection of the server',
    'Wer sie gespeichert hat, null bei der Sammlung des Servers',
  ),
  createdAt,
});

export const photoSchema = z.object({
  id: d(id, 'Id of the photo', 'Kennung des Fotos'),
  kind: d(
    z.enum(['gallery', 'page']),
    'A picture of the dish, or a photographed page of a book',
    'Ein Bild des Gerichts oder eine abfotografierte Buchseite',
  ),
  isCover: d(yes, 'Shown in lists', 'Wird in Listen gezeigt'),
  caption: d(text.nullable(), 'Caption', 'Bildunterschrift'),
  width: d(integer.nullable(), 'Width of the original in pixels', 'Breite des Originals in Pixeln'),
  height: d(integer.nullable(), 'Height of the original in pixels', 'Höhe des Originals in Pixeln'),
  takenAt: d(moment.nullable(), 'When it was taken', 'Wann es aufgenommen wurde'),
});

const rating = integer.min(1).max(5).nullable();
export const cookLogSchema = z.object({
  id: d(id, 'Id of the entry', 'Kennung des Eintrags'),
  recipeId: d(id, 'Recipe that was cooked', 'Gekochtes Rezept'),
  recipeTitle: d(text, 'Its title today', 'Sein Titel heute'),
  variantId: d(id, 'Variant that was cooked', 'Gekochte Variante'),
  versionId: d(id, 'Version that was cooked', 'Gekochte Version'),
  householdId: d(id.nullable(), 'Household it was cooked in', 'Haushalt, in dem gekocht wurde'),
  cookedByUserId: d(id, 'Who cooked', 'Wer gekocht hat'),
  cookedAt: d(moment, 'When the dish was done', 'Wann das Gericht fertig war'),
  servings: d(number, 'Servings that were cooked', 'Gekochte Portionen'),
  activeMinutes: d(integer.nullable(), 'Time measured while cooking', 'Beim Kochen gemessene Zeit'),
  rating: d(rating, 'Overall, 1 to 5', 'Insgesamt, 1 bis 5'),
  tasteRating: d(rating, 'Taste, 1 to 5', 'Geschmack, 1 bis 5'),
  effort: d(
    z.enum(['easy', 'ok', 'hard']).nullable(),
    'How much work it was',
    'Wie viel Arbeit es war',
  ),
  result: d(
    z.enum(['failed', 'ok', 'great']).nullable(),
    'How it turned out',
    'Wie es geworden ist',
  ),
  cookAgain: d(
    z.enum(['yes', 'maybe', 'no']).nullable(),
    'Whether to cook it again',
    'Ob es noch einmal gekocht wird',
  ),
  notes: d(text, 'Notes for the next time', 'Notizen für das nächste Mal'),
  photoIds: d(z.array(id), 'Photos of the cooked dish', 'Fotos des gekochten Gerichts'),
  feedback: d(
    z
      .array(
        z.object({
          tasterId: d(id, 'Who ate along', 'Wer mitgegessen hat'),
          verdict: d(
            z.enum(['loved', 'liked', 'neutral', 'disliked']),
            'How it was liked',
            'Wie es geschmeckt hat',
          ),
          note: d(text.nullable(), 'Remark', 'Anmerkung'),
        }),
      )
      .nullable(),
    'What others thought of it, null without tasters:read',
    'Was andere davon hielten, null ohne tasters:read',
  ),
});

export const planEntrySchema = z.object({
  id: d(id, 'Id of the entry', 'Kennung des Eintrags'),
  householdId,
  date: d(day, 'Day, as YYYY-MM-DD', 'Tag als JJJJ-MM-TT'),
  meal: d(
    z.enum(['breakfast', 'lunch', 'snack', 'dinner', 'custom']),
    'Meal of the day',
    'Mahlzeit des Tages',
  ),
  recipeId: d(id, 'Recipe', 'Rezept'),
  recipeTitle: d(
    text,
    'Title, also when the recipe itself cannot be read',
    'Titel, auch wenn das Rezept selbst nicht lesbar ist',
  ),
  variantId: d(
    id.nullable(),
    'Variant, null for the default one',
    'Variante, null für die normale',
  ),
  servings: d(number, 'Servings to cook', 'Zu kochende Portionen'),
  tasterIds: d(z.array(id), 'Who eats along', 'Wer mitisst'),
  note: d(text, 'Note', 'Notiz'),
  isLeftovers: d(yes, 'Planned to use up leftovers', 'Geplant, um Reste zu verbrauchen'),
});

export const wishSchema = z.object({
  id: d(id, 'Id of the wish', 'Kennung des Wunsches'),
  householdId,
  userId: d(id, 'Who wishes for it', 'Wer es sich wünscht'),
  recipeId: d(id, 'Recipe', 'Rezept'),
  recipeTitle: d(text, 'Its title', 'Sein Titel'),
  createdAt,
});

export const shoppingListSchema = z.object({
  id: d(id, 'Id of the list', 'Kennung der Liste'),
  householdId,
  name: d(text, 'Name, empty for the main list', 'Name, leer bei der Hauptliste'),
  isMain: d(
    yes,
    'The list that plan and recipes write to',
    'Die Liste, auf die Plan und Rezepte schreiben',
  ),
  isArchived: d(yes, 'Done and put aside', 'Erledigt und weggelegt'),
  openItems: d(integer, 'Things still to buy', 'Was noch zu kaufen ist'),
  checkedItems: d(integer, 'Things checked off', 'Was schon abgehakt ist'),
});

export const shoppingItemSchema = z.object({
  id: d(id, 'Id of the item', 'Kennung des Eintrags'),
  name: d(text, 'What to buy', 'Was zu kaufen ist'),
  quantity,
  unit,
  note: d(text.nullable(), 'What to look for', 'Worauf zu achten ist'),
  aisle: d(text, 'Key of the aisle, for example produce', 'Schlüssel des Gangs, etwa produce'),
  isChecked: d(yes, 'Is in the cart', 'Liegt im Wagen'),
  checkedAt: d(moment.nullable(), 'When it was checked off', 'Wann es abgehakt wurde'),
  isManual: d(
    yes,
    'Typed in by a person, not from a recipe',
    'Von Hand eingetragen, nicht aus einem Rezept',
  ),
  ingredientId,
  neededFor: d(
    z.array(
      z.object({
        recipeId: d(id.nullable(), 'Recipe', 'Rezept'),
        title: d(text, 'Its title', 'Sein Titel'),
        quantity,
        unit,
      }),
    ),
    'Dishes that need it',
    'Gerichte, die es brauchen',
  ),
});

export const shoppingListWithItemsSchema = shoppingListSchema.extend({
  items: d(z.array(shoppingItemSchema), 'Everything on the list', 'Alles auf der Liste'),
});

export const storeSchema = z.object({
  id: d(id, 'Id of the store', 'Kennung des Ladens'),
  householdId,
  name: d(text, 'Name of the store', 'Name des Ladens'),
  aisles: d(z.array(text), 'Aisles in walking order', 'Gänge in der Reihenfolge des Wegs'),
});

export const pantryItemSchema = z.object({
  id: d(id, 'Id of the item', 'Kennung des Eintrags'),
  householdId,
  name: d(text, 'What it is', 'Was es ist'),
  quantity: d(
    number.nullable(),
    'Amount, null when nobody counted',
    'Menge, null wenn niemand gezählt hat',
  ),
  unit,
  place: d(z.enum(['fridge', 'freezer', 'pantry']), 'Where it is kept', 'Wo es liegt'),
  bestBefore: d(
    day.nullable(),
    'Best before, as YYYY-MM-DD',
    'Mindestens haltbar bis, als JJJJ-MM-TT',
  ),
  isBestBeforeGuessed: d(
    yes,
    'Kirja expects the date, it is not from the package',
    'Kirja schätzt das Datum, es steht nicht auf der Packung',
  ),
  openedOn: d(day.nullable(), 'Day it was opened', 'Tag, an dem es geöffnet wurde'),
  ingredientId,
  updatedAt,
});

export const ingredientSchema = z.object({
  id: d(id, 'Id of the ingredient', 'Kennung der Zutat'),
  householdId,
  names: d(
    z.object({
      de: d(text.nullable(), 'Name in German', 'Name auf Deutsch'),
      en: d(text.nullable(), 'Name in English', 'Name auf Englisch'),
      others: d(z.array(text), 'Other names it is known by', 'Andere Namen dafür'),
    }),
    'Names the ingredient is recognized by',
    'Namen, an denen die Zutat erkannt wird',
  ),
  aisle: d(text, 'Key of the aisle, for example produce', 'Schlüssel des Gangs, etwa produce'),
  contains: d(
    z.array(ingredientFlagSchema),
    'What matters for diets',
    'Was für Ernährungsformen wichtig ist',
  ),
  gramsPerMilliliter: d(number.nullable(), 'Density', 'Dichte'),
  gramsPerPiece: d(number.nullable(), 'Weight of one piece', 'Gewicht eines Stücks'),
  price: d(
    z
      .object({
        amount: d(number, 'What was paid', 'Was bezahlt wurde'),
        currency: d(text, 'ISO code such as EUR', 'ISO-Kürzel wie EUR'),
        quantity: d(number, 'How much that bought', 'Wie viel es dafür gab'),
        unit,
        paidOn: d(day, 'Day of the price', 'Tag des Preises'),
      })
      .nullable(),
    'What it cost the last time',
    'Was es beim letzten Mal gekostet hat',
  ),
  energy: d(
    z
      .object({
        kcal: d(number, 'Energy per 100', 'Energie je 100'),
        per: d(z.enum(['g', 'ml']), 'Unit of the 100', 'Einheit der 100'),
        proteinG: d(number.nullable(), 'Protein in grams', 'Eiweiß in Gramm'),
        carbsG: d(number.nullable(), 'Carbohydrates in grams', 'Kohlenhydrate in Gramm'),
        fatG: d(number.nullable(), 'Fat in grams', 'Fett in Gramm'),
        isEstimate: d(yes, 'Estimated by AI', 'Von einer KI geschätzt'),
      })
      .nullable(),
    'Nutrition per 100 grams or milliliters',
    'Nährwerte je 100 Gramm oder Milliliter',
  ),
  staple: d(
    z
      .object({
        quantity: d(
          number.nullable(),
          'Buy more below this, null when it is gone',
          'Darunter nachkaufen, null erst wenn es leer ist',
        ),
        unit,
      })
      .nullable(),
    'Always wanted at home, otherwise null',
    'Soll immer da sein, sonst null',
  ),
  barcodes: d(z.array(text), 'Numbers of known packages', 'Nummern bekannter Packungen'),
  updatedAt,
});
