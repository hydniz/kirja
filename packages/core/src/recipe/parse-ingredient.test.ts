import { describe, expect, it } from 'vitest';
import {
  ingredientToText,
  parseAmount,
  parseIngredient,
  parseIngredientText,
  updateIngredient,
  UNSURE,
  type ParsedIngredient,
} from './parse-ingredient';

type Q = number | [number, number] | null;
type Case = [
  line: string,
  quantity: Q,
  unit: string | null,
  name: string,
  rest?: Partial<Pick<ParsedIngredient, 'preparation' | 'optional' | 'note'>>,
];

const german: Case[] = [
  ['200 g Feta, zerbröselt', 200, 'g', 'Feta', { preparation: 'zerbröselt' }],
  ['1–2 EL Olivenöl', [1, 2], 'tbsp', 'Olivenöl'],
  ['1-2 EL Olivenöl', [1, 2], 'tbsp', 'Olivenöl'],
  ['1 bis 2 EL Olivenöl', [1, 2], 'tbsp', 'Olivenöl'],
  ['½ Bund Petersilie', 0.5, 'bunch', 'Petersilie'],
  ['1 Prise Salz', 1, 'pinch', 'Salz'],
  ['Salz und Pfeffer nach Geschmack', null, null, 'Salz und Pfeffer', { note: 'nach geschmack' }],
  ['Salz', null, null, 'Salz'],
  ['1 Dose (400 g) Tomaten', 1, 'can', 'Tomaten', { note: '400 g' }],
  ['2 Dosen Kichererbsen (à 400 g)', 2, 'can', 'Kichererbsen', { note: 'à 400 g' }],
  ['250ml Milch', 250, 'ml', 'Milch'],
  ['0,5 l Gemüsebrühe', 0.5, 'l', 'Gemüsebrühe'],
  ['1.500 g Kartoffeln', 1500, 'g', 'Kartoffeln'],
  ['1,5 kg Kartoffeln, festkochend', 1.5, 'kg', 'Kartoffeln', { preparation: 'festkochend' }],
  ['3 Eier', 3, null, 'Eier'],
  ['1 Ei (Größe M)', 1, null, 'Ei', { preparation: 'Größe M' }],
  ['2 Zehen Knoblauch', 2, 'clove', 'Knoblauch'],
  ['2 Knoblauchzehen, fein gehackt', 2, null, 'Knoblauchzehen', { preparation: 'fein gehackt' }],
  ['1 Würfel Hefe', 1, 'cube', 'Hefe'],
  ['1 Pck. Backpulver', 1, 'pack', 'Backpulver'],
  ['1 Päckchen Vanillezucker', 1, 'pack', 'Vanillezucker'],
  ['2 Msp. Zimt', 2, 'knife_tip', 'Zimt'],
  ['1 TL Kardamom, gemahlen', 1, 'tsp', 'Kardamom', { preparation: 'gemahlen' }],
  ['1 1/2 TL Salz', 1.5, 'tsp', 'Salz'],
  ['1½ TL Salz', 1.5, 'tsp', 'Salz'],
  ['1 ½ TL Salz', 1.5, 'tsp', 'Salz'],
  ['3/4 l Wasser', 0.75, 'l', 'Wasser'],
  ['1 Becher Sahne', 1, 'tub', 'Sahne'],
  ['4 Scheiben Toastbrot', 4, 'slice', 'Toastbrot'],
  ['5 Stück Sternanis', 5, 'piece', 'Sternanis'],
  ['etwas Mehl für die Arbeitsfläche', null, null, 'Mehl für die Arbeitsfläche', { note: 'etwas' }],
  ['ca. 500 g Spargel', 500, 'g', 'Spargel', { note: 'ca.' }],
  ['etwa 200 ml Wasser', 200, 'ml', 'Wasser', { note: 'ca.' }],
  ['1 Bund Koriander (optional)', 1, 'bunch', 'Koriander', { optional: true }],
  ['Petersilie, optional', null, null, 'Petersilie', { optional: true }],
  ['eine Zwiebel', 1, null, 'Zwiebel'],
  ['eine halbe Zitrone', 0.5, null, 'Zitrone'],
  ['zwei Karotten', 2, null, 'Karotten'],
  ['ein EL Honig', 1, 'tbsp', 'Honig'],
  ['2 gehäufte EL Speisestärke', 2, 'tbsp', 'Speisestärke', { note: 'gehäufte' }],
  ['1 gestr. TL Natron', 1, 'tsp', 'Natron', { note: 'gestr.' }],
  ['2 große Zwiebeln', 2, null, 'große Zwiebeln'],
  ['2 Stangen Lauch', 2, 'stalk', 'Lauch'],
  ['3 Zweige Thymian', 3, 'sprig', 'Thymian'],
  ['6 Blatt Gelatine', 6, 'leaf', 'Gelatine'],
  ['1 Kopf Blumenkohl', 1, 'head', 'Blumenkohl'],
  ['1 Handvoll Rucola', 1, 'handful', 'Rucola'],
  ['1 Spritzer Zitronensaft', 1, 'dash', 'Zitronensaft'],
  ['1 Schuss Weißwein', 1, 'dash', 'Weißwein'],
  ['1 Glas Gewürzgurken', 1, 'jar', 'Gewürzgurken'],
  ['1 Flasche Bier', 1, 'bottle', 'Bier'],
  ['3 cm Ingwer, gerieben', 3, 'cm', 'Ingwer', { preparation: 'gerieben' }],
  ['Mehl 250 g', 250, 'g', 'Mehl'],
  ['Butter: 100 g', 100, 'g', 'Butter'],
  ['Eier, 3', 3, null, 'Eier'],
  ['- 100 g Zucker', 100, 'g', 'Zucker'],
  ['• 100 g Zucker', 100, 'g', 'Zucker'],
  ['2 x 400 g Tomaten', 800, 'g', 'Tomaten'],
  ['500 g Mehl (Type 550)', 500, 'g', 'Mehl', { note: 'Type 550' }],
  ['2 Esslöffel Senf', 2, 'tbsp', 'Senf'],
  ['1 Teelöffel Kümmel', 1, 'tsp', 'Kümmel'],
  ['125 Gramm weiche Butter', 125, 'g', 'weiche Butter'],
  ['1 Liter Milch', 1, 'l', 'Milch'],
  ['1 cup Mehl', 1, 'cup', 'Mehl'],
  ['10 Tropfen Bittermandelaroma', 10, 'drop', 'Bittermandelaroma'],
];

const english: Case[] = [
  ['2 cups flour, sifted', 2, 'cup', 'flour', { preparation: 'sifted' }],
  ['3 large eggs', 3, null, 'large eggs'],
  ['1 1/2 cups milk', 1.5, 'cup', 'milk'],
  ['½ tsp salt', 0.5, 'tsp', 'salt'],
  ['1 T sugar', 1, 'tbsp', 'sugar'],
  ['1 t sugar', 1, 'tsp', 'sugar'],
  ['2 tablespoons olive oil', 2, 'tbsp', 'olive oil'],
  ['2 tbsp. olive oil', 2, 'tbsp', 'olive oil'],
  ['1 (14 oz) can tomatoes', 1, 'can', 'tomatoes', { note: '14 oz' }],
  [
    '2 (400 g) cans chickpeas, drained',
    2,
    'can',
    'chickpeas',
    { preparation: 'drained', note: '400 g' },
  ],
  ['8 fl oz cream', 8, 'fl_oz', 'cream'],
  ['1 lb ground beef', 1, 'lb', 'ground beef'],
  ['1.5 lbs chicken thighs', 1.5, 'lb', 'chicken thighs'],
  ['4 oz dark chocolate, chopped', 4, 'oz', 'dark chocolate', { preparation: 'chopped' }],
  ['3 cloves garlic, minced', 3, 'clove', 'garlic', { preparation: 'minced' }],
  ['3 cloves of garlic', 3, 'clove', 'garlic'],
  ['a pinch of salt', 1, 'pinch', 'salt'],
  ['a handful of basil leaves', 1, 'handful', 'basil leaves'],
  ['half a lemon', 0.5, null, 'lemon'],
  ['half a dozen eggs', 6, null, 'eggs'],
  ['two onions', 2, null, 'onions'],
  ['an onion', 1, null, 'onion'],
  ['salt and pepper to taste', null, null, 'salt and pepper', { note: 'to taste' }],
  ['2-3 sprigs thyme', [2, 3], 'sprig', 'thyme'],
  ['2 to 3 carrots', [2, 3], null, 'carrots'],
  ['1,500 g potatoes', 1500, 'g', 'potatoes'],
  ['0.5 l water', 0.5, 'l', 'water'],
  ['100g butter', 100, 'g', 'butter'],
  ['about 200 g spinach', 200, 'g', 'spinach', { note: 'about' }],
  ['1 heaping tsp baking powder', 1, 'tsp', 'baking powder', { note: 'heaping' }],
  ['1 bunch parsley (optional)', 1, 'bunch', 'parsley', { optional: true }],
  ['chili flakes, if desired', null, null, 'chili flakes', { optional: true }],
  ['2 sticks cinnamon', 2, 'stalk', 'cinnamon'],
  ['1 head cauliflower', 1, 'head', 'cauliflower'],
  ['4 slices bread', 4, 'slice', 'bread'],
  ['1 tin coconut milk', 1, 'can', 'coconut milk'],
  ['1 packet dry yeast', 1, 'pack', 'dry yeast'],
  ['1 quart chicken stock', 1, 'quart', 'chicken stock'],
  ['2 pints strawberries', 2, 'pint', 'strawberries'],
  ['some olive oil', null, null, 'olive oil', { note: 'some' }],
  ['1 dash hot sauce', 1, 'dash', 'hot sauce'],
  ['¾ cup sugar', 0.75, 'cup', 'sugar'],
  ['flour', null, null, 'flour'],
  ['2 bay leaves', 2, null, 'bay leaves'],
  ['1 red onion, thinly sliced', 1, null, 'red onion', { preparation: 'thinly sliced' }],
];

describe.each([
  ['de', german],
  ['en', english],
] as const)('parse %s', (language, cases) => {
  it.each(cases)('%s', (line, quantity, unit, name, rest = {}) => {
    const { confidence, ...parsed } = parseIngredient(line, language);
    expect(parsed).toEqual({
      quantity: Array.isArray(quantity) ? { min: quantity[0], max: quantity[1] } : quantity,
      unit,
      name,
      preparation: null,
      optional: false,
      note: null,
      ...rest,
    });
    expect(confidence).toBeGreaterThanOrEqual(UNSURE);
  });

  it('reads its own output the same way', () => {
    for (const [line] of cases) {
      const { confidence: _, ...first } = parseIngredient(line, language);
      const text = ingredientToText({ ...first, displayName: first.name }, language);
      const { quantity, unit, name, optional } = parseIngredient(text, language);
      expect({ line, quantity, unit, name, optional }).toEqual({
        line,
        quantity: first.quantity,
        unit: first.unit,
        name: first.name,
        optional: first.optional,
      });
    }
  });
});

it.each([
  ['Zutaten 3 4 5 gemischt 7 irgendwas', 'de'],
  ['200 g Mehl und 100 g Zucker', 'de'],
  ['Für die Soße alles zusammen in einem großen Topf langsam erwärmen', 'de'],
])('marks unclear lines: %s', (line, language) => {
  expect(parseIngredient(line, language).confidence).toBeLessThan(UNSURE);
});

describe('edited ingredients', () => {
  const newId = () => 'new';
  const line = (text: string) => ({
    ...updateIngredient(null, text, 'de', newId),
    id: 'line',
    ingredientId: 'catalog',
  });

  it('does not touch a line that says the same', () => {
    const butter = line('75 g Butter, weich');
    expect(updateIngredient(butter, '75 g Butter, weich', 'de', newId)).toBe(butter);
  });

  it.each([
    ['another amount', '100 g Butter', 'line', 'catalog'],
    ['another thing', '75 g Margarine', 'line', null],
  ])('keeps what still fits with %s', (_, text, id, ingredientId) => {
    expect(updateIngredient(line('75 g Butter'), text, 'de', newId)).toMatchObject({
      id,
      ingredientId,
    });
  });

  it('gives new lines an id', () => {
    expect(updateIngredient(null, '2 EL Zucker', 'de', newId)).toMatchObject({
      id: 'new',
      ingredientId: null,
      quantity: 2,
      unit: 'tbsp',
      displayName: 'Zucker',
    });
  });
});

describe('groups', () => {
  it('splits at headings', () => {
    const text = 'Teig:\n500 g Mehl\n250 ml Milch\n\nFür die Füllung\n100 g Butter\n# Glasur\n1 Ei';
    const groups = parseIngredientText(text, 'de');
    expect(groups.map((group) => [group.name, group.items.length])).toEqual([
      ['Teig', 2],
      ['Für die Füllung', 1],
      ['Glasur', 1],
    ]);
  });
});

describe('amounts without an ingredient', () => {
  it.each([
    ['500 g', 500, 'g'],
    ['500g', 500, 'g'],
    ['1,5 l', 1.5, 'l'],
    ['½ TL', 0.5, 'tsp'],
    ['3 Zehen', 3, 'clove'],
    ['2 cm', 2, 'cm'],
    ['2', 2, null],
  ])('reads %s', (text, quantity, unit) => {
    expect(parseAmount(text, 'de')).toEqual({ quantity, unit });
  });

  it.each(['', 'viel', '250 g Reis', 'g'])('refuses "%s"', (text) => {
    expect(parseAmount(text, 'de')).toBeNull();
  });
});
