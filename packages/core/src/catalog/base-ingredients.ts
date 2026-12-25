import { IngredientIndex } from './match';
import type { Energy, IngredientFlag, Unit } from '@kirja/contracts';

/** Aisles in the order of a typical store. Stores can sort them differently. */
export const aisles = [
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
] as const;
export type Aisle = (typeof aisles)[number];

export interface BaseIngredient {
  key: string;
  de: string;
  en: string;
  aliases: string[];
  aisle: Aisle;
  flags: IngredientFlag[];
  densityGPerMl: number | null;
  pieceWeightG: number | null;
  /** A rounded typical value, null where there is none. */
  typicalEnergy: Energy | null;
  perishability: 'low' | 'medium' | 'high';
  defaultUnit: Unit | null;
}

const flagLetters: Record<string, IngredientFlag> = {
  m: 'meat',
  f: 'fish',
  a: 'animal',
  d: 'dairy',
  l: 'lactose',
  e: 'egg',
  g: 'gluten',
  n: 'nuts',
  o: 'alcohol',
  c: 'high_carb',
};

const perishability: Partial<Record<Aisle, BaseIngredient['perishability']>> = {
  produce: 'medium',
  bakery: 'high',
  meat: 'high',
  fish: 'high',
  dairy: 'high',
};

/**
 * key | German | English | flags | grams per ml | grams per piece | kcal | usual unit | aliases
 * The energy counts per 100 g of what is eaten, uncooked, or per 100 ml for what is usually measured
 * in milliliters.
 * Flags use the letters above. A "!" in front of the key means it spoils fast, a "+" that it keeps.
 */
const table: Record<Aisle, string> = {
  produce: `
+onion|Zwiebel|Onion||0.65|100|40||Zwiebeln, Gemüsezwiebel, Haushaltszwiebel, yellow onion, onions, white onion
+red_onion|Rote Zwiebel|Red onion||0.65|100|40||rote Zwiebeln, red onions
+shallot|Schalotte|Shallot|||30|72||Schalotten, shallots
!spring_onion|Frühlingszwiebel|Spring onion|||15|32||Frühlingszwiebeln, Lauchzwiebel, Lauchzwiebeln, scallion, scallions, green onion, green onions, spring onions
+garlic|Knoblauch|Garlic||0.6|5|149|clove|Knoblauchzehe, Knoblauchzehen, garlic clove, garlic cloves
+ginger|Ingwer|Ginger||0.5||80|g|frischer Ingwer, fresh ginger, ginger root
galangal|Galgant|Galangal|||30|70|g|Galgantwurzel
+potato|Kartoffel|Potato|c|0.65|120|77|g|Kartoffeln, festkochende Kartoffeln, mehligkochende Kartoffeln, vorwiegend festkochende Kartoffeln, potatoes, waxy potatoes, floury potatoes, all-purpose potatoes
+sweet_potato|Süßkartoffel|Sweet potato|c|0.6|250|86||Süßkartoffeln, sweet potatoes
+carrot|Karotte|Carrot||0.6|80|41||Karotten, Möhre, Möhren, carrots
+celeriac|Knollensellerie|Celeriac|||700|42|g|Sellerie, Sellerieknolle, celery root
celery|Staudensellerie|Celery|||50|16|stalk|Stangensellerie, Bleichsellerie, celery stalk, celery stalks, celery stick
+parsnip|Pastinake|Parsnip|||120|75||Pastinaken, parsnips
+parsley_root|Petersilienwurzel|Parsley root|||100|50||Petersilienwurzeln
+beetroot|Rote Bete|Beetroot|||150|43||rote Beete, beet, beets, beetroots
+kohlrabi|Kohlrabi|Kohlrabi|||300|27||
leek|Lauch|Leek|||200|61||Porree, Lauchstange, leeks
tomato|Tomate|Tomato||0.6|100|18||Tomaten, Strauchtomaten, Fleischtomaten, tomatoes
cherry_tomato|Kirschtomate|Cherry tomato||0.6|15|18|g|Kirschtomaten, Cocktailtomaten, Datteltomaten, cherry tomatoes
cucumber|Salatgurke|Cucumber|||400|15||Gurke, Gurken, Schlangengurke, cucumbers
bell_pepper|Paprika|Bell pepper|||160|28||Paprikaschote, Paprikaschoten, rote Paprika, gelbe Paprika, grüne Paprika, Spitzpaprika, red pepper, bell peppers, red bell pepper, green pepper, red peppers, green peppers, yellow peppers, rote Paprikaschote, rote Paprikaschoten, red bell peppers
chili|Chilischote|Chili|||10|40||Chili, Chilis, Chilischoten, Peperoni, chilli, chillies, chili pepper, red chili, green chili, jalapeño, jalapeños, jalapeno, chilies, chilis, red chilies, green chilies, grüne Chili, grüne Chilis, rote Chilis, Scotch bonnet chili, Scotch bonnet chilies, grüne Chilischote, grüne Chilischoten, rote Chilischote, rote Chilischoten
zucchini|Zucchini|Courgette|||220|17||courgettes, zucchinis
aubergine|Aubergine|Aubergine|||280|25||Auberginen, eggplant, eggplants, aubergines
+pumpkin|Kürbis|Pumpkin|||1000|40|g|Hokkaido, Hokkaidokürbis, Butternut, Butternusskürbis, butternut squash, squash
broccoli|Brokkoli|Broccoli|||400|34||Broccoli
cauliflower|Blumenkohl|Cauliflower|||800|25||
+white_cabbage|Weißkohl|White cabbage|||1200|25||Weißkraut, Kohl, cabbage, green cabbage
+red_cabbage|Rotkohl|Red cabbage|||1000|31||Rotkraut, Blaukraut
+savoy_cabbage|Wirsing|Savoy cabbage|||1000|27||Wirsingkohl
+pointed_cabbage|Spitzkohl|Pointed cabbage|||800|25||
kale|Grünkohl|Kale||||35||cavolo nero, Schwarzkohl
brussels_sprouts|Rosenkohl|Brussels sprouts|||15|43|g|
chinese_cabbage|Chinakohl|Chinese cabbage|||800|16||napa cabbage
pak_choi|Pak Choi|Pak choi|||150|13||Pak Choy, bok choy
!spinach|Spinat|Spinach||||23||Blattspinat, Babyspinat, baby spinach
!lettuce|Kopfsalat|Lettuce|||300|15|head|Salat, Blattsalat, Eisbergsalat, Romanasalat, romaine, romaine lettuce, iceberg lettuce, salad leaves
!lambs_lettuce|Feldsalat|Lamb's lettuce||||21||Ackersalat
!rocket|Rucola|Rocket||||25||Rauke, arugula
!mushroom|Champignon|Mushroom||0.3|15|22|g|Champignons, Pilze, Pilz, braune Champignons, button mushrooms, mushrooms, chestnut mushrooms
!shiitake|Shiitake|Shiitake|||15|34|g|Shiitakepilze, shiitake mushrooms
!asparagus|Spargel|Asparagus|||40|20|g|weißer Spargel, grüner Spargel, green asparagus
green_bean|Grüne Bohnen|Green beans||||31||Buschbohnen, Prinzessbohnen, green bean, French beans
okra|Okra|Okra|||12|33|g|Okraschoten
fennel|Fenchel|Fennel|||250|31||Fenchelknolle, fennel bulb
radish|Radieschen|Radish|||10|16|bunch|radishes
+daikon|Rettich|Daikon|||400|18||Daikon Rettich
!corn_cob|Maiskolben|Corn on the cob|c||200|86||corn cobs, ear of corn, ears of corn
!bean_sprouts|Sojasprossen|Bean sprouts||||30||Mungbohnensprossen, Sprossen, mung bean sprouts
!avocado|Avocado|Avocado|||170|160||Avocados
lemon|Zitrone|Lemon|||100|29||Zitronen, Bio-Zitrone, lemons, unwaxed lemon
lime|Limette|Lime|||70|30||Limetten, Bio-Limette, limes
orange|Orange|Orange|||180|47||Orangen, Bio-Orange, oranges, unwaxed orange
+lemon_juice|Zitronensaft|Lemon juice||1.03||23|ml|Saft einer Zitrone, juice of a lemon
+lime_juice|Limettensaft|Lime juice||1.03||26|ml|
+lemon_zest|Zitronenabrieb|Lemon zest||0.4||47||Zitronenschale, Abrieb einer Zitrone, lemon peel, grated lemon zest
+apple|Apfel|Apple||0.5|170|52||Äpfel, säuerliche Äpfel, Boskoop, apples, cooking apples, tart apples
pear|Birne|Pear|||180|57||Birnen, pears
!banana|Banane|Banana|c||120|89||Bananen, bananas
!plantain|Kochbanane|Plantain|c||250|122||Kochbananen, plantains
!strawberry|Erdbeere|Strawberry|||12|32|g|Erdbeeren, strawberries
!raspberry|Himbeere|Raspberry|||4|52|g|Himbeeren, raspberries
!blueberry|Heidelbeere|Blueberry|||1|57|g|Heidelbeeren, Blaubeeren, blueberries
!redcurrant|Johannisbeere|Redcurrant|||1|56|g|Johannisbeeren, rote Johannisbeeren, redcurrants, blackcurrants, schwarze Johannisbeeren
!cherry|Kirsche|Cherry|||8|60|g|Kirschen, Sauerkirschen, Süßkirschen, cherries, sour cherries
!plum|Zwetschge|Plum|||35|46|g|Zwetschgen, Pflaume, Pflaumen, plums
!peach|Pfirsich|Peach|||150|39||Pfirsiche, peaches
!apricot|Aprikose|Apricot|||45|48|g|Aprikosen, Marillen, apricots
!grape|Weintraube|Grape|||6|69|g|Weintrauben, Trauben, grapes
!mango|Mango|Mango|||300|60||Mangos, mangoes
pineapple|Ananas|Pineapple|||1200|50||
+pomegranate|Granatapfel|Pomegranate|||250|83||Granatapfelkerne, pomegranate seeds
rhubarb|Rhabarber|Rhubarb|||80|21|g|
!parsley|Petersilie|Parsley||0.1||36|bunch|glatte Petersilie, krause Petersilie, flat-leaf parsley, flat leaf parsley
!coriander_leaf|Koriander|Coriander leaves||0.1||23|bunch|Koriandergrün, frischer Koriander, cilantro, fresh coriander
!basil|Basilikum|Basil||0.1||23|bunch|Basilikumblätter, fresh basil, basil leaves
!thai_basil|Thai-Basilikum|Thai basil||0.1||23|bunch|
!dill|Dill|Dill||0.1||43|bunch|fresh dill
!chives|Schnittlauch|Chives||0.1||30|bunch|
!mint|Minze|Mint||0.1||50|bunch|Minzblätter, fresh mint, mint leaves
rosemary|Rosmarin|Rosemary||0.1||131|sprig|Rosmarinzweig
thyme|Thymian|Thyme||0.1||101|sprig|Thymianzweige, fresh thyme
sage|Salbei|Sage||0.1||120|leaf|Salbeiblätter, sage leaves
lemongrass|Zitronengras|Lemongrass|||20|99|stalk|
kaffir_lime_leaf|Limettenblatt|Lime leaf||||100|leaf|Limettenblätter, Kaffirlimettenblätter, lime leaves, makrut lime leaves
+horseradish|Meerrettich|Horseradish||||60||Kren
!soup_greens|Suppengrün|Soup greens|||400|35|bunch|Suppengemüse`,
  bakery: `
bread|Brot|Bread|gc||50|255|slice|Weißbrot, Bauernbrot, Toastbrot, Toast, white bread, sourdough bread
gingerbread|Lebkuchen|Gingerbread|gc||50|380|g|Saucenlebkuchen, Soßenlebkuchen, plain gingerbread
roll|Brötchen|Bread roll|gc||60|275||Semmel, Semmeln, altbackene Brötchen, stale rolls, rolls
baguette|Baguette|Baguette|gc||250|270||
+breadcrumbs|Semmelbrösel|Breadcrumbs|gc|0.45||370|g|Paniermehl, Brösel, Panko, panko breadcrumbs
tortilla|Tortilla|Tortilla|gc||45|310||Tortillas, Weizentortillas, flour tortillas, Wraps
corn_tortilla|Maistortilla|Corn tortilla|c||25|218||Maistortillas, corn tortillas
pita|Pita|Pita|gc||70|270||Pitabrot, Fladenbrot, pita bread, flatbread
naan|Naan|Naan|gcdl||100|290||Naanbrot
burger_bun|Burgerbrötchen|Burger bun|gc||70|275||Burger Buns, burger buns
puff_pastry|Blätterteig|Puff pastry|gc||275|400|pack|
filo|Filoteig|Filo pastry|gc|||300|pack|Yufka, Yufkateig, phyllo
pizza_dough|Pizzateig|Pizza dough|gc|||250|g|
ladyfinger|Löffelbiskuit|Ladyfinger|gcea||8|380|g|Löffelbiskuits, ladyfingers, savoiardi`,
  meat: `
minced_beef|Rinderhackfleisch|Minced beef|ma|||230|g|Rinderhack, Hackfleisch vom Rind, Tatar, ground beef, beef mince
minced_mixed|Hackfleisch|Minced meat|ma|||250|g|gemischtes Hackfleisch, Hack, Schweinehackfleisch, ground pork, minced pork, mince, ground meat
minced_lamb|Lammhackfleisch|Minced lamb|ma|||280|g|ground lamb
beef|Rindfleisch|Beef|ma|||190|g|Rindergulasch, Rinderbraten, Rinderrouladen, Rouladen, Tafelspitz, Suppenfleisch, stewing beef, beef chuck, braising steak, beef brisket, Rinderbrust
beef_fillet|Rinderfilet|Beef fillet|ma|||150|g|beef tenderloin
beef_shin|Rinderwade|Beef shin|ma|||140|g|Wadschinken, shin of beef
beef_bones|Rinderknochen|Beef bones|ma||||g|Suppenknochen, Markknochen, marrow bones
rabbit|Kaninchen|Rabbit|ma||1400|136|g|Kaninchenfleisch, rabbit meat
steak|Steak|Steak|ma||220|180||Rumpsteak, Rindersteak, sirloin, sirloin steak, flank steak
pork|Schweinefleisch|Pork|ma|||200|g|Schweinebraten, Schweinenacken, Schweineschulter, pork shoulder, pork neck
pork_belly|Schweinebauch|Pork belly|ma|||450|g|
pork_fillet|Schweinefilet|Pork tenderloin|ma||450|110|g|pork fillet
schnitzel|Schnitzel|Cutlet|ma||150|115||Schweineschnitzel, Kalbsschnitzel, cutlets, veal cutlet, veal cutlets
kassler|Kasseler|Smoked pork loin|ma|||150|g|Kassler
veal|Kalbfleisch|Veal|ma|||130|g|
lamb|Lammfleisch|Lamb|ma|||230|g|Lammkeule, Lammschulter, lamb shoulder, leg of lamb
chicken|Hähnchen|Chicken|ma||1400|215||Huhn, Suppenhuhn, Brathähnchen, whole chicken
chicken_breast|Hähnchenbrust|Chicken breast|ma||180|120|g|Hähnchenbrustfilet, Hähnchenbrustfilets, Hühnerbrust, Hähnchenfleisch, chicken breasts, chicken breast fillet
chicken_thigh|Hähnchenschenkel|Chicken thigh|ma||180|190|g|Hähnchenkeule, Hähnchenkeulen, Hähnchenoberkeulen, chicken thighs, chicken legs, chicken drumsticks
turkey|Pute|Turkey|ma|||115|g|Putenbrust, Putenfleisch, turkey breast
duck|Ente|Duck|ma||2200|300||Entenbrust, duck breast
bacon|Speck|Bacon|ma||15|400|g|Bacon, Bauchspeck, Räucherspeck, Frühstücksspeck, Speckwürfel, Pancetta, Guanciale, streaky bacon, lardons, smoked bacon, bacon lardons
ham|Schinken|Ham|ma||20|160|g|Kochschinken, Schwarzwälder Schinken, Parmaschinken, Serrano, prosciutto, cooked ham
sausage|Bratwurst|Sausage|ma||100|290||Bratwürste, Würstchen, Wurst, Mettenden, Kochwurst, Pinkel, sausages
frankfurter|Wiener|Frankfurter|ma||50|290||Wiener Würstchen, Wienerle, Frankfurter Würstchen, frankfurters, hot dog sausages
chorizo|Chorizo|Chorizo|ma|||455|g|
corned_beef|Corned Beef|Corned beef|ma|||200|g|
gelatin|Gelatine|Gelatine|ma||2|340|leaf|Blattgelatine, gelatin, gelatine leaves
lard|Schmalz|Lard|ma|0.92||900|g|Schweineschmalz, Butterschmalz mit Speck`,
  fish: `
salmon|Lachs|Salmon|fa||150|205|g|Lachsfilet, Räucherlachs, smoked salmon, salmon fillet
cod|Kabeljau|Cod|fa||150|80|g|Kabeljaufilet, Dorsch, Seelachs, Seelachsfilet, cod fillet, pollock, haddock
white_fish|Fischfilet|White fish|fa||150|85|g|Fisch, weißes Fischfilet, white fish fillet, Zander
sea_bass|Wolfsbarsch|Sea bass|fa||300|97|g|Wolfsbarschfilet, sea bass fillet, Branzino
herring|Hering|Herring|fa||80|170|g|Matjes, Rollmops, Rollmöpse, Heringsfilets, herring fillets
+tuna|Thunfisch|Tuna|fa|||110|can|Thunfisch im eigenen Saft, canned tuna, tuna in brine
shrimp|Garnele|Prawn|fa||12|90|g|Garnelen, Shrimps, Krabben, shrimp, prawns
mussel|Miesmuschel|Mussel|fa||15|86|g|Muscheln, Miesmuscheln, mussels, clams
squid|Tintenfisch|Squid|fa|||92|g|Calamari, octopus, Oktopus
+anchovy|Sardelle|Anchovy|fa||4|210||Sardellen, Sardellenfilets, Anchovis, anchovies, anchovy fillets
+dried_shrimp|Getrocknete Garnelen|Dried shrimp|fa|||300|g|`,
  dairy: `
milk|Milch|Milk|adl|1.03||65|ml|Vollmilch, whole milk, lauwarme Milch, H-Milch
butter|Butter|Butter|adl|0.95||740|g|weiche Butter, kalte Butter, flüssige Butter, unsalted butter, softened butter, salted butter
+clarified_butter|Butterschmalz|Clarified butter|ad|0.92||880|g|Ghee, ghee
cream|Sahne|Cream|adl|1.0||300|ml|Schlagsahne, Schlagrahm, Rahm, Kochsahne, heavy cream, double cream, whipping cream, single cream
sour_cream|Saure Sahne|Sour cream|adl|1.02||120|g|Sauerrahm, soured cream
schmand|Schmand|Schmand|adl|1.02||240|g|
creme_fraiche|Crème fraîche|Crème fraîche|adl|1.0||300|g|
yogurt|Joghurt|Yogurt|adl|1.03||70|g|Naturjoghurt, griechischer Joghurt, plain yogurt, Greek yogurt, yoghurt
quark|Quark|Quark|adl|1.05||70|g|Magerquark, Speisequark, Topfen, curd cheese, low-fat quark
buttermilk|Buttermilch|Buttermilk|adl|1.03||38|ml|
cream_cheese|Frischkäse|Cream cheese|adl|1.0||300|g|Doppelrahmfrischkäse
mascarpone|Mascarpone|Mascarpone|adl|1.0||410|g|
ricotta|Ricotta|Ricotta|adl|1.0||160|g|
mozzarella|Mozzarella|Mozzarella|adl||125|250|g|Büffelmozzarella
feta|Feta|Feta|adl|0.6|200|265|g|Fetakäse, Schafskäse, Hirtenkäse, feta cheese
parmesan|Parmesan|Parmesan|ad|0.45||400|g|Parmigiano, Grana Padano, Pecorino, parmesan cheese, pecorino romano
emmental|Emmentaler|Emmental|ad|0.45||385|g|geriebener Käse, Reibekäse, Käse, cheese, grated cheese, Swiss cheese
gruyere|Gruyère|Gruyère|ad|0.45||410|g|Greyerzer, Bergkäse, gruyere, mountain cheese
cheddar|Cheddar|Cheddar|ad|0.45||405|g|cheddar cheese
gouda|Gouda|Gouda|ad|0.45||360|g|
halloumi|Halloumi|Halloumi|adl||225|320|g|
paneer|Paneer|Paneer|adl|||300|g|
queso_fresco|Queso fresco|Queso fresco|adl|||300|g|
egg|Ei|Egg|ae|1.03|55|140||Eier, Bio-Eier, Hühnerei, eggs, large eggs, large egg, beaten egg, verquirltes Ei
egg_yolk|Eigelb|Egg yolk|ae|1.03|18|320||Eigelbe, Dotter, egg yolks
egg_white|Eiweiß|Egg white|ae|1.03|35|50||Eiweiße, Eiklar, egg whites
yeast_fresh|Frische Hefe|Fresh yeast|||42|105|cube|Hefe, Hefewürfel, Würfel Hefe
vegan_butter|Vegane Butter|Vegan butter||0.95||700|g|Margarine, pflanzliche Butter, plant-based butter, margarine
oat_milk|Haferdrink|Oat milk|g|1.03||46|ml|Hafermilch, oat drink
soy_milk|Sojadrink|Soy milk||1.03||40|ml|Sojamilch, soya milk, Pflanzendrink, Pflanzenmilch, plant milk
almond_milk|Mandeldrink|Almond milk|n|1.03||20|ml|Mandelmilch
oat_cream|Haferkochcreme|Oat cream|g|1.0||140|ml|Hafersahne, Pflanzensahne, pflanzliche Sahne, plant cream, Sojasahne, soy cream
soy_yogurt|Sojajoghurt|Soy yogurt||1.03||55|g|veganer Joghurt, vegan yogurt
tofu|Tofu|Tofu|||200|125|g|Naturtofu, fester Tofu, firm tofu, Räuchertofu, smoked tofu, Seidentofu, silken tofu`,
  grains: `
flour|Weizenmehl|Flour|gc|0.53||350|g|Mehl, Weizenmehl Type 405, Weizenmehl Type 550, Mehl Type 405, plain flour, all-purpose flour, wheat flour, bread flour, strong white flour
spelt_flour|Dinkelmehl|Spelt flour|gc|0.53||350|g|Dinkelmehl Type 630
rye_flour|Roggenmehl|Rye flour|gc|0.5||325|g|Roggenmehl Type 1150
wholemeal_flour|Vollkornmehl|Wholemeal flour|gc|0.5||335|g|Weizenvollkornmehl, whole wheat flour
gluten_free_flour|Glutenfreies Mehl|Gluten-free flour|c|0.55||350|g|glutenfreie Mehlmischung, gluten-free flour blend, gluten free flour
rice_flour|Reismehl|Rice flour|c|0.6||360|g|Klebreismehl, glutinous rice flour
chickpea_flour|Kichererbsenmehl|Chickpea flour|c|0.4||380|g|gram flour, besan
buckwheat_flour|Buchweizenmehl|Buckwheat flour|c|0.5||345|g|
teff_flour|Teffmehl|Teff flour|c|0.6||365|g|Teff, teff
masa_harina|Masa Harina|Masa harina|c|0.48||365|g|
pasta|Nudeln|Pasta|gc|||360|g|Pasta, Penne, Rigatoni, Fusilli, Farfalle, Orecchiette, Tagliatelle, Linguine, Bucatini
macaroni|Makkaroni|Macaroni|gc|||360|g|elbow macaroni
spaghetti|Spaghetti|Spaghetti|gc|||360|g|
lasagna_sheets|Lasagneplatten|Lasagne sheets|gc||20|355|g|lasagna sheets, lasagna noodles
egg_noodles|Eiernudeln|Egg noodles|gcae|||370|g|Mie-Nudeln, Ramen-Nudeln, ramen noodles, Bandnudeln
rice_noodles|Reisnudeln|Rice noodles|c|||355|g|Glasnudeln, glass noodles, rice vermicelli
udon|Udon|Udon noodles|gc|||140|g|Udon-Nudeln
spaetzle|Spätzle|Spaetzle|gcae|||170|g|
gnocchi|Gnocchi|Gnocchi|gc|||160|g|
rice|Reis|Rice|c|0.85||355|g|Basmatireis, Jasminreis, Langkornreis, basmati rice, jasmine rice, long-grain rice, Naturreis, brown rice
risotto_rice|Risottoreis|Risotto rice|c|0.85||350|g|Arborio, Carnaroli, arborio rice
sushi_rice|Sushireis|Sushi rice|c|0.85||355|g|
short_grain_rice|Rundkornreis|Short-grain rice|c|0.85||355|g|Mittelkornreis
paella_rice|Paellareis|Paella rice|c|0.85||350|g|Bomba-Reis, bomba rice
pudding_rice|Milchreis|Pudding rice|c|0.85||350|g|
sticky_rice|Klebreis|Sticky rice|c|0.85||365|g|glutinous rice
rice_paper|Reispapier|Rice paper|c||10|340||Reispapierblätter, rice paper sheets
couscous|Couscous|Couscous|gc|0.75||365|g|
bulgur|Bulgur|Bulgur|gc|0.75||345|g|bulgur wheat
quinoa|Quinoa|Quinoa|c|0.75||368|g|
polenta|Polenta|Polenta|c|0.7||355|g|Maisgrieß, cornmeal, Maismehl
semolina|Hartweizengrieß|Semolina|gc|0.7||350|g|Grieß, Weichweizengrieß
pearl_barley|Graupen|Pearl barley|gc|0.8||350|g|Perlgraupen, barley
oats|Haferflocken|Rolled oats|gc|0.4||370|g|zarte Haferflocken, kernige Haferflocken, oats, porridge oats
red_lentils|Rote Linsen|Red lentils|c|0.8||350|g|red lentil
lentils|Linsen|Lentils|c|0.8||345|g|Tellerlinsen, Berglinsen, braune Linsen, grüne Linsen, brown lentils, green lentils, Belugalinsen, Puy lentils, Urdlinsen
split_peas|Schälerbsen|Split peas|c|0.8||345|g|getrocknete Erbsen, dried peas, yellow split peas
dried_chickpeas|Getrocknete Kichererbsen|Dried chickpeas|c|0.8||370|g|
dried_beans|Getrocknete Bohnen|Dried beans|c|0.8||335|g|dried black beans`,
  canned: `
canned_tomatoes|Dosentomaten|Canned tomatoes||1.03|400|22|can|gehackte Tomaten, geschälte Tomaten, stückige Tomaten, Tomaten aus der Dose, chopped tomatoes, tinned tomatoes, crushed tomatoes, whole peeled tomatoes, canned chopped tomatoes, peeled tomatoes
passata|Passierte Tomaten|Passata||1.03|500|30|ml|Tomatensauce, tomato sauce, strained tomatoes
tomato_paste|Tomatenmark|Tomato paste||1.1||85|tbsp|tomato purée, tomato puree
chickpeas|Kichererbsen|Chickpeas|c|0.7|400|115|can|garbanzo beans, canned chickpeas
kidney_beans|Kidneybohnen|Kidney beans|c|0.7|400|100|can|
white_beans|Weiße Bohnen|White beans|c|0.7|400|100|can|cannellini beans, Cannellini-Bohnen, Riesenbohnen, butter beans
black_beans|Schwarze Bohnen|Black beans|c|0.7|400|95|can|
corn|Mais|Sweetcorn|c|0.7|285|80|can|corn, corn kernels
coconut_milk|Kokosmilch|Coconut milk||0.97|400|185|ml|coconut cream, Kokoscreme
coconut_oil|Kokosöl|Coconut oil||0.92||890|g|
sauerkraut|Sauerkraut|Sauerkraut|||500|19|g|
pickle|Gewürzgurke|Gherkin|||40|20||Gewürzgurken, Essiggurken, Cornichons, Gurkenwasser, gherkins, pickles, pickled cucumber, dill pickles
caper|Kapern|Capers||0.6||23|tbsp|caper
olive|Oliven|Olives|||4|145|g|schwarze Oliven, grüne Oliven, Kalamata-Oliven, black olives, green olives, kalamata olives
sundried_tomato|Getrocknete Tomaten|Sun-dried tomatoes|||5|240|g|sundried tomatoes
applesauce|Apfelmus|Apple sauce||1.05||60|g|applesauce
jam|Konfitüre|Jam|c|1.3||265|g|Marmelade, Aprikosenkonfitüre, Preiselbeeren, apricot jam, Johannisbeergelee, lingonberry jam, redcurrant jelly
kimchi|Kimchi|Kimchi|f|||20|g|
nori|Nori|Nori|||3|300|sheet|Noriblätter, Algenblätter
kombu|Kombu|Kombu||||240|g|Kombu-Alge, kelp
vegetable_stock|Gemüsebrühe|Vegetable stock||1.0||5|ml|Gemüsefond, vegetable broth, Brühe, stock
chicken_stock|Hühnerbrühe|Chicken stock|ma|1.0||8|ml|Geflügelbrühe, Geflügelfond, chicken broth
beef_stock|Rinderbrühe|Beef stock|ma|1.0||8|ml|Fleischbrühe, Rinderfond, beef broth
veal_stock|Kalbsfond|Veal stock|ma|1.0||15|ml|
fish_stock|Fischfond|Fish stock|fa|1.0||10|ml|Fischbrühe
dashi|Dashi|Dashi|fa|1.0||5|ml|Dashibrühe, dashi stock`,
  baking: `
sugar|Zucker|Sugar|c|0.85||400|g|weißer Zucker, Feinzucker, caster sugar, granulated sugar, white sugar
brown_sugar|Brauner Zucker|Brown sugar|c|0.85||385|g|Rohrzucker, Rohrohrzucker, light brown sugar, dark brown sugar, palm sugar, Palmzucker
icing_sugar|Puderzucker|Icing sugar|c|0.5||395|g|Staubzucker, powdered sugar, confectioners' sugar
vanilla_sugar|Vanillezucker|Vanilla sugar|c|0.85|8|395|pack|
pearl_sugar|Hagelzucker|Pearl sugar|c|0.8||400|g|nibbed sugar
jam_sugar|Gelierzucker|Jam sugar|c|0.85||395|g|
vanilla|Vanilleschote|Vanilla pod|||3|290||Vanille, vanilla, vanilla bean, Vanillemark
vanilla_extract|Vanilleextrakt|Vanilla extract||0.9||288|tsp|Vanillearoma, vanilla essence
baking_powder|Backpulver|Baking powder||0.9|16|90|pack|Weinsteinbackpulver
locust_bean_gum|Johannisbrotkernmehl|Locust bean gum||0.6||180||Carubin, carob gum
baking_soda|Natron|Baking soda||0.9||0|tsp|bicarbonate of soda, Natronpulver, Haushaltsnatron, bicarbonate
dry_yeast|Trockenhefe|Dried yeast||0.65|7|325|pack|dry yeast, instant yeast, active dry yeast, fast-action yeast
cornstarch|Speisestärke|Cornflour|c|0.55||360|g|Maisstärke, Stärke, cornstarch, corn starch
potato_starch|Kartoffelstärke|Potato starch|c|0.7||340|g|Kartoffelmehl
psyllium|Flohsamenschalen|Psyllium husk||0.35||200|g|gemahlene Flohsamenschalen, ground psyllium husk
cocoa|Kakaopulver|Cocoa powder||0.45||350|g|Backkakao, Kakao, cocoa
dark_chocolate|Zartbitterschokolade|Dark chocolate||||540|g|Schokolade, Zartbitterkuvertüre, Kuvertüre, chocolate, bittersweet chocolate, dunkle Schokolade, Mexican chocolate, Zartbitter
milk_chocolate|Vollmilchschokolade|Milk chocolate|adlc|||540|g|
white_chocolate|Weiße Schokolade|White chocolate|adlc|||545|g|weiße Kuvertüre
chocolate_chips|Schokotropfen|Chocolate chips|c|0.65||490|g|Schokoladentropfen, dark chocolate chips, semisweet chocolate chips, Schokotropfen Zartbitter
diastatic_malt|Backmalz|Diastatic malt|gc|0.6||360|tsp|Gerstenmalz, diastatic malt powder
custard_powder|Puddingpulver|Custard powder|c|0.6|37|350|pack|Vanillepuddingpulver, vanilla custard powder
almond|Mandeln|Almonds|n|0.6|1|600|g|gemahlene Mandeln, Mandelblättchen, gehobelte Mandeln, Mandelstifte, ground almonds, flaked almonds, almond flour, sliced almonds
hazelnut|Haselnüsse|Hazelnuts|n|0.6|1|640|g|gemahlene Haselnüsse, ground hazelnuts
walnut|Walnüsse|Walnuts|n|0.5|4|670|g|Walnusskerne, pecans, Pekannüsse
cashew|Cashewkerne|Cashews|n|0.6|1.5|560|g|Cashews, cashew nuts
peanut|Erdnüsse|Peanuts|n|0.6|1|570|g|Erdnusskerne, roasted peanuts, geröstete Erdnüsse
pine_nut|Pinienkerne|Pine nuts|n|0.6||670|g|
pistachio|Pistazien|Pistachios|n|0.6||565|g|
sesame|Sesam|Sesame seeds||0.6||575|g|Sesamsamen, sesame
poppy_seed|Mohn|Poppy seeds||0.6||525|g|Blaumohn, gemahlener Mohn
sunflower_seed|Sonnenblumenkerne|Sunflower seeds||0.6||585|g|
pumpkin_seed|Kürbiskerne|Pumpkin seeds||0.6||560|g|
flaxseed|Leinsamen|Flaxseed||0.65||500|g|geschrotete Leinsamen, linseed, ground flaxseed
desiccated_coconut|Kokosraspel|Desiccated coconut||0.35||660|g|Kokosflocken, shredded coconut
raisin|Rosinen|Raisins|c|0.6||300|g|Sultaninen, Korinthen, sultanas, currants
barberry|Berberitzen|Barberries|c|0.5||300|g|getrocknete Berberitzen, dried barberries
date|Datteln|Dates|c||8|280|g|Medjool-Datteln, medjool dates
dried_apricot|Getrocknete Aprikosen|Dried apricots|c||7|240|g|
candied_peel|Zitronat|Candied peel|c|||320|g|Orangeat
honey|Honig|Honey|ac|1.4||305|tbsp|
maple_syrup|Ahornsirup|Maple syrup|c|1.32||260|tbsp|Agavendicksaft, agave syrup
sugar_beet_syrup|Zuckerrübensirup|Sugar beet syrup|c|1.4||290|tbsp|Rübenkraut, Melasse, molasses, golden syrup, treacle`,
  spices: `
salt|Salz|Salt||1.2||0|g|Meersalz, Speisesalz, sea salt, table salt, fine salt, kosher salt, coarse salt, grobes Salz
pepper|Pfeffer|Pepper||0.5||250|tsp|schwarzer Pfeffer, weißer Pfeffer, Pfeffer aus der Mühle, black pepper, white pepper, ground black pepper, freshly ground pepper
peppercorn|Pfefferkörner|Peppercorns||0.6||250|tsp|schwarze Pfefferkörner, black peppercorns
salt_and_pepper|Salz und Pfeffer|Salt and pepper||||125||Pfeffer und Salz, Salz Pfeffer
paprika_powder|Paprikapulver|Paprika powder||0.45||280|tsp|edelsüßes Paprikapulver, Paprika edelsüß, Rosenpaprika, geräuchertes Paprikapulver, sweet paprika, smoked paprika, ground paprika, Paprikapulver edelsüß
cayenne|Cayennepfeffer|Cayenne pepper||0.4||320|tsp|cayenne
chili_flakes|Chiliflocken|Chili flakes||0.4||300|tsp|red pepper flakes, chilli flakes, Chilipulver, chili powder, Chilipulver mild, mild chili powder
gochugaru|Gochugaru|Gochugaru||0.4||300|tbsp|koreanische Chiliflocken, Korean chili flakes
cumin|Kreuzkümmel|Cumin||0.45||375|tsp|gemahlener Kreuzkümmel, Cumin, ground cumin, cumin seeds, Kreuzkümmelsamen, Kreuzkümmel gemahlen
coriander_seed|Koriandersamen|Coriander seeds||0.4||300|tsp|gemahlener Koriander, ground coriander
turmeric|Kurkuma|Turmeric||0.6||310|tsp|gemahlene Kurkuma, ground turmeric
curry_powder|Currypulver|Curry powder||0.5||325|tsp|Curry
garam_masala|Garam Masala|Garam masala||0.45||380|tsp|
ground_ginger|Gemahlener Ingwer|Ground ginger||0.4||335|tsp|Ingwerpulver, Ingwer gemahlen, ginger powder
cinnamon|Zimt|Cinnamon||0.5||250|tsp|gemahlener Zimt, ground cinnamon
cinnamon_stick|Zimtstange|Cinnamon stick|||4|250||Zimtstangen, cinnamon sticks
cardamom|Kardamom|Cardamom||0.4||310|tsp|gemahlener Kardamom, Kardamomkapseln, ground cardamom, cardamom pods, grüne Kardamomkapseln, green cardamom pods
clove_spice|Gewürznelken|Cloves||0.4||275||Nelken, Nelke, whole cloves, ground cloves, gemahlene Nelken
nutmeg|Muskatnuss|Nutmeg||0.45||525|pinch|Muskat, geriebene Muskatnuss, grated nutmeg
allspice|Piment|Allspice||0.4||265|tsp|Pimentkörner, allspice berries, gemahlener Piment, ground allspice
star_anise|Sternanis|Star anise|||2|340||
fennel_seed|Fenchelsamen|Fennel seeds||0.4||345|tsp|
anise|Anis|Aniseed||0.4||335|tsp|Anissamen
caraway|Kümmel|Caraway||0.45||335|tsp|Kümmelsamen, caraway seeds, gemahlener Kümmel, ground caraway
juniper|Wacholderbeeren|Juniper berries||0.35|0.2|290||Wacholderbeere
bay_leaf|Lorbeerblatt|Bay leaf|||0.2|315||Lorbeerblätter, Lorbeer, bay leaves
oregano|Oregano|Oregano||0.2||265|tsp|getrockneter Oregano, dried oregano
dried_thyme|Getrockneter Thymian|Dried thyme||0.25||275|tsp|
marjoram|Majoran|Marjoram||0.2||270|tsp|getrockneter Majoran, dried marjoram
italian_herbs|Italienische Kräuter|Italian herbs||0.2||270|tsp|Kräuter der Provence, herbes de Provence, mixed herbs
saffron|Safran|Saffron||||310|pinch|Safranfäden, saffron threads
fenugreek|Bockshornklee|Fenugreek||0.6||325|tsp|fenugreek seeds, Bockshornkleesamen
fenugreek_leaves|Bockshornkleeblätter|Fenugreek leaves||0.2||290|tsp|getrocknete Bockshornkleeblätter, dried fenugreek leaves, Kasuri Methi, kasuri methi
five_spice|Fünf-Gewürze-Pulver|Five-spice powder||0.5||330|tsp|Fünf-Gewürz-Pulver, five spice
mustard_seed|Senfkörner|Mustard seeds||0.7||510|tsp|Senfsaat, brown mustard seeds, black mustard seeds, braune Senfkörner
sumac|Sumach|Sumac||0.5||300|tsp|
zaatar|Zaatar|Za'atar||0.4||380|tsp|
ras_el_hanout|Ras el Hanout|Ras el hanout||0.45||330|tsp|
berbere|Berbere|Berbere||0.45||320|tsp|
sichuan_pepper|Szechuanpfeffer|Sichuan pepper||0.35||290|tsp|Sichuanpfeffer, Sichuan peppercorns
curry_leaf|Curryblätter|Curry leaves||||108|leaf|
dried_chili|Getrocknete Chili|Dried chili|||3|320||getrocknete Chilischoten, dried chilies, dried chillies, ancho chili, ancho chilies, Ancho-Chili, Mulato-Chili, Mulato-Chilis, mulato chilies, Pasilla-Chili, Pasilla-Chilis, pasilla chilies, dried mulato chilies, dried pasilla chilies, getrocknete Mulato-Chilis, getrocknete Pasilla-Chilis
gingerbread_spice|Lebkuchengewürz|Gingerbread spice||0.5||320|tsp|
pretzel_lye|Natronlauge|Lye||||0|g|Brezellauge
tamarind|Tamarindenpaste|Tamarind paste||1.2||240|tbsp|Tamarinde, tamarind`,
  sauces: `
olive_oil|Olivenöl|Olive oil||0.92||885|tbsp|natives Olivenöl, extra virgin olive oil, Olivenöl nativ extra
vegetable_oil|Pflanzenöl|Vegetable oil||0.92||885|tbsp|Öl, Rapsöl, Sonnenblumenöl, neutrales Öl, Bratöl, Frittieröl, oil, rapeseed oil, canola oil, sunflower oil, neutral oil, oil for frying
sesame_oil|Sesamöl|Sesame oil||0.92||885|tbsp|geröstetes Sesamöl, toasted sesame oil
palm_oil|Rotes Palmöl|Red palm oil||0.92||885|tbsp|palm oil
vinegar|Essig|Vinegar||1.01||20|tbsp|Weißweinessig, Apfelessig, Branntweinessig, white wine vinegar, apple cider vinegar, white vinegar, Rotweinessig, red wine vinegar
balsamic|Balsamico|Balsamic vinegar||1.1||90|tbsp|Balsamicoessig, Aceto balsamico
rice_vinegar|Reisessig|Rice vinegar||1.01||25|tbsp|
mustard|Senf|Mustard||1.05||90|tsp|mittelscharfer Senf, Dijonsenf, Dijon mustard, süßer Senf, Senf mittelscharf, medium-hot mustard
ketchup|Ketchup|Ketchup|c|1.15||105|tbsp|Tomatenketchup
mayonnaise|Mayonnaise|Mayonnaise|ae|0.95||700|tbsp|Mayo, mayo
soy_sauce|Sojasauce|Soy sauce|g|1.15||60|tbsp|Sojasoße, helle Sojasauce, dunkle Sojasauce, light soy sauce, dark soy sauce
tamari|Tamari|Tamari||1.15||60|tbsp|
kecap_manis|Kecap Manis|Kecap manis|gc|1.3||270|tbsp|süße Sojasauce, sweet soy sauce
fish_sauce|Fischsauce|Fish sauce|fa|1.2||40|tbsp|Fischsoße
oyster_sauce|Austernsauce|Oyster sauce|fag|1.2||80|tbsp|Austernsoße
hoisin|Hoisinsauce|Hoisin sauce|gc|1.2||220|tbsp|
worcester|Worcestersauce|Worcestershire sauce|fa|1.1||90|tsp|Worcestersoße
miso|Miso|Miso||1.1||200|tbsp|Misopaste, miso paste, white miso, helles Miso
gochujang|Gochujang|Gochujang|gc|1.2||220|tbsp|
doubanjiang|Doubanjiang|Doubanjiang|g|1.2||120|tbsp|Chili-Bohnen-Paste, chili bean paste
curry_paste|Currypaste|Curry paste|f|1.1||120|tbsp|rote Currypaste, grüne Currypaste, red curry paste, green curry paste
harissa|Harissa|Harissa||1.0||110|tsp|
aji_amarillo|Aji Amarillo|Aji amarillo||1.0||50|tbsp|Aji-Amarillo-Paste, aji amarillo paste
tahini|Tahini|Tahini||1.0||610|tbsp|Tahin, Sesampaste, Sesammus, sesame paste
peanut_butter|Erdnussbutter|Peanut butter|n|1.05||600|tbsp|Erdnussmus
tabasco|Tabasco|Hot sauce||1.0||60|dash|Chilisauce, sriracha, Sriracha, chili sauce
pomegranate_molasses|Granatapfelsirup|Pomegranate molasses|c|1.3||290|tbsp|`,
  snacks: `
crisps|Kartoffelchips|Crisps|c|||535|g|potato chips
tortilla_chips|Tortillachips|Tortilla chips|c|||490|g|Nachos, nachos
biscuit|Butterkekse|Biscuits|gcad||5|450|g|Kekse, Spekulatius, graham crackers, digestive biscuits`,
  frozen: `
frozen_peas|Erbsen|Peas|c|0.6||80|g|TK-Erbsen, tiefgekühlte Erbsen, frozen peas, garden peas
frozen_berries|Beerenmischung|Mixed berries||||45||Beeren, rote Beeren, gemischte Beeren, TK-Beeren, berries, red berries, mixed berries, frozen berries
fries|Pommes frites|Oven chips|c|||150|g|Pommes, French fries, fries, chips
ice_cream|Vanilleeis|Vanilla ice cream|adlc|0.55||205|g|Eis, ice cream
ice_cubes|Eiswürfel|Ice cubes|||20|0||Crushed Ice, crushed ice, ice`,
  drinks: `
water|Wasser|Water||1.0||0|ml|lauwarmes Wasser, kaltes Wasser, kochendes Wasser, warm water, cold water, boiling water, lukewarm water, ice water, Eiswasser
sparkling_water|Mineralwasser|Sparkling water||1.0||0|ml|Sprudel, Sodawasser, soda water
white_wine|Weißwein|White wine|o|0.99||80|ml|trockener Weißwein, dry white wine
red_wine|Rotwein|Red wine|o|0.99||85|ml|trockener Rotwein, dry red wine
beer|Bier|Beer|og|1.0|500|43|ml|dunkles Bier, dark beer, lager, stout
rum|Rum|Rum|o|0.95||225|ml|brauner Rum, weißer Rum, white rum, dark rum
kirsch|Kirschwasser|Kirsch|o|0.95||225|ml|
pisco|Pisco|Pisco|o|0.95||225|ml|
rice_wine|Reiswein|Rice wine|o|1.0||130|tbsp|Shaoxing-Wein, Shaoxing wine, Sake, sake, Sherry, dry sherry
mirin|Mirin|Mirin|oc|1.1||240|tbsp|
port|Portwein|Port|o|1.0||155|ml|
amaretto|Amaretto|Amaretto|on|1.1||300|ml|
coffee|Kaffee|Coffee||1.0||2|ml|Espresso, espresso, strong coffee
black_tea|Schwarzer Tee|Black tea||||1|tsp|Tee, tea, Assamtee, tea leaves
orange_juice|Orangensaft|Orange juice||1.04||45|ml|
apple_juice|Apfelsaft|Apple juice||1.04||46|ml|
pineapple_juice|Ananassaft|Pineapple juice||1.05||53|ml|
cherry_juice|Kirschsaft|Cherry juice||1.04||55|ml|
cola|Cola|Cola|c|1.04||42|ml|`,
  other: `
baking_paper|Backpapier|Baking paper||||||parchment paper
kitchen_twine|Küchengarn|Kitchen twine||||||Rouladennadeln`,
};

function readTable(): BaseIngredient[] {
  return aisles.flatMap((aisle) =>
    table[aisle]
      .trim()
      .split('\n')
      .map((line): BaseIngredient => {
        const [mark, de, en, flags, density, piece, kcal, unit, aliases] = line.split('|');
        const key = mark!.replace(/^[!+]/, '');
        return {
          key,
          de: de!,
          en: en!,
          aliases: (aliases ?? '')
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean),
          aisle,
          flags: [...(flags ?? '')].map((letter) => flagLetters[letter]!),
          densityGPerMl: density ? Number(density) : null,
          pieceWeightG: piece ? Number(piece) : null,
          typicalEnergy: kcal
            ? { kcal: Number(kcal), per: unit === 'ml' ? 'ml' : 'g', isEstimate: true }
            : null,
          perishability: mark!.startsWith('!')
            ? 'high'
            : mark!.startsWith('+')
              ? 'low'
              : (perishability[aisle] ?? 'low'),
          defaultUnit: (unit || null) as Unit | null,
        };
      }),
  );
}
export const baseIngredients: readonly BaseIngredient[] = readTable();

/** Finds built-in entries by name, for diet checks before a household has its own catalog. */
export const baseIndex = new IngredientIndex(
  baseIngredients.map((entry) => ({
    ...entry,
    names: { de: entry.de, en: entry.en, aliases: entry.aliases },
  })),
);
