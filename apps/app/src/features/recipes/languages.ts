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
