const words: Record<string, Record<string, string>> = {
  de: {
    g: 'Gramm',
    kg: 'Kilogramm',
    ml: 'Milliliter',
    cl: 'Zentiliter',
    dl: 'Deziliter',
    l: 'Liter',
    EL: 'Esslöffel',
    TL: 'Teelöffel',
    cm: 'Zentimeter',
    mm: 'Millimeter',
    'Min.': 'Minuten',
    Min: 'Minuten',
    'Std.': 'Stunden',
    'Sek.': 'Sekunden',
    'Pck.': 'Päckchen',
    'Stk.': 'Stück',
    '°C': 'Grad',
    '°F': 'Grad Fahrenheit',
  },
  en: {
    g: 'grams',
    kg: 'kilograms',
    ml: 'milliliters',
    cl: 'centiliters',
    dl: 'deciliters',
    l: 'liters',
    tbsp: 'tablespoons',
    tsp: 'teaspoons',
    oz: 'ounces',
    lb: 'pounds',
    cm: 'centimeters',
    in: 'inches',
    min: 'minutes',
    'min.': 'minutes',
    hr: 'hours',
    '°C': 'degrees Celsius',
    '°F': 'degrees Fahrenheit',
  },
};
const to: Record<string, string> = { de: 'bis', en: 'to' };
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Writes out short units and ranges, because a voice reads them letter by letter. */
export function spokenText(text: string, language: string): string {
  const code = language.split('-')[0]!;
  const units = words[code];
  if (!units) return text;
  const names = Object.keys(units).sort((a, b) => b.length - a.length);
  return text
    .replace(/(\d)\s?[-\u2012-\u2015]\s?(?=\d)/g, `$1 ${to[code]} `)
    .replace(
      new RegExp(
        `([\\d\\u00BC-\\u00BE\\u2150-\\u215E])\\s?(${names.map(escape).join('|')})(?!\\p{L})`,
        'gu',
      ),
      (_, amount: string, unit: string) => `${amount} ${units[unit]}`,
    );
}
