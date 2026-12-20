import type { Entities, Row } from '@kirja/contracts';
import { normalize } from '../text';

export type Facet = Row<Entities['categories']>['facet'];
export const facets: readonly Facet[] = [
  'course',
  'flavor',
  'type',
  'cuisine',
  'occasion',
  'custom',
];

export interface BuiltInCategory {
  id: string;
  key: string;
  facet: Facet;
  names: { de: string; en: string };
  sortOrder: number;
}

const values: [Facet, [key: string, de: string, en: string][]][] = [
  [
    'course',
    [
      ['breakfast', 'Frühstück', 'Breakfast'],
      ['starter', 'Vorspeise', 'Starter'],
      ['main', 'Hauptgericht', 'Main'],
      ['side', 'Beilage', 'Side'],
      ['dessert', 'Nachtisch', 'Dessert'],
      ['snack', 'Snack', 'Snack'],
      ['drink', 'Getränk', 'Drink'],
      ['sauce', 'Soße und Dip', 'Sauce and dip'],
    ],
  ],
  [
    'flavor',
    [
      ['savory', 'Herzhaft', 'Savory'],
      ['sweet', 'Süß', 'Sweet'],
    ],
  ],
  [
    'type',
    [
      ['baking', 'Backen', 'Baking'],
      ['soup', 'Suppe', 'Soup'],
      ['salad', 'Salat', 'Salad'],
      ['pasta', 'Pasta', 'Pasta'],
      ['bowl', 'Bowl', 'Bowl'],
      ['stew', 'Eintopf', 'Stew'],
    ],
  ],
  [
    'cuisine',
    [
      ['german', 'Deutsch', 'German'],
      ['italian', 'Italienisch', 'Italian'],
      ['finnish', 'Finnisch', 'Finnish'],
      ['indian', 'Indisch', 'Indian'],
      ['asian', 'Asiatisch', 'Asian'],
      ['mexican', 'Mexikanisch', 'Mexican'],
      ['middle_eastern', 'Orientalisch', 'Middle Eastern'],
      ['french', 'Französisch', 'French'],
      ['spanish', 'Spanisch', 'Spanish'],
      ['portuguese', 'Portugiesisch', 'Portuguese'],
      ['greek', 'Griechisch', 'Greek'],
      ['turkish', 'Türkisch', 'Turkish'],
      ['african', 'Afrikanisch', 'African'],
      ['american', 'Amerikanisch', 'American'],
      ['latin_american', 'Lateinamerikanisch', 'Latin American'],
      ['british', 'Britisch', 'British'],
      ['nordic', 'Nordisch', 'Nordic'],
      ['eastern_european', 'Osteuropäisch', 'Eastern European'],
      ['alpine', 'Alpenküche', 'Alpine'],
      ['caribbean', 'Karibisch', 'Caribbean'],
    ],
  ],
  [
    'occasion',
    [
      ['weeknight', 'Alltag', 'Weeknight'],
      ['meal_prep', 'Meal Prep', 'Meal prep'],
      ['guests', 'Gäste', 'Guests'],
      ['holiday', 'Feiertag', 'Holiday'],
    ],
  ],
];

/** Ids are fixed, so that categories stay the same on every server and in every export. */
export const builtInCategories: readonly BuiltInCategory[] = values.flatMap(([facet, list], f) =>
  list.map(([key, de, en], i) => ({
    id: `01900000-0000-7000-8000-0000000${String(f + 1)}${String(i).padStart(4, '0')}`,
    key,
    facet,
    names: { de, en },
    sortOrder: i,
  })),
);

const keywords: [key: string, pattern: RegExp][] = [
  [
    'drink',
    /\b(\w*tee|saft|smoothie|limonade|lemonade|punsch|punch|\w*cocktail|lassi|chai|gluehwein|iced tea|shake)\b/,
  ],
  [
    'breakfast',
    /\b(porridge|muesli|granola|pancakes?|pfannkuchen|ruehrei|scrambled eggs|omelette?|shakshuka|fruehstueck\w*|breakfast)\b/,
  ],
  [
    'sauce',
    /\b(\w*sosse|\w*sauce|dip|pesto|chutney|salsa|hummus|guacamole|dressing|raita|aioli|mayonnaise|tzatziki)$/,
  ],
  [
    'dessert',
    /(kuchen|torte|cake|pudding|eis\b|ice cream|mousse|tiramisu|crumble|streusel|kekse|plaetzchen|cookies?|brownies?|creme\b|gruetze|strudel|parfait|pie\b|tarte?\b|schnecken|buns\b|pulla|korvapuusti|waffeln|waffles)/,
  ],
  [
    'side',
    /(knoedel|kloesse|spaetzle|bratkartoffeln|puerree?|mash|beilage|rotkohl|reis$|rice$|kartoffelsalat|coleslaw|dumplings)/,
  ],
  ['starter', /(carpaccio|bruschetta|vorspeise|ceviche|starter|antipasti)/],
  ['snack', /(snack|chips|crackers?|riegel|popcorn|brezeln?|pretzels?)/],
];
const savoryHints =
  /(zwiebel|knoblauch|pfeffer|bruehe|onion|garlic|pepper|stock|broth|fleisch|speck|wurst|senf|sojas|meat|bacon|mustard|fisch|fish)/;
const sweetHints =
  /(zucker|honig|schokolade|sirup|vanille|sugar|honey|chocolate|syrup|vanilla|puderzucker|konfituere|jam)/;

/** A first guess for flavor and course, for people who do not use AI. */
export function suggestCategories(title: string, ingredientNames: readonly string[]): string[] {
  const name = normalize(title);
  const course = keywords.find(([, pattern]) => pattern.test(name))?.[0];
  const all = ingredientNames.map(normalize);
  const savory = all.filter((text) => savoryHints.test(text)).length;
  const sweet = all.filter((text) => sweetHints.test(text)).length;
  const isSweet = course === 'dessert' ? savory === 0 : sweet > savory && sweet > 0;
  if (!course && savory + sweet === 0) return [];
  const flavor = isSweet ? 'sweet' : course === 'drink' ? null : 'savory';
  // "Zwiebelkuchen" and "Käsekuchen" both are cakes, the ingredients tell them apart.
  const meal =
    course === 'dessert' && !isSweet ? 'main' : (course ?? (isSweet ? 'dessert' : 'main'));
  return [meal, ...(flavor ? [flavor] : [])];
}
