import { IngredientIndex } from './match';
import type { IngredientFlag, Unit } from '@kirja/contracts';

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
 * key | German | English | flags | grams per ml | grams per piece | usual unit | aliases
 * Flags use the letters above. A "!" in front of the key means it spoils fast, a "+" that it keeps.
 */
const table: Record<Aisle, string> = {
  produce: `
+onion|Zwiebel|Onion||0.65|100||Zwiebeln, Gemüsezwiebel, Haushaltszwiebel, yellow onion, onions, white onion
+red_onion|Rote Zwiebel|Red onion||0.65|100||rote Zwiebeln, red onions
+shallot|Schalotte|Shallot|||30||Schalotten, shallots
!spring_onion|Frühlingszwiebel|Spring onion|||15||Frühlingszwiebeln, Lauchzwiebel, Lauchzwiebeln, scallion, scallions, green onion, green onions, spring onions
+garlic|Knoblauch|Garlic||0.6|5|clove|Knoblauchzehe, Knoblauchzehen, garlic clove, garlic cloves
+ginger|Ingwer|Ginger||0.5||g|frischer Ingwer, fresh ginger, ginger root
galangal|Galgant|Galangal|||30|g|Galgantwurzel
+potato|Kartoffel|Potato|c|0.65|120|g|Kartoffeln, festkochende Kartoffeln, mehligkochende Kartoffeln, vorwiegend festkochende Kartoffeln, potatoes, waxy potatoes, floury potatoes
+sweet_potato|Süßkartoffel|Sweet potato|c|0.6|250||Süßkartoffeln, sweet potatoes
+carrot|Karotte|Carrot||0.6|80||Karotten, Möhre, Möhren, carrots
+celeriac|Knollensellerie|Celeriac|||700|g|Sellerie, Sellerieknolle, celery root
celery|Staudensellerie|Celery|||50|stalk|Stangensellerie, Bleichsellerie, celery stalk, celery stalks, celery stick
+parsnip|Pastinake|Parsnip|||120||Pastinaken, parsnips
+parsley_root|Petersilienwurzel|Parsley root|||100||Petersilienwurzeln
+beetroot|Rote Bete|Beetroot|||150||rote Beete, beet, beets, beetroots
+kohlrabi|Kohlrabi|Kohlrabi|||300||
leek|Lauch|Leek|||200||Porree, Lauchstange, leeks
tomato|Tomate|Tomato||0.6|100||Tomaten, Strauchtomaten, Fleischtomaten, tomatoes
cherry_tomato|Kirschtomate|Cherry tomato||0.6|15|g|Kirschtomaten, Cocktailtomaten, Datteltomaten, cherry tomatoes
cucumber|Salatgurke|Cucumber|||400||Gurke, Gurken, Schlangengurke, cucumbers
bell_pepper|Paprika|Bell pepper|||160||Paprikaschote, Paprikaschoten, rote Paprika, gelbe Paprika, grüne Paprika, Spitzpaprika, red pepper, bell peppers, red bell pepper, green pepper, red peppers, green peppers, yellow peppers
chili|Chilischote|Chili|||10||Chili, Chilis, Chilischoten, Peperoni, chilli, chillies, chili pepper, red chili, green chili, jalapeño, jalapeños, jalapeno, chilies, chilis, red chilies, green chilies, grüne Chili, grüne Chilis, rote Chilis, Scotch bonnet chili, Scotch bonnet chilies
zucchini|Zucchini|Courgette|||220||courgettes, zucchinis
aubergine|Aubergine|Aubergine|||280||Auberginen, eggplant, eggplants, aubergines
+pumpkin|Kürbis|Pumpkin|||1000|g|Hokkaido, Hokkaidokürbis, Butternut, Butternusskürbis, butternut squash, squash
broccoli|Brokkoli|Broccoli|||400||Broccoli
cauliflower|Blumenkohl|Cauliflower|||800||
+white_cabbage|Weißkohl|White cabbage|||1200||Weißkraut, Kohl, cabbage, green cabbage
+red_cabbage|Rotkohl|Red cabbage|||1000||Rotkraut, Blaukraut
+savoy_cabbage|Wirsing|Savoy cabbage|||1000||Wirsingkohl
+pointed_cabbage|Spitzkohl|Pointed cabbage|||800||
kale|Grünkohl|Kale|||||cavolo nero, Schwarzkohl
brussels_sprouts|Rosenkohl|Brussels sprouts|||15|g|
chinese_cabbage|Chinakohl|Chinese cabbage|||800||napa cabbage
pak_choi|Pak Choi|Pak choi|||150||Pak Choy, bok choy
!spinach|Spinat|Spinach|||||Blattspinat, Babyspinat, baby spinach
!lettuce|Kopfsalat|Lettuce|||300|head|Salat, Blattsalat, Eisbergsalat, Romanasalat, romaine, romaine lettuce, iceberg lettuce, salad leaves
!lambs_lettuce|Feldsalat|Lamb's lettuce|||||Ackersalat
!rocket|Rucola|Rocket|||||Rauke, arugula
!mushroom|Champignon|Mushroom||0.3|15|g|Champignons, Pilze, Pilz, braune Champignons, button mushrooms, mushrooms, chestnut mushrooms
!shiitake|Shiitake|Shiitake|||15|g|Shiitakepilze, shiitake mushrooms
!asparagus|Spargel|Asparagus|||40|g|weißer Spargel, grüner Spargel, green asparagus
green_bean|Grüne Bohnen|Green beans|||||Buschbohnen, Prinzessbohnen, green bean, French beans
okra|Okra|Okra|||12|g|Okraschoten
fennel|Fenchel|Fennel|||250||Fenchelknolle, fennel bulb
radish|Radieschen|Radish|||10|bunch|radishes
+daikon|Rettich|Daikon|||400||Daikon Rettich
!corn_cob|Maiskolben|Corn on the cob|c||200||corn cobs, ear of corn, ears of corn
!bean_sprouts|Sojasprossen|Bean sprouts|||||Mungbohnensprossen, Sprossen, mung bean sprouts
!avocado|Avocado|Avocado|||170||Avocados
lemon|Zitrone|Lemon|||100||Zitronen, Bio-Zitrone, lemons, unwaxed lemon
lime|Limette|Lime|||70||Limetten, Bio-Limette, limes
orange|Orange|Orange|||180||Orangen, Bio-Orange, oranges
+lemon_juice|Zitronensaft|Lemon juice||1.03||ml|Saft einer Zitrone, juice of a lemon
+lime_juice|Limettensaft|Lime juice||1.03||ml|
+lemon_zest|Zitronenabrieb|Lemon zest||0.4|||Zitronenschale, Abrieb einer Zitrone, lemon peel, grated lemon zest
+apple|Apfel|Apple||0.5|170||Äpfel, säuerliche Äpfel, Boskoop, apples, cooking apples
pear|Birne|Pear|||180||Birnen, pears
!banana|Banane|Banana|c||120||Bananen, bananas
!plantain|Kochbanane|Plantain|c||250||Kochbananen, plantains
!strawberry|Erdbeere|Strawberry|||12|g|Erdbeeren, strawberries
!raspberry|Himbeere|Raspberry|||4|g|Himbeeren, raspberries
!blueberry|Heidelbeere|Blueberry|||1|g|Heidelbeeren, Blaubeeren, blueberries
!redcurrant|Johannisbeere|Redcurrant|||1|g|Johannisbeeren, rote Johannisbeeren, redcurrants, blackcurrants, schwarze Johannisbeeren
!cherry|Kirsche|Cherry|||8|g|Kirschen, Sauerkirschen, Süßkirschen, cherries, sour cherries
!plum|Zwetschge|Plum|||35|g|Zwetschgen, Pflaume, Pflaumen, plums
!peach|Pfirsich|Peach|||150||Pfirsiche, peaches
!apricot|Aprikose|Apricot|||45|g|Aprikosen, Marillen, apricots
!grape|Weintraube|Grape|||6|g|Weintrauben, Trauben, grapes
!mango|Mango|Mango|||300||Mangos, mangoes
pineapple|Ananas|Pineapple|||1200||
+pomegranate|Granatapfel|Pomegranate|||250||Granatapfelkerne, pomegranate seeds
rhubarb|Rhabarber|Rhubarb|||80|g|
!parsley|Petersilie|Parsley||0.1||bunch|glatte Petersilie, krause Petersilie, flat-leaf parsley, flat leaf parsley
!coriander_leaf|Koriander|Coriander leaves||0.1||bunch|Koriandergrün, frischer Koriander, cilantro, fresh coriander
!basil|Basilikum|Basil||0.1||bunch|Basilikumblätter, fresh basil, basil leaves
!thai_basil|Thai-Basilikum|Thai basil||0.1||bunch|
!dill|Dill|Dill||0.1||bunch|fresh dill
!chives|Schnittlauch|Chives||0.1||bunch|
!mint|Minze|Mint||0.1||bunch|Minzblätter, fresh mint, mint leaves
rosemary|Rosmarin|Rosemary||0.1||sprig|Rosmarinzweig
thyme|Thymian|Thyme||0.1||sprig|Thymianzweige, fresh thyme
sage|Salbei|Sage||0.1||leaf|Salbeiblätter, sage leaves
lemongrass|Zitronengras|Lemongrass|||20|stalk|
kaffir_lime_leaf|Limettenblatt|Lime leaf||||leaf|Limettenblätter, Kaffirlimettenblätter, lime leaves, makrut lime leaves
+horseradish|Meerrettich|Horseradish|||||Kren
!soup_greens|Suppengrün|Soup greens|||400|bunch|Suppengemüse`,
  bakery: `
bread|Brot|Bread|gc||50|slice|Weißbrot, Bauernbrot, Toastbrot, Toast, white bread, sourdough bread
gingerbread|Lebkuchen|Gingerbread|gc||50|g|Saucenlebkuchen, Soßenlebkuchen, plain gingerbread
roll|Brötchen|Bread roll|gc||60||Semmel, Semmeln, altbackene Brötchen, stale rolls, rolls
baguette|Baguette|Baguette|gc||250||
+breadcrumbs|Semmelbrösel|Breadcrumbs|gc|0.45||g|Paniermehl, Brösel, Panko, panko breadcrumbs
tortilla|Tortilla|Tortilla|gc||45||Tortillas, Weizentortillas, flour tortillas, Wraps
corn_tortilla|Maistortilla|Corn tortilla|c||25||Maistortillas, corn tortillas
pita|Pita|Pita|gc||70||Pitabrot, Fladenbrot, pita bread, flatbread
naan|Naan|Naan|gcdl||100||Naanbrot
burger_bun|Burgerbrötchen|Burger bun|gc||70||Burger Buns, burger buns
puff_pastry|Blätterteig|Puff pastry|gc||275|pack|
filo|Filoteig|Filo pastry|gc|||pack|Yufka, Yufkateig, phyllo
pizza_dough|Pizzateig|Pizza dough|gc|||g|
ladyfinger|Löffelbiskuit|Ladyfinger|gcea||8|g|Löffelbiskuits, ladyfingers, savoiardi`,
  meat: `
minced_beef|Rinderhackfleisch|Minced beef|ma|||g|Rinderhack, Hackfleisch vom Rind, Tatar, ground beef, beef mince
minced_mixed|Hackfleisch|Minced meat|ma|||g|gemischtes Hackfleisch, Hack, Schweinehackfleisch, ground pork, minced pork, mince, ground meat
minced_lamb|Lammhackfleisch|Minced lamb|ma|||g|ground lamb
beef|Rindfleisch|Beef|ma|||g|Rindergulasch, Rinderbraten, Rinderrouladen, Rouladen, Tafelspitz, Suppenfleisch, stewing beef, beef chuck, braising steak, beef brisket, Rinderbrust
beef_fillet|Rinderfilet|Beef fillet|ma|||g|beef tenderloin
beef_shin|Rinderwade|Beef shin|ma|||g|Wadschinken, shin of beef
beef_bones|Rinderknochen|Beef bones|ma|||g|Suppenknochen, Markknochen, marrow bones
rabbit|Kaninchen|Rabbit|ma||1400|g|Kaninchenfleisch, rabbit meat
steak|Steak|Steak|ma||220||Rumpsteak, Rindersteak, sirloin, sirloin steak, flank steak
pork|Schweinefleisch|Pork|ma|||g|Schweinebraten, Schweinenacken, Schweineschulter, pork shoulder, pork neck
pork_belly|Schweinebauch|Pork belly|ma|||g|
pork_fillet|Schweinefilet|Pork tenderloin|ma||450|g|pork fillet
schnitzel|Schnitzel|Cutlet|ma||150||Schweineschnitzel, Kalbsschnitzel, cutlets, veal cutlet, veal cutlets
kassler|Kasseler|Smoked pork loin|ma|||g|Kassler
veal|Kalbfleisch|Veal|ma|||g|
lamb|Lammfleisch|Lamb|ma|||g|Lammkeule, Lammschulter, lamb shoulder, leg of lamb
chicken|Hähnchen|Chicken|ma||1400||Huhn, Suppenhuhn, Brathähnchen, whole chicken
chicken_breast|Hähnchenbrust|Chicken breast|ma||180|g|Hähnchenbrustfilet, Hähnchenbrustfilets, Hühnerbrust, Hähnchenfleisch, chicken breasts, chicken breast fillet
chicken_thigh|Hähnchenschenkel|Chicken thigh|ma||180|g|Hähnchenkeule, Hähnchenkeulen, Hähnchenoberkeulen, chicken thighs, chicken legs, chicken drumsticks
turkey|Pute|Turkey|ma|||g|Putenbrust, Putenfleisch, turkey breast
duck|Ente|Duck|ma||2200||Entenbrust, duck breast
bacon|Speck|Bacon|ma||15|g|Bacon, Bauchspeck, Räucherspeck, Frühstücksspeck, Speckwürfel, Pancetta, Guanciale, streaky bacon, lardons
ham|Schinken|Ham|ma||20|g|Kochschinken, Schwarzwälder Schinken, Parmaschinken, Serrano, prosciutto, cooked ham
sausage|Bratwurst|Sausage|ma||100||Bratwürste, Würstchen, Wurst, Mettenden, Kochwurst, Pinkel, sausages
frankfurter|Wiener|Frankfurter|ma||50||Wiener Würstchen, Wienerle, Frankfurter Würstchen, frankfurters, hot dog sausages
chorizo|Chorizo|Chorizo|ma|||g|
corned_beef|Corned Beef|Corned beef|ma|||g|
gelatin|Gelatine|Gelatine|ma||2|leaf|Blattgelatine, gelatin, gelatine leaves
lard|Schmalz|Lard|ma|0.92||g|Schweineschmalz, Butterschmalz mit Speck`,
  fish: `
salmon|Lachs|Salmon|fa||150|g|Lachsfilet, Räucherlachs, smoked salmon, salmon fillet
cod|Kabeljau|Cod|fa||150|g|Kabeljaufilet, Dorsch, Seelachs, Seelachsfilet, cod fillet, pollock, haddock
white_fish|Fischfilet|White fish|fa||150|g|Fisch, weißes Fischfilet, white fish fillet, Zander
sea_bass|Wolfsbarsch|Sea bass|fa||300|g|Wolfsbarschfilet, sea bass fillet, Branzino
herring|Hering|Herring|fa||80|g|Matjes, Rollmops, Rollmöpse, Heringsfilets, herring fillets
+tuna|Thunfisch|Tuna|fa|||can|Thunfisch im eigenen Saft, canned tuna, tuna in brine
shrimp|Garnele|Prawn|fa||12|g|Garnelen, Shrimps, Krabben, shrimp, prawns
mussel|Miesmuschel|Mussel|fa||15|g|Muscheln, Miesmuscheln, mussels, clams
squid|Tintenfisch|Squid|fa|||g|Calamari, octopus, Oktopus
+anchovy|Sardelle|Anchovy|fa||4||Sardellen, Sardellenfilets, Anchovis, anchovies, anchovy fillets
+dried_shrimp|Getrocknete Garnelen|Dried shrimp|fa|||g|`,
  dairy: `
milk|Milch|Milk|adl|1.03||ml|Vollmilch, whole milk, lauwarme Milch, H-Milch
butter|Butter|Butter|adl|0.95||g|weiche Butter, kalte Butter, flüssige Butter, unsalted butter, softened butter, salted butter
+clarified_butter|Butterschmalz|Clarified butter|ad|0.92||g|Ghee, ghee
cream|Sahne|Cream|adl|1.0||ml|Schlagsahne, Schlagrahm, Rahm, Kochsahne, heavy cream, double cream, whipping cream, single cream
sour_cream|Saure Sahne|Sour cream|adl|1.02||g|Sauerrahm, soured cream
schmand|Schmand|Schmand|adl|1.02||g|
creme_fraiche|Crème fraîche|Crème fraîche|adl|1.0||g|
yogurt|Joghurt|Yogurt|adl|1.03||g|Naturjoghurt, griechischer Joghurt, plain yogurt, Greek yogurt, yoghurt
quark|Quark|Quark|adl|1.05||g|Magerquark, Speisequark, Topfen, curd cheese
buttermilk|Buttermilch|Buttermilk|adl|1.03||ml|
cream_cheese|Frischkäse|Cream cheese|adl|1.0||g|Doppelrahmfrischkäse
mascarpone|Mascarpone|Mascarpone|adl|1.0||g|
ricotta|Ricotta|Ricotta|adl|1.0||g|
mozzarella|Mozzarella|Mozzarella|adl||125|g|Büffelmozzarella
feta|Feta|Feta|adl|0.6|200|g|Fetakäse, Schafskäse, Hirtenkäse, feta cheese
parmesan|Parmesan|Parmesan|ad|0.45||g|Parmigiano, Grana Padano, Pecorino, parmesan cheese, pecorino romano
emmental|Emmentaler|Emmental|ad|0.45||g|geriebener Käse, Reibekäse, Käse, cheese, grated cheese, Swiss cheese
gruyere|Gruyère|Gruyère|ad|0.45||g|Greyerzer, Bergkäse, gruyere
cheddar|Cheddar|Cheddar|ad|0.45||g|cheddar cheese
gouda|Gouda|Gouda|ad|0.45||g|
halloumi|Halloumi|Halloumi|adl||225|g|
paneer|Paneer|Paneer|adl|||g|
queso_fresco|Queso fresco|Queso fresco|adl|||g|
egg|Ei|Egg|ae|1.03|55||Eier, Bio-Eier, Hühnerei, eggs, large eggs, large egg, beaten egg, verquirltes Ei
egg_yolk|Eigelb|Egg yolk|ae|1.03|18||Eigelbe, Dotter, egg yolks
egg_white|Eiweiß|Egg white|ae|1.03|35||Eiweiße, Eiklar, egg whites
yeast_fresh|Frische Hefe|Fresh yeast|||42|cube|Hefe, Hefewürfel, Würfel Hefe
vegan_butter|Vegane Butter|Vegan butter||0.95||g|Margarine, pflanzliche Butter, plant-based butter, margarine
oat_milk|Haferdrink|Oat milk|g|1.03||ml|Hafermilch, oat drink
soy_milk|Sojadrink|Soy milk||1.03||ml|Sojamilch, soya milk, Pflanzendrink, Pflanzenmilch, plant milk
almond_milk|Mandeldrink|Almond milk|n|1.03||ml|Mandelmilch
oat_cream|Haferkochcreme|Oat cream|g|1.0||ml|Hafersahne, Pflanzensahne, pflanzliche Sahne, plant cream, Sojasahne, soy cream
soy_yogurt|Sojajoghurt|Soy yogurt||1.03||g|veganer Joghurt, vegan yogurt
tofu|Tofu|Tofu|||200|g|Naturtofu, fester Tofu, firm tofu, Räuchertofu, smoked tofu, Seidentofu, silken tofu`,
  grains: `
flour|Weizenmehl|Flour|gc|0.53||g|Mehl, Weizenmehl Type 405, Weizenmehl Type 550, Mehl Type 405, plain flour, all-purpose flour, wheat flour, bread flour, strong white flour
spelt_flour|Dinkelmehl|Spelt flour|gc|0.53||g|Dinkelmehl Type 630
rye_flour|Roggenmehl|Rye flour|gc|0.5||g|Roggenmehl Type 1150
wholemeal_flour|Vollkornmehl|Wholemeal flour|gc|0.5||g|Weizenvollkornmehl, whole wheat flour
gluten_free_flour|Glutenfreies Mehl|Gluten-free flour|c|0.55||g|glutenfreie Mehlmischung, gluten-free flour blend, gluten free flour
rice_flour|Reismehl|Rice flour|c|0.6||g|Klebreismehl, glutinous rice flour
chickpea_flour|Kichererbsenmehl|Chickpea flour|c|0.4||g|gram flour, besan
buckwheat_flour|Buchweizenmehl|Buckwheat flour|c|0.5||g|
teff_flour|Teffmehl|Teff flour|c|0.6||g|Teff, teff
masa_harina|Masa Harina|Masa harina|c|0.48||g|
pasta|Nudeln|Pasta|gc|||g|Pasta, Penne, Rigatoni, Fusilli, Farfalle, Orecchiette, Tagliatelle, Linguine, Bucatini
macaroni|Makkaroni|Macaroni|gc|||g|elbow macaroni
spaghetti|Spaghetti|Spaghetti|gc|||g|
lasagna_sheets|Lasagneplatten|Lasagne sheets|gc||20|g|lasagna sheets, lasagna noodles
egg_noodles|Eiernudeln|Egg noodles|gcae|||g|Mie-Nudeln, Ramen-Nudeln, ramen noodles, Bandnudeln
rice_noodles|Reisnudeln|Rice noodles|c|||g|Glasnudeln, glass noodles, rice vermicelli
udon|Udon|Udon noodles|gc|||g|Udon-Nudeln
spaetzle|Spätzle|Spaetzle|gcae|||g|
gnocchi|Gnocchi|Gnocchi|gc|||g|
rice|Reis|Rice|c|0.85||g|Basmatireis, Jasminreis, Langkornreis, basmati rice, jasmine rice, long-grain rice, Naturreis, brown rice
risotto_rice|Risottoreis|Risotto rice|c|0.85||g|Arborio, Carnaroli, arborio rice
sushi_rice|Sushireis|Sushi rice|c|0.85||g|
short_grain_rice|Rundkornreis|Short-grain rice|c|0.85||g|Mittelkornreis
paella_rice|Paellareis|Paella rice|c|0.85||g|Bomba-Reis, bomba rice
pudding_rice|Milchreis|Pudding rice|c|0.85||g|
sticky_rice|Klebreis|Sticky rice|c|0.85||g|glutinous rice
rice_paper|Reispapier|Rice paper|c||10||Reispapierblätter, rice paper sheets
couscous|Couscous|Couscous|gc|0.75||g|
bulgur|Bulgur|Bulgur|gc|0.75||g|bulgur wheat
quinoa|Quinoa|Quinoa|c|0.75||g|
polenta|Polenta|Polenta|c|0.7||g|Maisgrieß, cornmeal, Maismehl
semolina|Hartweizengrieß|Semolina|gc|0.7||g|Grieß, Weichweizengrieß
pearl_barley|Graupen|Pearl barley|gc|0.8||g|Perlgraupen, barley
oats|Haferflocken|Rolled oats|gc|0.4||g|zarte Haferflocken, kernige Haferflocken, oats, porridge oats
red_lentils|Rote Linsen|Red lentils|c|0.8||g|red lentil
lentils|Linsen|Lentils|c|0.8||g|Tellerlinsen, Berglinsen, braune Linsen, grüne Linsen, brown lentils, green lentils, Belugalinsen, Puy lentils, Urdlinsen
split_peas|Schälerbsen|Split peas|c|0.8||g|getrocknete Erbsen, dried peas, yellow split peas
dried_chickpeas|Getrocknete Kichererbsen|Dried chickpeas|c|0.8||g|
dried_beans|Getrocknete Bohnen|Dried beans|c|0.8||g|dried black beans`,
  canned: `
canned_tomatoes|Dosentomaten|Canned tomatoes||1.03|400|can|gehackte Tomaten, geschälte Tomaten, stückige Tomaten, Tomaten aus der Dose, chopped tomatoes, tinned tomatoes, crushed tomatoes, whole peeled tomatoes
passata|Passierte Tomaten|Passata||1.03|500|ml|Tomatensauce, tomato sauce, strained tomatoes
tomato_paste|Tomatenmark|Tomato paste||1.1||tbsp|tomato purée, tomato puree
chickpeas|Kichererbsen|Chickpeas|c|0.7|400|can|garbanzo beans, canned chickpeas
kidney_beans|Kidneybohnen|Kidney beans|c|0.7|400|can|
white_beans|Weiße Bohnen|White beans|c|0.7|400|can|cannellini beans, Cannellini-Bohnen, Riesenbohnen, butter beans
black_beans|Schwarze Bohnen|Black beans|c|0.7|400|can|
corn|Mais|Sweetcorn|c|0.7|285|can|corn, corn kernels
coconut_milk|Kokosmilch|Coconut milk||0.97|400|ml|coconut cream, Kokoscreme
coconut_oil|Kokosöl|Coconut oil||0.92||g|
sauerkraut|Sauerkraut|Sauerkraut|||500|g|
pickle|Gewürzgurke|Gherkin|||40||Gewürzgurken, Essiggurken, Cornichons, Gurkenwasser, gherkins, pickles, pickled cucumber
caper|Kapern|Capers||0.6||tbsp|caper
olive|Oliven|Olives|||4|g|schwarze Oliven, grüne Oliven, Kalamata-Oliven, black olives, green olives, kalamata olives
sundried_tomato|Getrocknete Tomaten|Sun-dried tomatoes|||5|g|sundried tomatoes
applesauce|Apfelmus|Apple sauce||1.05||g|applesauce
jam|Konfitüre|Jam|c|1.3||g|Marmelade, Aprikosenkonfitüre, Preiselbeeren, apricot jam, Johannisbeergelee, lingonberry jam, redcurrant jelly
kimchi|Kimchi|Kimchi|f|||g|
nori|Nori|Nori|||3|sheet|Noriblätter, Algenblätter
kombu|Kombu|Kombu||||g|Kombu-Alge, kelp
vegetable_stock|Gemüsebrühe|Vegetable stock||1.0||ml|Gemüsefond, vegetable broth, Brühe, stock
chicken_stock|Hühnerbrühe|Chicken stock|ma|1.0||ml|Geflügelbrühe, Geflügelfond, chicken broth
beef_stock|Rinderbrühe|Beef stock|ma|1.0||ml|Fleischbrühe, Rinderfond, beef broth
veal_stock|Kalbsfond|Veal stock|ma|1.0||ml|
fish_stock|Fischfond|Fish stock|fa|1.0||ml|Fischbrühe
dashi|Dashi|Dashi|fa|1.0||ml|Dashibrühe, dashi stock`,
  baking: `
sugar|Zucker|Sugar|c|0.85||g|weißer Zucker, Feinzucker, caster sugar, granulated sugar, white sugar
brown_sugar|Brauner Zucker|Brown sugar|c|0.85||g|Rohrzucker, Rohrohrzucker, light brown sugar, dark brown sugar, palm sugar, Palmzucker
icing_sugar|Puderzucker|Icing sugar|c|0.5||g|Staubzucker, powdered sugar, confectioners' sugar
vanilla_sugar|Vanillezucker|Vanilla sugar|c|0.85|8|pack|
pearl_sugar|Hagelzucker|Pearl sugar|c|0.8||g|nibbed sugar
jam_sugar|Gelierzucker|Jam sugar|c|0.85||g|
vanilla|Vanilleschote|Vanilla pod|||3||Vanille, vanilla, vanilla bean, Vanillemark
vanilla_extract|Vanilleextrakt|Vanilla extract||0.9||tsp|Vanillearoma, vanilla essence
baking_powder|Backpulver|Baking powder||0.9|16|pack|Weinsteinbackpulver
locust_bean_gum|Johannisbrotkernmehl|Locust bean gum||0.6|||Carubin, carob gum
baking_soda|Natron|Baking soda||0.9||tsp|bicarbonate of soda, Natronpulver, Haushaltsnatron, bicarbonate
dry_yeast|Trockenhefe|Dried yeast||0.65|7|pack|dry yeast, instant yeast, active dry yeast, fast-action yeast
cornstarch|Speisestärke|Cornflour|c|0.55||g|Maisstärke, Stärke, cornstarch, corn starch
potato_starch|Kartoffelstärke|Potato starch|c|0.7||g|Kartoffelmehl
psyllium|Flohsamenschalen|Psyllium husk||0.35||g|gemahlene Flohsamenschalen, ground psyllium husk
cocoa|Kakaopulver|Cocoa powder||0.45||g|Backkakao, Kakao, cocoa
dark_chocolate|Zartbitterschokolade|Dark chocolate||||g|Schokolade, Zartbitterkuvertüre, Kuvertüre, chocolate, bittersweet chocolate, dunkle Schokolade, Mexican chocolate, Zartbitter
milk_chocolate|Vollmilchschokolade|Milk chocolate|adlc|||g|
white_chocolate|Weiße Schokolade|White chocolate|adlc|||g|weiße Kuvertüre
chocolate_chips|Schokotropfen|Chocolate chips|c|0.65||g|Schokoladentropfen, dark chocolate chips, semisweet chocolate chips
diastatic_malt|Backmalz|Diastatic malt|gc|0.6||tsp|Gerstenmalz, diastatic malt powder
custard_powder|Puddingpulver|Custard powder|c|0.6|37|pack|Vanillepuddingpulver
almond|Mandeln|Almonds|n|0.6|1|g|gemahlene Mandeln, Mandelblättchen, gehobelte Mandeln, Mandelstifte, ground almonds, flaked almonds, almond flour, sliced almonds
hazelnut|Haselnüsse|Hazelnuts|n|0.6|1|g|gemahlene Haselnüsse, ground hazelnuts
walnut|Walnüsse|Walnuts|n|0.5|4|g|Walnusskerne, pecans, Pekannüsse
cashew|Cashewkerne|Cashews|n|0.6|1.5|g|Cashews, cashew nuts
peanut|Erdnüsse|Peanuts|n|0.6|1|g|Erdnusskerne, roasted peanuts
pine_nut|Pinienkerne|Pine nuts|n|0.6||g|
pistachio|Pistazien|Pistachios|n|0.6||g|
sesame|Sesam|Sesame seeds||0.6||g|Sesamsamen, sesame
poppy_seed|Mohn|Poppy seeds||0.6||g|Blaumohn, gemahlener Mohn
sunflower_seed|Sonnenblumenkerne|Sunflower seeds||0.6||g|
pumpkin_seed|Kürbiskerne|Pumpkin seeds||0.6||g|
flaxseed|Leinsamen|Flaxseed||0.65||g|geschrotete Leinsamen, linseed, ground flaxseed
desiccated_coconut|Kokosraspel|Desiccated coconut||0.35||g|Kokosflocken, shredded coconut
raisin|Rosinen|Raisins|c|0.6||g|Sultaninen, Korinthen, sultanas, currants
barberry|Berberitzen|Barberries|c|0.5||g|getrocknete Berberitzen, dried barberries
date|Datteln|Dates|c||8|g|Medjool-Datteln, medjool dates
dried_apricot|Getrocknete Aprikosen|Dried apricots|c||7|g|
candied_peel|Zitronat|Candied peel|c|||g|Orangeat
honey|Honig|Honey|ac|1.4||tbsp|
maple_syrup|Ahornsirup|Maple syrup|c|1.32||tbsp|Agavendicksaft, agave syrup
sugar_beet_syrup|Zuckerrübensirup|Sugar beet syrup|c|1.4||tbsp|Rübenkraut, Melasse, molasses, golden syrup, treacle`,
  spices: `
salt|Salz|Salt||1.2||g|Meersalz, Speisesalz, sea salt, table salt, fine salt, kosher salt, coarse salt, grobes Salz
pepper|Pfeffer|Pepper||0.5||tsp|schwarzer Pfeffer, weißer Pfeffer, Pfeffer aus der Mühle, black pepper, white pepper, ground black pepper, freshly ground pepper
peppercorn|Pfefferkörner|Peppercorns||0.6||tsp|schwarze Pfefferkörner, black peppercorns
salt_and_pepper|Salz und Pfeffer|Salt and pepper|||||Pfeffer und Salz, Salz Pfeffer
paprika_powder|Paprikapulver|Paprika powder||0.45||tsp|edelsüßes Paprikapulver, Paprika edelsüß, Rosenpaprika, geräuchertes Paprikapulver, sweet paprika, smoked paprika, ground paprika
cayenne|Cayennepfeffer|Cayenne pepper||0.4||tsp|cayenne
chili_flakes|Chiliflocken|Chili flakes||0.4||tsp|red pepper flakes, chilli flakes, Chilipulver, chili powder
gochugaru|Gochugaru|Gochugaru||0.4||tbsp|koreanische Chiliflocken, Korean chili flakes
cumin|Kreuzkümmel|Cumin||0.45||tsp|gemahlener Kreuzkümmel, Cumin, ground cumin, cumin seeds, Kreuzkümmelsamen
coriander_seed|Koriandersamen|Coriander seeds||0.4||tsp|gemahlener Koriander, ground coriander
turmeric|Kurkuma|Turmeric||0.6||tsp|gemahlene Kurkuma, ground turmeric
curry_powder|Currypulver|Curry powder||0.5||tsp|Curry
garam_masala|Garam Masala|Garam masala||0.45||tsp|
cinnamon|Zimt|Cinnamon||0.5||tsp|gemahlener Zimt, ground cinnamon
cinnamon_stick|Zimtstange|Cinnamon stick|||4||Zimtstangen, cinnamon sticks
cardamom|Kardamom|Cardamom||0.4||tsp|gemahlener Kardamom, Kardamomkapseln, ground cardamom, cardamom pods
clove_spice|Gewürznelken|Cloves||0.4|||Nelken, Nelke, whole cloves, ground cloves
nutmeg|Muskatnuss|Nutmeg||0.45||pinch|Muskat, geriebene Muskatnuss, grated nutmeg
allspice|Piment|Allspice||0.4||tsp|Pimentkörner, allspice berries
star_anise|Sternanis|Star anise|||2||
fennel_seed|Fenchelsamen|Fennel seeds||0.4||tsp|
anise|Anis|Aniseed||0.4||tsp|Anissamen
caraway|Kümmel|Caraway||0.45||tsp|Kümmelsamen, caraway seeds
juniper|Wacholderbeeren|Juniper berries||0.35|0.2||Wacholderbeere
bay_leaf|Lorbeerblatt|Bay leaf|||0.2||Lorbeerblätter, Lorbeer, bay leaves
oregano|Oregano|Oregano||0.2||tsp|getrockneter Oregano, dried oregano
dried_thyme|Getrockneter Thymian|Dried thyme||0.25||tsp|
marjoram|Majoran|Marjoram||0.2||tsp|getrockneter Majoran
italian_herbs|Italienische Kräuter|Italian herbs||0.2||tsp|Kräuter der Provence, herbes de Provence, mixed herbs
saffron|Safran|Saffron||||pinch|Safranfäden, saffron threads
fenugreek|Bockshornklee|Fenugreek||0.6||tsp|fenugreek seeds, Bockshornkleesamen
fenugreek_leaves|Bockshornkleeblätter|Fenugreek leaves||0.2||tsp|getrocknete Bockshornkleeblätter, dried fenugreek leaves, Kasuri Methi, kasuri methi
five_spice|Fünf-Gewürze-Pulver|Five-spice powder||0.5||tsp|Fünf-Gewürz-Pulver, five spice
mustard_seed|Senfkörner|Mustard seeds||0.7||tsp|Senfsaat, brown mustard seeds, black mustard seeds
sumac|Sumach|Sumac||0.5||tsp|
zaatar|Zaatar|Za'atar||0.4||tsp|
ras_el_hanout|Ras el Hanout|Ras el hanout||0.45||tsp|
berbere|Berbere|Berbere||0.45||tsp|
sichuan_pepper|Szechuanpfeffer|Sichuan pepper||0.35||tsp|Sichuanpfeffer, Sichuan peppercorns
curry_leaf|Curryblätter|Curry leaves||||leaf|
dried_chili|Getrocknete Chili|Dried chili|||3||getrocknete Chilischoten, dried chilies, dried chillies, ancho chili, ancho chilies, Ancho-Chili, Mulato-Chili, Mulato-Chilis, mulato chilies, Pasilla-Chili, Pasilla-Chilis, pasilla chilies, dried mulato chilies, dried pasilla chilies, getrocknete Mulato-Chilis, getrocknete Pasilla-Chilis
gingerbread_spice|Lebkuchengewürz|Gingerbread spice||0.5||tsp|
pretzel_lye|Natronlauge|Lye||||g|Brezellauge
tamarind|Tamarindenpaste|Tamarind paste||1.2||tbsp|Tamarinde, tamarind`,
  sauces: `
olive_oil|Olivenöl|Olive oil||0.92||tbsp|natives Olivenöl, extra virgin olive oil
vegetable_oil|Pflanzenöl|Vegetable oil||0.92||tbsp|Öl, Rapsöl, Sonnenblumenöl, neutrales Öl, Bratöl, Frittieröl, oil, rapeseed oil, canola oil, sunflower oil, neutral oil, oil for frying
sesame_oil|Sesamöl|Sesame oil||0.92||tbsp|geröstetes Sesamöl, toasted sesame oil
palm_oil|Rotes Palmöl|Red palm oil||0.92||tbsp|palm oil
vinegar|Essig|Vinegar||1.01||tbsp|Weißweinessig, Apfelessig, Branntweinessig, white wine vinegar, apple cider vinegar, white vinegar, Rotweinessig, red wine vinegar
balsamic|Balsamico|Balsamic vinegar||1.1||tbsp|Balsamicoessig, Aceto balsamico
rice_vinegar|Reisessig|Rice vinegar||1.01||tbsp|
mustard|Senf|Mustard||1.05||tsp|mittelscharfer Senf, Dijonsenf, Dijon mustard, süßer Senf
ketchup|Ketchup|Ketchup|c|1.15||tbsp|Tomatenketchup
mayonnaise|Mayonnaise|Mayonnaise|ae|0.95||tbsp|Mayo, mayo
soy_sauce|Sojasauce|Soy sauce|g|1.15||tbsp|Sojasoße, helle Sojasauce, dunkle Sojasauce, light soy sauce, dark soy sauce
tamari|Tamari|Tamari||1.15||tbsp|
kecap_manis|Kecap Manis|Kecap manis|gc|1.3||tbsp|süße Sojasauce, sweet soy sauce
fish_sauce|Fischsauce|Fish sauce|fa|1.2||tbsp|Fischsoße
oyster_sauce|Austernsauce|Oyster sauce|fag|1.2||tbsp|Austernsoße
hoisin|Hoisinsauce|Hoisin sauce|gc|1.2||tbsp|
worcester|Worcestersauce|Worcestershire sauce|fa|1.1||tsp|Worcestersoße
miso|Miso|Miso||1.1||tbsp|Misopaste, miso paste, white miso, helles Miso
gochujang|Gochujang|Gochujang|gc|1.2||tbsp|
doubanjiang|Doubanjiang|Doubanjiang|g|1.2||tbsp|Chili-Bohnen-Paste, chili bean paste
curry_paste|Currypaste|Curry paste|f|1.1||tbsp|rote Currypaste, grüne Currypaste, red curry paste, green curry paste
harissa|Harissa|Harissa||1.0||tsp|
aji_amarillo|Aji Amarillo|Aji amarillo||1.0||tbsp|Aji-Amarillo-Paste, aji amarillo paste
tahini|Tahini|Tahini||1.0||tbsp|Tahin, Sesampaste, Sesammus, sesame paste
peanut_butter|Erdnussbutter|Peanut butter|n|1.05||tbsp|Erdnussmus
tabasco|Tabasco|Hot sauce||1.0||dash|Chilisauce, sriracha, Sriracha, chili sauce
pomegranate_molasses|Granatapfelsirup|Pomegranate molasses|c|1.3||tbsp|`,
  snacks: `
crisps|Kartoffelchips|Crisps|c|||g|potato chips
tortilla_chips|Tortillachips|Tortilla chips|c|||g|Nachos, nachos
biscuit|Butterkekse|Biscuits|gcad||5|g|Kekse, Spekulatius, graham crackers, digestive biscuits`,
  frozen: `
frozen_peas|Erbsen|Peas|c|0.6||g|TK-Erbsen, tiefgekühlte Erbsen, frozen peas, garden peas
frozen_berries|Beerenmischung|Mixed berries|||||Beeren, rote Beeren, gemischte Beeren, TK-Beeren, berries, red berries, mixed berries, frozen berries
fries|Pommes frites|Oven chips|c|||g|Pommes, French fries, fries, chips
ice_cream|Vanilleeis|Vanilla ice cream|adlc|0.55||g|Eis, ice cream
ice_cubes|Eiswürfel|Ice cubes|||20||Crushed Ice, crushed ice, ice`,
  drinks: `
water|Wasser|Water||1.0||ml|lauwarmes Wasser, kaltes Wasser, kochendes Wasser, warm water, cold water, boiling water, lukewarm water, ice water, Eiswasser
sparkling_water|Mineralwasser|Sparkling water||1.0||ml|Sprudel, Sodawasser, soda water
white_wine|Weißwein|White wine|o|0.99||ml|trockener Weißwein, dry white wine
red_wine|Rotwein|Red wine|o|0.99||ml|trockener Rotwein, dry red wine
beer|Bier|Beer|og|1.0|500|ml|dunkles Bier, dark beer, lager, stout
rum|Rum|Rum|o|0.95||ml|brauner Rum, weißer Rum, white rum, dark rum
kirsch|Kirschwasser|Kirsch|o|0.95||ml|
pisco|Pisco|Pisco|o|0.95||ml|
rice_wine|Reiswein|Rice wine|o|1.0||tbsp|Shaoxing-Wein, Shaoxing wine, Sake, sake, Sherry, dry sherry
mirin|Mirin|Mirin|oc|1.1||tbsp|
port|Portwein|Port|o|1.0||ml|
amaretto|Amaretto|Amaretto|on|1.1||ml|
coffee|Kaffee|Coffee||1.0||ml|Espresso, espresso, strong coffee
black_tea|Schwarzer Tee|Black tea||||tsp|Tee, tea, Assamtee, tea leaves
orange_juice|Orangensaft|Orange juice||1.04||ml|
apple_juice|Apfelsaft|Apple juice||1.04||ml|
pineapple_juice|Ananassaft|Pineapple juice||1.05||ml|
cherry_juice|Kirschsaft|Cherry juice||1.04||ml|
cola|Cola|Cola|c|1.04||ml|`,
  other: `
baking_paper|Backpapier|Baking paper|||||parchment paper
kitchen_twine|Küchengarn|Kitchen twine|||||Rouladennadeln`,
};

function readTable(): BaseIngredient[] {
  return aisles.flatMap((aisle) =>
    table[aisle]
      .trim()
      .split('\n')
      .map((line): BaseIngredient => {
        const [mark, de, en, flags, density, piece, unit, aliases] = line.split('|');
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
