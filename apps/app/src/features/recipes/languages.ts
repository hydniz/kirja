/** Offered first, in this order. Recipes in other languages keep theirs. */
export const commonLanguages = [
  'de',
  'en',
  'fi',
  'fr',
  'it',
  'es',
  'pt',
  'nl',
  'sv',
  'da',
  'nb',
  'pl',
  'cs',
  'sk',
  'hu',
  'ro',
  'hr',
  'sr',
  'sl',
  'bg',
  'el',
  'tr',
  'uk',
  'ru',
  'et',
  'lv',
  'lt',
  'ar',
  'fa',
  'hi',
  'ja',
  'ko',
  'zh',
  'th',
  'vi',
];

/** The name of a language in the language of the reader. */
export function languageName(language: string, display: string): string {
  try {
    const name = new Intl.DisplayNames([display], { type: 'language' }).of(language);
    if (name) return name;
  } catch {
    // Some engines know only a few languages.
  }
  return language.toUpperCase();
}

/**
 * Recipe languages after the language of the app changed. Whoever read recipes in the old
 * language of the app now gets the new one first; an order they chose otherwise stays.
 */
export function followAppLanguage(
  languages: readonly string[],
  before: string,
  after: string,
): string[] {
  if (before === after || (languages.length > 0 && languages[0] !== before)) return [...languages];
  return [after, ...languages.filter((language) => language !== after)];
}
