import type { DietTag, Pan } from '@kirja/contracts';

type Both<T> = { de: T; en: T };

export interface DemoRecipe {
  library: 'personal' | 'baking' | 'household';
  title: Both<string>;
  description?: Both<string>;
  categories: string[];
  tags: string[];
  /** Where the recipe comes from. */
  source?: Both<string>;
  difficulty: 'easy' | 'medium' | 'hard';
  /** prep, active, passive, total in minutes */
  times: [number, number, number, number];
  servings: number;
  yieldText?: Both<string>;
  pan?: Pan;
  /** One ingredient per line. Lines in both languages belong together. */
  ingredients: Both<string>;
  steps: Both<string[]>;
  notes?: Both<string>;
}

export interface DemoVariant {
  name: Both<string>;
  dietTags: DietTag[];
  excluded: string[];
  /** Ingredient name in German, then the new line in both languages. Null leaves it out. */
  changes: [name: string, line: Both<string> | null][];
}

export const buns: DemoRecipe = {
  library: 'baking',
  title: { de: 'Korvapuusti', en: 'Korvapuusti' },
  description: {
    de: 'Finnische Zimtschnecken mit viel Kardamom.',
    en: 'Finnish cinnamon buns with plenty of cardamom.',
  },
  categories: ['baking', 'sweet', 'snack', 'finnish'],
  tags: [],
  difficulty: 'medium',
  times: [40, 20, 70, 130],
  servings: 12,
  yieldText: { de: 'Stück', en: 'pieces' },
  ingredients: {
    de: `Teig:
250 ml Milch, lauwarm
21 g Hefe
1 TL Kardamom, gemahlen
80 g Zucker
1 Prise Salz
500 g Weizenmehl
75 g Butter, weich
Füllung:
60 g Butter, weich
50 g Zucker
1 EL Zimt
Zum Bestreichen:
1 Ei
2 EL Hagelzucker`,
    en: `Dough:
250 ml milk, lukewarm
21 g yeast
1 tsp cardamom, ground
80 g sugar
1 pinch salt
500 g wheat flour
75 g butter, soft
Filling:
60 g butter, soft
50 g sugar
1 tbsp cinnamon
For brushing:
1 egg
2 tbsp pearl sugar`,
  },
  steps: {
    de: [
      'Hefe in der Milch auflösen. Kardamom, Zucker und Salz einrühren.',
      'Mehl nach und nach zugeben, dann die Butter. 10 Minuten kneten, bis der Teig glatt ist.',
      'Zugedeckt an einem warmen Ort 45 bis 60 Minuten gehen lassen.',
      'Teig zu einem Rechteck von etwa 60 x 40 cm ausrollen. Mit Butter bestreichen, Zucker und Zimt darüber streuen und aufrollen.',
      'Schräg in 12 Stücke schneiden. Jedes Stück in der Mitte mit dem Daumen kräftig eindrücken.',
      'Auf dem Blech 20 Minuten ruhen lassen. Den Ofen auf 225 °C Ober-/Unterhitze vorheizen.',
      'Mit verquirltem Ei bestreichen, mit Hagelzucker bestreuen und 10 bis 12 Minuten goldbraun backen.',
    ],
    en: [
      'Dissolve the yeast in the milk. Stir in cardamom, sugar and salt.',
      'Add the flour bit by bit, then the butter. Knead for 10 minutes until the dough is smooth.',
      'Cover and let rise in a warm place for 45 to 60 minutes.',
      'Roll the dough out to a rectangle of about 60 x 40 cm. Spread with butter, sprinkle with sugar and cinnamon and roll it up.',
      'Cut into 12 pieces at an angle. Press your thumb firmly into the middle of each one.',
      'Let them rest on the tray for 20 minutes. Heat the oven to 225 °C conventional.',
      'Brush with beaten egg, sprinkle with pearl sugar and bake for 10 to 12 minutes until golden.',
    ],
  },
  notes: {
    de: 'Schmecken am selben Tag am besten. Eingefroren und kurz aufgebacken fast genauso gut.',
    en: 'Best on the same day. Frozen and briefly reheated they are almost as good.',
  },
};

export const bunVariants: DemoVariant[] = [
  {
    name: { de: 'Vegan', en: 'Vegan' },
    dietTags: ['vegan'],
    excluded: [],
    changes: [
      ['Milch', { de: '250 ml Haferdrink, lauwarm', en: '250 ml oat drink, lukewarm' }],
      ['Butter', { de: '80 g Margarine, weich', en: '80 g margarine, soft' }],
      ['Ei', { de: '2 EL Haferdrink', en: '2 tbsp oat drink' }],
    ],
  },
  {
    name: { de: 'Glutenfrei', en: 'Gluten-free' },
    dietTags: ['gluten_free'],
    excluded: [],
    changes: [
      ['Weizenmehl', { de: '500 g glutenfreie Mehlmischung', en: '500 g gluten-free flour blend' }],
    ],
  },
  {
    name: { de: 'Ohne Kardamom', en: 'Without cardamom' },
    dietTags: [],
    excluded: ['Kardamom'],
    changes: [['Kardamom', null]],
  },
];

export const otherRecipes: DemoRecipe[] = [
  {
    library: 'personal',
    title: { de: 'Zitronenpasta mit Erbsen', en: 'Lemon pasta with peas' },
    categories: ['main', 'savory', 'pasta', 'weeknight', 'italian'],
    tags: [],
    difficulty: 'easy',
    times: [5, 15, 0, 20],
    servings: 2,
    ingredients: {
      de: `250 g Spaghetti
200 g Erbsen, tiefgekühlt
1 Zitrone
40 g Parmesan, frisch gerieben
2 EL Olivenöl
1 Zehe Knoblauch, fein gehackt
Pfeffer`,
      en: `250 g spaghetti
200 g peas, frozen
1 lemon
40 g parmesan, freshly grated
2 tbsp olive oil
1 clove garlic, finely chopped
pepper`,
    },
    steps: {
      de: [
        'Spaghetti in reichlich Salzwasser 9 Minuten kochen. In den letzten 3 Minuten die Erbsen mitkochen.',
        'Inzwischen den Knoblauch im Olivenöl 2 Minuten sanft anbraten. Schale und Saft der Zitrone dazugeben.',
        'Eine Tasse Kochwasser aufheben, den Rest abgießen. Alles mit dem Parmesan und etwas Kochwasser schwenken, bis die Soße cremig ist.',
        'Mit viel Pfeffer servieren.',
      ],
      en: [
        'Cook the spaghetti in plenty of salted water for 9 minutes. Add the peas for the last 3 minutes.',
        'Meanwhile gently fry the garlic in the olive oil for 2 minutes. Add zest and juice of the lemon.',
        'Keep a cup of the cooking water and drain the rest. Toss everything with the parmesan and some of the water until the sauce is creamy.',
        'Serve with plenty of pepper.',
      ],
    },
  },
  {
    library: 'personal',
    title: { de: 'Kichererbsen-Curry mit Reis', en: 'Chickpea curry with rice' },
    categories: ['main', 'savory', 'indian', 'weeknight', 'meal_prep'],
    tags: ['vegan'],
    difficulty: 'easy',
    times: [15, 15, 25, 45],
    servings: 4,
    ingredients: {
      de: `300 g Basmatireis
Curry:
1 Zwiebel, gewürfelt
3 Zehen Knoblauch, fein gehackt
1 Stück Ingwer, gerieben
2 EL Rapsöl
2 EL Currypulver
1 Dose Tomaten
1 Dose Kokosmilch
2 Dosen Kichererbsen, abgetropft
200 g Spinat
1 Limette`,
      en: `300 g basmati rice
Curry:
1 onion, diced
3 cloves garlic, finely chopped
1 piece ginger, grated
2 tbsp rapeseed oil
2 tbsp curry powder
1 can tomatoes
1 can coconut milk
2 cans chickpeas, drained
200 g spinach
1 lime`,
    },
    steps: {
      de: [
        'Reis waschen, mit 450 ml Wasser aufkochen und zugedeckt 12 Minuten bei kleiner Hitze quellen lassen. 10 Minuten ruhen lassen.',
        'Zwiebel im Öl 6 Minuten anschwitzen. Knoblauch, Ingwer und Currypulver 1 Minute mitrösten.',
        'Tomaten und Kokosmilch zugeben und 15 Minuten köcheln lassen.',
        'Kichererbsen unterrühren und 5 Minuten erhitzen. Den Spinat kurz zusammenfallen lassen.',
        'Mit Saft der Limette abschmecken und mit dem Reis servieren.',
      ],
      en: [
        'Wash the rice, bring to a boil with 450 ml of water and steam with a lid on for 12 minutes over low heat. Let rest for 10 minutes.',
        'Sweat the onion in the oil for 6 minutes. Toast garlic, ginger and curry powder with it for 1 minute.',
        'Add tomatoes and coconut milk and simmer for 15 minutes.',
        'Stir in the chickpeas and heat for 5 minutes. Let the spinach wilt briefly.',
        'Season with juice of the lime and serve with the rice.',
      ],
    },
  },
  {
    library: 'household',
    title: { de: 'Rote Linsensuppe', en: 'Red lentil soup' },
    source: { de: 'Kochkurs', en: 'Cooking class' },
    categories: ['main', 'starter', 'savory', 'soup', 'turkish'],
    tags: ['vegan'],
    difficulty: 'easy',
    times: [10, 10, 20, 40],
    servings: 4,
    ingredients: {
      de: `1 Zwiebel, gewürfelt
1 Karotte, gewürfelt
2 EL Olivenöl
1 EL Tomatenmark
1 TL Kreuzkümmel
250 g rote Linsen
1,2 l Gemüsebrühe
1 Zitrone
1 TL Pul Biber (optional)`,
      en: `1 onion, diced
1 carrot, diced
2 tbsp olive oil
1 tbsp tomato paste
1 tsp cumin
250 g red lentils
1.2 l vegetable stock
1 lemon
1 tsp pul biber (optional)`,
    },
    steps: {
      de: [
        'Zwiebel und Karotte im Olivenöl 5 Minuten anbraten. Tomatenmark und Kreuzkümmel 1 Minute mitrösten.',
        'Linsen und Gemüsebrühe zugeben, aufkochen und 20 Minuten köcheln lassen.',
        'Fein pürieren und mit Saft der Zitrone abschmecken. Mit Pul Biber bestreuen.',
      ],
      en: [
        'Fry onion and carrot in the olive oil for 5 minutes. Toast tomato paste and cumin with them for 1 minute.',
        'Add lentils and vegetable stock, bring to a boil and simmer for 20 minutes.',
        'Blend until smooth and season with juice of the lemon. Sprinkle with pul biber.',
      ],
    },
  },
  {
    library: 'personal',
    title: { de: 'Fattoush', en: 'Fattoush' },
    categories: ['side', 'savory', 'salad', 'middle_eastern', 'guests'],
    tags: [],
    difficulty: 'easy',
    times: [20, 5, 0, 25],
    servings: 4,
    ingredients: {
      de: `2 Fladenbrote
1 Gurke, gewürfelt
4 Tomaten, gewürfelt
6 Radieschen, in Scheiben
1 Bund Petersilie, gehackt
1/2 Bund Minze, gehackt
5 EL Olivenöl
2 EL Granatapfelsirup
1 Zitrone
2 TL Sumach`,
      en: `2 flatbreads
1 cucumber, diced
4 tomatoes, diced
6 radishes, sliced
1 bunch parsley, chopped
1/2 bunch mint, chopped
5 tbsp olive oil
2 tbsp pomegranate molasses
1 lemon
2 tsp sumac`,
    },
    steps: {
      de: [
        'Den Ofen auf 200 °C Umluft vorheizen. Fladenbrot in Stücke reißen, mit 2 EL Olivenöl mischen und 8 Minuten knusprig rösten.',
        'Gurke, Tomaten, Radieschen und Kräuter mischen.',
        'Restliches Olivenöl mit Granatapfelsirup, Saft der Zitrone und Sumach verrühren.',
        'Kurz vor dem Essen alles mit dem Brot vermengen.',
      ],
      en: [
        'Heat the oven to 200 °C fan. Tear the flatbread into pieces, mix with 2 tbsp olive oil and toast for 8 minutes until crisp.',
        'Mix cucumber, tomatoes, radishes and herbs.',
        'Whisk the remaining olive oil with pomegranate molasses, juice of the lemon and sumac.',
        'Toss everything with the bread just before eating.',
      ],
    },
  },
  {
    library: 'baking',
    title: { de: 'Dinkelbrot über Nacht', en: 'Overnight spelt bread' },
    source: { de: 'Oma', en: 'Grandma' },
    categories: ['baking', 'breakfast', 'savory', 'german'],
    tags: [],
    difficulty: 'medium',
    times: [15, 10, 660, 735],
    servings: 1,
    yieldText: { de: 'Brot', en: 'loaf' },
    ingredients: {
      de: `500 g Dinkelmehl Type 630
150 g Dinkelvollkornmehl
430 ml Wasser, kalt
3 g Hefe
13 g Salz
1 EL Honig`,
      en: `500 g white spelt flour
150 g wholemeal spelt flour
430 ml water, cold
3 g yeast
13 g salt
1 tbsp honey`,
    },
    steps: {
      de: [
        'Alle Zutaten 5 Minuten verrühren, bis kein trockenes Mehl mehr da ist.',
        'Zugedeckt über Nacht im Kühlschrank gehen lassen.',
        'Auf der bemehlten Arbeitsfläche zu einem Laib formen und 60 Minuten ruhen lassen.',
        'Einen Topf mit Deckel im Ofen auf 250 °C Ober-/Unterhitze vorheizen.',
        'Brot im Topf 30 Minuten mit Deckel backen. Deckel abnehmen und bei 220 °C weitere 15 bis 20 Minuten backen.',
      ],
      en: [
        'Stir all ingredients for 5 minutes until there is no dry flour left.',
        'Cover and let rise overnight in the fridge.',
        'Shape into a loaf on a floured surface and let rest for 60 minutes.',
        'Heat a pot with its lid in the oven to 250 °C conventional.',
        'Bake the bread in the pot for 30 minutes with the lid on. Take off the lid and bake at 220 °C for another 15 to 20 minutes.',
      ],
    },
  },
  {
    library: 'household',
    title: { de: 'Ofengemüse mit Feta', en: 'Sheet pan vegetables with feta' },
    categories: ['main', 'savory', 'greek', 'weeknight'],
    tags: ['Blech'],
    difficulty: 'easy',
    times: [15, 5, 35, 55],
    servings: 3,
    ingredients: {
      de: `600 g Kartoffeln, in Spalten
2 Paprika, in Streifen
1 Zucchini, in Scheiben
2 rote Zwiebeln, in Spalten
4 EL Olivenöl
2 TL Oregano
200 g Feta`,
      en: `600 g potatoes, in wedges
2 bell peppers, in strips
1 zucchini, sliced
2 red onions, in wedges
4 tbsp olive oil
2 tsp oregano
200 g feta`,
    },
    steps: {
      de: [
        'Den Ofen auf 200 °C Umluft vorheizen. Kartoffeln mit der Hälfte des Olivenöls auf dem Blech verteilen und 15 Minuten backen.',
        'Paprika, Zucchini und Zwiebeln mit Oregano und dem restlichen Öl mischen und dazugeben. 15 Minuten backen.',
        'Feta darüber bröseln und weitere 5 Minuten backen.',
      ],
      en: [
        'Heat the oven to 200 °C fan. Spread the potatoes on the tray with half of the olive oil and bake for 15 minutes.',
        'Mix bell peppers, zucchini and onions with oregano and the remaining oil and add them. Bake for 15 minutes.',
        'Crumble the feta on top and bake for another 5 minutes.',
      ],
    },
  },
  {
    library: 'baking',
    title: { de: 'Apfel-Crumble', en: 'Apple crumble' },
    source: { de: 'Oma', en: 'Grandma' },
    categories: ['dessert', 'sweet', 'baking', 'british', 'guests'],
    tags: [],
    difficulty: 'easy',
    times: [20, 0, 35, 55],
    servings: 6,
    pan: { shape: 'round', diameterCm: 26 },
    ingredients: {
      de: `1 kg Äpfel, in Stücken
1 Zitrone
1 TL Zimt
150 g Weizenmehl
100 g Haferflocken
100 g brauner Zucker
125 g Butter, kalt`,
      en: `1 kg apples, in chunks
1 lemon
1 tsp cinnamon
150 g wheat flour
100 g rolled oats
100 g brown sugar
125 g butter, cold`,
    },
    steps: {
      de: [
        'Den Ofen auf 180 °C Ober-/Unterhitze vorheizen. Äpfel mit Saft der Zitrone und Zimt in der Form mischen.',
        'Mehl, Haferflocken, Zucker und Butter mit den Fingern zu Streuseln reiben und darüber verteilen.',
        '35 bis 40 Minuten backen, bis die Streusel goldbraun sind. 10 Minuten abkühlen lassen.',
      ],
      en: [
        'Heat the oven to 180 °C conventional. Mix the apples with juice of the lemon and cinnamon in the pan.',
        'Rub flour, oats, sugar and butter into crumbs with your fingers and spread them on top.',
        'Bake for 35 to 40 minutes until the crumble is golden. Let cool for 10 minutes.',
      ],
    },
    notes: {
      de: 'Dazu passt Vanilleeis.',
      en: 'Good with vanilla ice cream.',
    },
  },
];
