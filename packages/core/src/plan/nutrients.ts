import type { DietTag, IngredientLine } from '@kirja/contracts';
import { baseIngredients } from '../catalog/base-ingredients';
import { mentions, suitsDiet } from '../recipe/diet';
import { normalize } from '../text';
import type { Frying } from './frying';
import type { ProductCatalog } from './products';
import { eatenOf } from './totals';

/** What a plan can lack for weeks without anyone noticing. */
export const nutrients = ['omega3', 'fiber', 'iron', 'calcium'] as const;
export type Nutrient = (typeof nutrients)[number];

/**
 * key | fiber g | iron mg | calcium mg | plant omega 3 (ALA) g | omega 3 of fish (EPA, DHA) g
 * Rounded typical values per 100 g of what is eaten, uncooked, as for the energy. Zeros at the end
 * are left out. What is not listed counts as unknown, spices are too little to matter.
 */
const table = `
onion|1.7|0.2|23
red_onion|1.7|0.2|23
shallot|3.2|1.2|37
spring_onion|2.6|1.5|72
garlic|2.1|1.7|181
ginger|2|0.6|16
galangal|2|0.6|16
potato|2.1|0.8|12
sweet_potato|3|0.6|30
carrot|2.8|0.3|33
celeriac|1.8|0.7|43
celery|1.6|0.2|40
parsnip|4.9|0.6|36
parsley_root|4|0.9|39
beetroot|2.8|0.8|16
kohlrabi|3|0.5|45
leek|1.8|2.1|59|0.1
tomato|1.2|0.3|10
cherry_tomato|1.2|0.3|10
cucumber|0.5|0.3|16
bell_pepper|2.1|0.4|10
chili|1.5|1|14
zucchini|1|0.4|16|0.05
aubergine|3|0.2|9
pumpkin|1.5|0.8|21
broccoli|2.6|0.7|47|0.06
cauliflower|2|0.4|22|0.02
white_cabbage|2.5|0.5|40
red_cabbage|2.1|0.8|45
savoy_cabbage|3.1|0.4|35
pointed_cabbage|2.5|0.5|45
kale|4.1|1.6|200|0.2
brussels_sprouts|3.8|1.4|42|0.1
chinese_cabbage|1.2|0.3|77
pak_choi|1|0.8|105|0.05
spinach|2.2|2.7|99|0.14
lettuce|1.3|0.9|35|0.06
lambs_lettuce|1.8|2|35|0.1
rocket|1.6|1.5|160|0.17
mushroom|1|0.5|3
shiitake|2.5|0.4|2
asparagus|2.1|2.1|24
green_bean|2.7|1|37|0.07
okra|3.2|0.6|82
fennel|3.1|0.7|49
radish|1.6|0.3|25
daikon|1.6|0.4|27
corn_cob|2.7|0.5|2
bean_sprouts|1.8|0.9|13
avocado|6.7|0.6|12|0.11
lemon|2.8|0.6|26
lime|2.8|0.6|33
orange|2.4|0.1|40
lemon_juice|0.3|0.1|6
lime_juice|0.4|0.1|14
lemon_zest|10|0.8|134
apple|2.4|0.1|6
pear|3.1|0.2|9
banana|2.6|0.3|5
plantain|2.3|0.6|3
strawberry|2|0.4|16|0.07
raspberry|6.5|0.7|25|0.13
blueberry|2.4|0.3|6|0.06
redcurrant|4.3|1|33|0.04
cherry|2.1|0.4|13
plum|1.4|0.2|6
peach|1.5|0.3|6
apricot|2|0.4|13
grape|0.9|0.4|10
mango|1.6|0.2|11|0.05
pineapple|1.4|0.3|13
pomegranate|4|0.3|10
rhubarb|1.8|0.2|86
parsley|3.3|6|138
coriander_leaf|2.8|1.8|67
basil|1.6|3.2|177|0.3
thai_basil|1.6|3.2|177|0.3
dill|2.1|6|208
chives|2.5|1.6|92
mint|8|5|243
horseradish|3.3|0.4|56
soup_greens|2.5|0.6|45
bread|6|2|40
gingerbread|2|2|60
roll|3|1.5|30
baguette|2.7|1.3|25
breadcrumbs|4.5|2.5|60
tortilla|3|1.5|60
corn_tortilla|6|1.2|80
pita|2.5|1.5|40
naan|2.2|1.5|60
burger_bun|2.5|1.5|60
puff_pastry|1.5|0.9|15
filo|2|1.5|15
pizza_dough|2.3|1|15
ladyfinger|1|1.5|40
minced_beef|0|2.2|12|0.05
minced_mixed|0|1.5|12|0.06
minced_lamb|0|1.6|16|0.2
beef|0|2.2|8|0.03
beef_fillet|0|2.4|5|0.03
beef_shin|0|2.3|8|0.03
rabbit|0|1.6|13|0.15
steak|0|2.3|6|0.03
pork|0|0.9|7|0.03
pork_belly|0|0.5|5|0.3
pork_fillet|0|1|5
schnitzel|0|1|6
kassler|0|1|10|0.03
veal|0|0.8|10
lamb|0|1.6|10|0.2
chicken|0|0.9|11|0.1
chicken_breast|0|0.5|6
chicken_thigh|0|0.8|9|0.08
turkey|0|1|12|0.04
duck|0|2.4|11|0.3
bacon|0|0.6|6|0.15
ham|0|0.9|10|0.03
sausage|0|1|12|0.2
frankfurter|0|1|14|0.15
chorizo|0|1.6|8|0.3
corned_beef|0|2|12
gelatin|0|1.1|55
lard|0|0|0|1
salmon|0|0.3|9|0.2|2
cod|0|0.3|16|0|0.2
white_fish|0|0.3|15|0|0.25
sea_bass|0|0.3|10|0|0.6
herring|0|1.1|57|0.1|1.6
tuna|0|1|10|0|0.25
shrimp|0|0.4|60|0|0.15
mussel|0|3.9|26|0|0.45
squid|0|0.7|32|0|0.5
anchovy|0|4.6|230|0|2
dried_shrimp|0|4|500|0|0.5
milk|0|0|120|0.02
butter|0|0|24|0.3
clarified_butter|0|0|5|0.4
cream|0|0|80|0.2
sour_cream|0|0|100|0.08
schmand|0|0|90|0.15
creme_fraiche|0|0|80|0.2
yogurt|0|0|120|0.03
quark|0|0.3|90
buttermilk|0|0|115
cream_cheese|0|0.2|90|0.15
mascarpone|0|0|60|0.25
ricotta|0|0.3|200|0.08
mozzarella|0|0.2|450|0.1
feta|0|0.6|450|0.2
parmesan|0|0.8|1150|0.15
emmental|0|0.2|1000|0.25
gruyere|0|0.2|1000|0.3
cheddar|0|0.2|720|0.25
gouda|0|0.2|750|0.25
halloumi|0|0.2|750|0.2
paneer|0|0.2|480|0.2
queso_fresco|0|0.2|560|0.15
egg|0|1.8|55|0.05|0.07
egg_yolk|0|3.5|130|0.1|0.2
egg_white|0|0|7
yeast_fresh|6|3|20
vegan_butter|0|0|10|2
oat_milk|0.8|0|60
soy_milk|0.6|0.5|60|0.1
almond_milk|0.3|0|60
oat_cream|0.8|0.2|10|0.3
soy_yogurt|1|0.7|90|0.15
tofu|1|2.7|200|0.4
flour|3.5|1.2|15
spelt_flour|4|2|20
rye_flour|9|2.4|25|0.1
wholemeal_flour|11|3.4|34|0.06
gluten_free_flour|3|0.6|20
rice_flour|2.4|0.4|10
chickpea_flour|11|4.9|45|0.1
buckwheat_flour|10|4|40|0.1
teff_flour|8|7.6|180|0.1
masa_harina|7|1.5|140
pasta|3.5|1.5|22
macaroni|3.5|1.5|22
spaghetti|3.5|1.5|22
lasagna_sheets|3.5|1.5|22
egg_noodles|3.3|1.8|30
rice_noodles|1.6|0.7|18
udon|2.5|0.5|10
spaetzle|2.5|1.3|25
gnocchi|2|0.5|12
rice|1.4|0.6|10
risotto_rice|1.4|0.6|10
sushi_rice|1.4|0.6|10
short_grain_rice|1.4|0.6|10
paella_rice|1.4|0.6|10
pudding_rice|1.4|0.6|10
sticky_rice|1.4|0.6|10
rice_paper|1|0.5|10
couscous|5|1.1|24
bulgur|12|2.5|35
quinoa|7|4.6|47|0.26
polenta|4|1|4
semolina|3.9|1.2|17
pearl_barley|10|2.2|25|0.1
oats|10|4.5|50|0.1
red_lentils|11|7|50|0.1
lentils|12|7.5|60|0.1
split_peas|17|5|50|0.15
dried_chickpeas|13|5|90|0.1
dried_beans|17|6.5|120|0.3
canned_tomatoes|1|0.6|20
passata|1.3|0.8|18
tomato_paste|4|3|36
chickpeas|5.5|1.5|45|0.03
kidney_beans|6.5|1.7|35|0.15
white_beans|6|2|60|0.1
black_beans|7|1.9|35|0.1
corn|2.5|0.4|3
coconut_milk|0.5|1.6|16
coconut_oil|0
sauerkraut|2.5|0.8|40
pickle|1.2|0.4|40
caper|3|1.7|40
olive|3.2|2|70|0.06
sundried_tomato|12|9|110
applesauce|1.3|0.2|4
jam|1|0.4|15
kimchi|1.6|1|33
nori|35|12|250|0|0.5
kombu|30|10|900
vegetable_stock|0|0.1|5
chicken_stock|0|0.1|5
beef_stock|0|0.1|5
veal_stock|0|0.1|5
fish_stock|0|0.1|5
dashi|0|0.1|5
sugar|0
brown_sugar|0|0.7|80
icing_sugar|0
vanilla_sugar|0
pearl_sugar|0
jam_sugar|0
cornstarch|0.9|0.5|2
potato_starch|0.1|1|10
psyllium|80|17|180
cocoa|33|13|128
dark_chocolate|10|9|60|0.03
milk_chocolate|3|2|200|0.1
white_chocolate|0|0.2|200|0.1
chocolate_chips|6|4|40
custard_powder|1|1|20
almond|12|3.7|260
hazelnut|9.7|4.7|114|0.09
walnut|6.7|2.9|98|9
cashew|3.3|6.7|37|0.06
peanut|8.5|2.5|90
pine_nut|3.7|5.5|16|0.16
pistachio|10|3.9|105|0.26
sesame|11.8|10|780|0.38
poppy_seed|19.5|9.8|1440|0.27
sunflower_seed|8.6|5.2|78|0.06
pumpkin_seed|6|8.8|46|0.12
flaxseed|27|5.7|255|22.8
desiccated_coconut|16|3.3|26
raisin|4|1.9|50
barberry|9|4|40
date|8|1|40
dried_apricot|7.3|2.7|55
candied_peel|5|0.5|80
honey|0|0.4|6
maple_syrup|0|0.1|100
sugar_beet_syrup|0|5|70
olive_oil|0|0.5|1|0.8
vegetable_oil|0|0|0|2
sesame_oil|0|0|0|0.3
palm_oil|0|0|0|0.2
mustard|3|1.5|60|0.4
ketchup|0.8|0.4|15
mayonnaise|0|0.3|10|2
soy_sauce|0.8|1.5|30
tamari|0.8|1.5|30
kecap_manis|0.5|1|30
fish_sauce|0|0.8|43
oyster_sauce|0|0.2|32
hoisin|2.8|1|32
miso|5.4|2.5|57|0.4
gochujang|4|1.5|40|0.2
doubanjiang|5|3|80
curry_paste|5|3|60
harissa|5|3|60
tahini|9|9|430|0.4
peanut_butter|6|1.9|45
crisps|4.4|1.5|25
tortilla_chips|5|1.5|130
biscuit|2.3|1|40
frozen_peas|5.7|1.5|25|0.04
frozen_berries|3.5|0.6|20|0.08
fries|3|0.8|12
ice_cream|0.5|0.2|130|0.1
white_wine|0|0.4|8
red_wine|0|0.5|8
beer|0|0|4
orange_juice|0.2|0.2|11
apple_juice|0.2|0.1|8
pineapple_juice|0.2|0.3|13
cherry_juice|0.2|0.4|13
`;

interface Content {
  fiber: number;
  iron: number;
  calcium: number;
  plantOmega3: number;
  fishOmega3: number;
}

const readRow = (cells: readonly string[]): Content => {
  const [fiber = 0, iron = 0, calcium = 0, plantOmega3 = 0, fishOmega3 = 0] = cells.map(Number);
  return { fiber, iron, calcium, plantOmega3, fishOmega3 };
};
/** Per 100 g, by the key of the built-in catalog. */
export const nutrientTable: ReadonlyMap<string, Content> = new Map(
  table
    .trim()
    .split('\n')
    .map((line) => {
      const [key = '', ...cells] = line.split('|');
      return [key, readRow(cells)];
    }),
);

const noContent: Content = { fiber: 0, iron: 0, calcium: 0, plantOmega3: 0, fishOmega3: 0 };
const grains = ['flour', 'spelt_flour', 'pasta', 'spaghetti', 'macaroni', 'lasagna_sheets'];

/** Where the catalog puts things together that differ a lot in what is asked here. */
const exceptions: readonly [RegExp, Content][] = [
  [/leinoel|flaxseed oil|linseed oil/, { ...noContent, plantOmega3: 53 }],
  [/walnussoel|walnut oil/, { ...noContent, plantOmega3: 10 }],
  [/hanfoel|hemp oil|hempseed oil/, { ...noContent, plantOmega3: 17 }],
  [/rapsoel|rapeseed oil|canola/, { ...noContent, plantOmega3: 9 }],
  [/sonnenblumenoel|sunflower oil/, { ...noContent, plantOmega3: 0.1 }],
  [/chiasamen|chia seed/, readRow(['34', '7.7', '630', '17.8'])],
  [/makrele|mackerel/, readRow(['0', '1', '12', '0.1', '2.3'])],
  [/sardine/, readRow(['0', '2.9', '380', '0.2', '1.4'])],
  [/forelle|trout|saibling/, readRow(['0', '0.4', '15', '0.1', '0.9'])],
];
const isWholeGrain = /vollkorn|wholemeal|whole ?wheat|whole ?grain/;

/** Null when nothing is known about it. */
export function contentOfIngredient(name: string, baseKey: string | null): Content | null {
  const known = (baseKey && nutrientTable.get(baseKey)) || null;
  const text = normalize(name);
  const exception = exceptions.find(([pattern]) => pattern.test(text));
  if (exception) return exception[1];
  if (known && baseKey && grains.includes(baseKey) && isWholeGrain.test(text)) {
    return nutrientTable.get('wholemeal_flour')!;
  }
  return known;
}

/** One serving of a dish. */
export interface DishNutrients extends Content {
  kcal: number;
}

/**
 * What one serving contains. Null when too much of it is unknown: a claim about what is missing has
 * to be on firmer ground than a sum.
 */
export function nutrientsOf(
  dish: Frying & { servings: number },
  lines: readonly IngredientLine[],
  catalog: ProductCatalog,
): DishNutrients | null {
  if (dish.servings <= 0) return null;
  const parts = eatenOf(lines, 1, catalog, dish);
  const sum: DishNutrients = { ...noContent, kcal: 0 };
  let known = 0;
  let unknown = 0;
  for (const { line, product, used } of parts) {
    if (!used) {
      unknown += 1;
      continue;
    }
    sum.kcal += used.kcal;
    const content = contentOfIngredient(line.displayName, product.baseKey);
    if (!content) continue;
    known += used.kcal;
    for (const key of Object.keys(content) as (keyof Content)[]) {
      sum[key] += (content[key] * used.grams) / 100;
    }
  }
  if (sum.kcal <= 0 || known < sum.kcal * KNOWN_SHARE || unknown * 4 > parts.length) return null;
  for (const key of Object.keys(sum) as (keyof DishNutrients)[]) sum[key] /= dish.servings;
  return sum;
}
const KNOWN_SHARE = 0.8;

/**
 * What a day with 2000 kcal should bring, after the reference values of the German and European
 * nutrition societies. Plans rarely hold everything someone eats, so only the ratio to the energy
 * counts. For iron the lower value for adults is used, so that nobody is told too early.
 */
const REFERENCE_KCAL = 2000;
const reference: Record<keyof Content, number> = {
  fiber: 30,
  iron: 11,
  calcium: 1000,
  plantOmega3: 1.1,
  fishOmega3: 0.25,
};
/** Below this share of the reference it is little. Milk and cheese are often eaten off the plan. */
const littleBelow: Record<Nutrient, number> = { omega3: 0.5, fiber: 0.5, iron: 0.5, calcium: 0.4 };

/** How much of the reference something brings for its energy, 1 is all of it. */
export function coverage(sum: DishNutrients, nutrient: Nutrient): number {
  if (sum.kcal <= 0) return 0;
  const share = (key: keyof Content) => ((sum[key] / sum.kcal) * REFERENCE_KCAL) / reference[key];
  // Either kind is enough to say nothing: people who eat no fish rely on the plants.
  return nutrient === 'omega3'
    ? Math.max(share('plantOmega3'), share('fishOmega3'))
    : share(nutrient);
}

/** How much of what a day should bring is in one serving, to find dishes that help. */
export const servingShare = (serving: DishNutrients, nutrient: Nutrient): number =>
  (coverage(serving, nutrient) * serving.kcal) / REFERENCE_KCAL;

/** Days with dishes that are needed before anything is said. */
export const HINT_DAYS = 10;

export interface EatenDish {
  date: string;
  /** Null when it is not known well enough. */
  nutrients: DishNutrients | null;
}

/** What the dishes of several weeks bring little of. Empty as long as too little is known. */
export function lackingIn(dishes: readonly EatenDish[]): Nutrient[] {
  const known = dishes.filter((dish) => dish.nutrients !== null);
  const days = new Set(known.map((dish) => dish.date));
  // Dishes nobody can calculate could hold just what seems to be missing.
  if (days.size < HINT_DAYS || known.length * 4 < dishes.length * 3) return [];
  const sum: DishNutrients = { ...noContent, kcal: 0 };
  for (const { nutrients: part } of known) {
    for (const key of Object.keys(sum) as (keyof DishNutrients)[]) sum[key] += part![key];
  }
  return nutrients.filter((nutrient) => coverage(sum, nutrient) < littleBelow[nutrient]);
}

const sources: Record<Nutrient, readonly string[]> = {
  omega3: ['salmon', 'herring', 'flaxseed', 'walnut'],
  fiber: ['lentils', 'chickpeas', 'oats', 'wholemeal_flour', 'raspberry'],
  iron: ['lentils', 'beef', 'pumpkin_seed', 'oats', 'spinach'],
  calcium: ['yogurt', 'gouda', 'tofu', 'kale', 'sesame'],
};

/** Good sources a person eats, by their name in the catalog. */
export function sourcesFor(
  nutrient: Nutrient,
  person: { dietTags: readonly DietTag[]; avoidIngredients: readonly string[] },
  language: 'de' | 'en',
): string[] {
  return sources[nutrient].flatMap((key) => {
    const food = baseIngredients.find((ingredient) => ingredient.key === key)!;
    const isAvoided = person.avoidIngredients.some((avoided) =>
      [food.de, food.en].some((name) => mentions(name, avoided)),
    );
    return isAvoided || !suitsDiet(person.dietTags, food.flags) ? [] : [food[language]];
  });
}
