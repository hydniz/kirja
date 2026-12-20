/** Frequent words, including those that are typical for recipes. Enough to tell languages apart. */
const words: Record<string, string> = {
  de: 'der die das und mit den dem ein eine einen in auf aus bei zu nicht ist für oder nach etwa minuten mehl zucker eier salz wasser butter milch zwiebel teig ofen backen kochen geben rühren schneiden lassen dann alles prise stück',
  en: 'the and with a an of to in on for until then into from or is it minutes flour sugar eggs salt water butter milk onion dough oven bake cook add stir cut let cup cups tbsp tsp pinch',
  fi: 'ja tai sekä noin kunnes että on ei vehnäjauhoja sokeria munaa suolaa vettä voita maitoa sipuli taikina uuni uunissa paista keitä lisää sekoita leikkaa anna minuuttia dl rkl tl',
  sv: 'och med en ett i på av till för inte är det sedan cirka minuter mjöl socker ägg salt vatten smör mjölk lök deg ugn ugnen grädda koka tillsätt rör skär låt dl msk tsk krm',
  da: 'og med en et i på af til for ikke er det derefter cirka minutter mel sukker æg salt vand smør mælk løg dej ovn ovnen bag kog tilsæt rør skær lad dl spsk tsk',
  nl: 'de het een en met van in op voor niet is of ongeveer minuten bloem suiker eieren zout water boter melk ui deeg oven bakken koken voeg roer snijd laat el tl snufje',
  fr: 'le la les et avec un une des de du dans sur pour pas est ou environ minutes farine sucre œufs oeufs sel eau beurre lait oignon pâte four cuire ajouter ajoutez mélanger mélangez couper laisser puis',
  it: 'il lo la gli le e con un una di del della in su per non è o circa minuti farina zucchero uova sale acqua burro latte cipolla impasto forno cuocere aggiungere aggiungete mescolare tagliare lasciare poi olio',
  es: 'el la los las y con un una de del en sobre para no es o unos minutos harina azúcar huevos sal agua mantequilla leche cebolla masa horno hornear cocinar añadir añade mezclar cortar dejar luego aceite',
  pt: 'o a os as e com um uma de do da em no na para não é ou cerca minutos farinha açúcar ovos sal água manteiga leite cebola massa forno assar cozinhar adicione misture corte deixe depois azeite',
  pl: 'i z ze w na do nie jest lub około minut mąka mąki cukier cukru jajka sól soli woda wody masło masła mleko mleka cebula ciasto piekarnik piec gotować dodać dodaj wymieszać pokroić łyżka łyżki szczypta',
  tr: 've ile bir bu için değil veya yaklaşık dakika un şeker yumurta tuz su tereyağı süt soğan hamur fırın fırında pişirin ekleyin karıştırın doğrayın bırakın sonra yemek kaşığı çay bardağı',
};
const sets = Object.entries(words).map(
  ([language, list]) => [language, new Set(list.split(' '))] as const,
);

/** The language a text is written in, or null when it is too short to tell. */
export function detectLanguage(text: string): string | null {
  const tokens = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const scores = sets
    .map(([language, known]) => ({
      language,
      hits: tokens.filter((token) => known.has(token)).length,
    }))
    .sort((a, b) => b.hits - a.hits);
  const [best, second] = scores;
  if (!best || !second || best.hits < 3 || best.hits < second.hits * 1.25) return null;
  return best.language;
}
