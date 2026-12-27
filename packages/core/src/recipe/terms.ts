/** Words of the kitchen that not everybody knows, each explained in one or two sentences. */
export interface CookingTerm {
  name: string;
  text: string;
}

type Entry = [pattern: string, name: string, text: string];

const german: Entry[] = [
  [
    'blanchier\\w*',
    'Blanchieren',
    'Kurz in kochendes Salzwasser geben und danach in eiskaltem Wasser abkühlen. So bleiben Farbe und Biss erhalten.',
  ],
  [
    'stocken|stockt|gestockte?n?',
    'Stocken',
    'Eine Masse mit Ei bei wenig Hitze stehen lassen, bis sie fest ist. Dabei nicht rühren.',
  ],
  [
    'unterheben|unterzuheben|untergehoben|unterhebt|unterziehen|untergezogen',
    'Unterheben',
    'Vorsichtig von unten nach oben mischen statt zu rühren. So bleibt die Luft in der Masse.',
  ],
  [
    'ablöschen|abzulöschen|abgelöscht',
    'Ablöschen',
    'Flüssigkeit in die heiße Pfanne gießen und den Bratensatz damit lösen.',
  ],
  [
    'anschwitzen|anzuschwitzen|angeschwitzt|glasig (?:dünsten|braten)',
    'Anschwitzen',
    'In wenig Fett bei mittlerer Hitze garen, ohne dass etwas braun wird. Zwiebeln werden dabei durchsichtig.',
  ],
  [
    '(?:an)?dünsten|(?:an)?gedünstet|andünsten|angedünstet',
    'Dünsten',
    'Mit wenig Fett oder Flüssigkeit bei milder Hitze garen, meist mit Deckel und ohne zu bräunen.',
  ],
  [
    'köcheln|köchelt|geköchelt',
    'Köcheln',
    'Knapp unter dem Kochen halten. Es steigen nur ab und zu kleine Blasen auf.',
  ],
  ['simmern|simmert', 'Simmern', 'Ganz leise ziehen lassen. Die Oberfläche bewegt sich kaum.'],
  [
    'reduzieren lassen|einreduzier\\w*|einkochen|eingekocht|einköcheln',
    'Einkochen',
    'Offen weiterkochen, bis Wasser verdampft ist. Die Soße wird dabei dicker und kräftiger.',
  ],
  ['passieren', 'Passieren', 'Durch ein feines Sieb streichen, damit nichts Grobes übrig bleibt.'],
  [
    'legier\\w*',
    'Legieren',
    'Eine Soße oder Suppe mit Eigelb und Sahne binden. Danach darf sie nicht mehr kochen.',
  ],
  [
    'marinier\\w*',
    'Marinieren',
    'In einer gewürzten Flüssigkeit ziehen lassen, damit der Geschmack aufgenommen wird.',
  ],
  ['mehlier\\w*', 'Mehlieren', 'In Mehl wenden und überschüssiges Mehl abklopfen.'],
  ['panier(?:en|t|te|ten)', 'Panieren', 'Nacheinander in Mehl, verquirltem Ei und Bröseln wenden.'],
  ['parier(?:en|t|te|ten)', 'Parieren', 'Sehnen, Haut und Fett vom Fleisch schneiden.'],
  [
    'pochier\\w*',
    'Pochieren',
    'In heißer Flüssigkeit, die nicht kocht, langsam gar ziehen lassen.',
  ],
  [
    'karamellisier\\w*',
    'Karamellisieren',
    'Zucker erhitzen, bis er schmilzt und goldbraun wird. Er wird sehr heiß.',
  ],
  [
    'flambier\\w*',
    'Flambieren',
    'Mit Alkohol übergießen und anzünden. Nie unter der laufenden Dunsthaube.',
  ],
  [
    'gratinier\\w*|überback(?:en|t)',
    'Überbacken',
    'Mit starker Hitze von oben backen, bis die Oberfläche braun und knusprig ist.',
  ],
  [
    'sautier\\w*',
    'Sautieren',
    'Kleine Stücke in wenig Fett bei starker Hitze kurz braten und dabei oft wenden.',
  ],
  [
    'schmoren|geschmort|schmort',
    'Schmoren',
    'Erst kräftig anbraten, dann mit etwas Flüssigkeit und Deckel lange sanft garen.',
  ],
  [
    'abschrecken|abzuschrecken|abgeschreckt',
    'Abschrecken',
    'Mit kaltem Wasser übergießen, damit das Garen sofort aufhört.',
  ],
  [
    'zur Rose abziehen',
    'Zur Rose abziehen',
    'Eine Creme im Wasserbad rühren, bis sie auf dem Löffel liegen bleibt und beim Anpusten Wellen wirft.',
  ],
  [
    'Wasserbad',
    'Wasserbad',
    'Eine Schüssel über einen Topf mit heißem Wasser stellen. Die Hitze kommt so nur sanft an.',
  ],
  [
    'blindbacken|blind backen|blindgebacken',
    'Blindbacken',
    'Teig ohne Füllung vorbacken, mit Backpapier und getrockneten Erbsen beschwert, damit er flach bleibt.',
  ],
  [
    'Stäbchenprobe',
    'Stäbchenprobe',
    'Ein Holzstäbchen in die Mitte des Kuchens stechen. Klebt kein Teig daran, ist er fertig.',
  ],
  [
    'al dente|bissfest',
    'Bissfest',
    'So gegart, dass die Mitte beim Kauen noch etwas Widerstand hat.',
  ],
  ['Julienne', 'Julienne', 'Sehr feine Streifen, etwa so dick wie ein Streichholz.'],
  ['Brunoise', 'Brunoise', 'Sehr feine, gleichmäßige Würfel.'],
  [
    'Mehlschwitze',
    'Mehlschwitze',
    'Butter schmelzen, Mehl einrühren und kurz erhitzen. Sie macht Soßen dick.',
  ],
  [
    'quellen|gequollen',
    'Quellen',
    'Stehen lassen, bis Flüssigkeit aufgesogen ist und alles weicher oder dicker wird.',
  ],
  ['tranchier\\w*', 'Tranchieren', 'Fleisch quer zur Faser in Scheiben schneiden.'],
  [
    'Zesten',
    'Zesten',
    'Feine Streifen von der äußeren Schale einer Zitrone oder Orange, ohne das bittere Weiße.',
  ],
  [
    'abschmecken|abzuschmecken',
    'Abschmecken',
    'Probieren und mit Salz, Pfeffer oder anderen Gewürzen nachhelfen.',
  ],
  [
    'Hefestück|Vorteig',
    'Vorteig',
    'Hefe mit etwas Mehl und Flüssigkeit verrühren und stehen lassen, bis sich Bläschen bilden.',
  ],
];

const english: Entry[] = [
  [
    'blanch(?:ed|ing)?',
    'Blanch',
    'Boil briefly in salted water, then cool in ice water. This keeps the color and the bite.',
  ],
  [
    'fold(?:ed|ing)? in|gently fold',
    'Fold in',
    'Mix gently from the bottom to the top instead of stirring. This keeps the air in the mixture.',
  ],
  [
    'deglaz(?:e|ed|ing)',
    'Deglaze',
    'Pour liquid into the hot pan and loosen what sticks to the bottom with it.',
  ],
  [
    'sweat(?:ed|ing)?',
    'Sweat',
    'Cook in a little fat at medium heat without browning. Onions turn see-through.',
  ],
  [
    'simmer(?:ed|ing|s)?',
    'Simmer',
    'Keep just below boiling. Only a few small bubbles rise now and then.',
  ],
  [
    'until reduced|reduced? by (?:half|a third)',
    'Reduce',
    'Keep cooking without a lid until water has evaporated. The sauce gets thicker and stronger.',
  ],
  ['poach(?:ed|ing)?', 'Poach', 'Cook slowly in hot liquid that does not boil.'],
  [
    'brais(?:e|ed|ing)',
    'Braise',
    'Brown well first, then cook gently for long with some liquid and a lid.',
  ],
  ['sear(?:ed|ing)?', 'Sear', 'Brown the outside quickly at high heat.'],
  [
    'saut[eé](?:ed|ing|ed)?|sautéed',
    'Sauté',
    'Fry small pieces in a little fat at high heat for a short time, turning them often.',
  ],
  ['dredg(?:e|ed|ing)', 'Dredge', 'Turn in flour and shake off what does not stick.'],
  [
    'bast(?:e|ed|ing)',
    'Baste',
    'Spoon the hot fat or juice from the pan over the food while it cooks.',
  ],
  [
    'carameli[sz](?:e|ed|ing)',
    'Caramelize',
    'Cook until sugar turns golden brown. Melted sugar gets very hot.',
  ],
  ['al dente', 'Al dente', 'Cooked so that the middle still has a little bite.'],
  ['julienned?', 'Julienne', 'Very thin strips, about as thick as a match.'],
  [
    'water bath|bain-marie|double boiler',
    'Water bath',
    'Put a bowl over a pot of hot water. The heat stays gentle this way.',
  ],
  [
    'blind[- ]bak(?:e|ed|ing)|bake blind',
    'Blind bake',
    'Bake a crust without filling, weighed down with paper and dried beans so that it stays flat.',
  ],
  [
    'knead(?:ed|ing)?',
    'Knead',
    'Press and fold the dough with your hands until it is smooth and stretches.',
  ],
  ['proof(?:ed|ing)?', 'Proof', 'Let the dough rest in a warm place until it has risen.'],
  [
    'zest(?:ed)?',
    'Zest',
    'The thin outer peel of a lemon or orange, without the bitter white part.',
  ],
  [
    'temper(?:ed|ing)?',
    'Temper',
    'Stir a little hot liquid into eggs or chocolate first, so that the heat comes slowly.',
  ],
  [
    'marinat(?:e|ed|ing)',
    'Marinate',
    'Leave in a seasoned liquid so that the food takes on the taste.',
  ],
  [
    'parboil(?:ed|ing)?',
    'Parboil',
    'Boil for a short time until half done. It is finished in another way.',
  ],
  ['soft peaks', 'Soft peaks', 'Whipped until tips form that bend over when you lift the whisk.'],
  ['stiff peaks', 'Stiff peaks', 'Whipped until tips stand up straight when you lift the whisk.'],
  ['roux', 'Roux', 'Melt butter, stir in flour and heat it briefly. It thickens sauces.'],
  ['broil(?:ed|ing)?', 'Broil', 'Cook with strong heat from above, like under a grill.'],
  [
    'scald(?:ed|ing)?',
    'Scald',
    'Heat milk until small bubbles show at the edge, just before it boils.',
  ],
];

const compile = (entries: Entry[]) => ({
  // Letters around the word are checked by hand, \b does not know umlauts.
  pattern: new RegExp(
    `(?<!\\p{L})(?:${entries.map(([pattern]) => `(${pattern.replaceAll('\\w', '\\p{L}')})`).join('|')})(?!\\p{L})`,
    'giu',
  ),
  terms: entries.map(([, name, text]): CookingTerm => ({ name, text })),
});
const lists = { de: compile(german), en: compile(english) };

export type TermPart = { text: string; term: CookingTerm | null };

/** Cuts a text at the words Kirja can explain. Languages without a list stay in one piece. */
export function splitTerms(text: string, language: string): TermPart[] {
  const list = lists[language.split('-')[0] as keyof typeof lists] as
    (typeof lists)['de'] | undefined;
  if (!list) return [{ text, term: null }];
  const parts: TermPart[] = [];
  let position = 0;
  for (const match of text.matchAll(list.pattern)) {
    const index = match.slice(1).findIndex((group) => group !== undefined);
    if (match.index > position) parts.push({ text: text.slice(position, match.index), term: null });
    parts.push({ text: match[0], term: list.terms[index]! });
    position = match.index + match[0].length;
  }
  if (position < text.length) parts.push({ text: text.slice(position), term: null });
  return parts;
}
