import { getLocales } from 'expo-localization';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { readPreference, writePreference } from '@/lib/preferences';
import de from './de.json';
import en from './en.json';

export const languageChoices = ['system', 'de', 'en'] as const;
export type LanguageChoice = (typeof languageChoices)[number];

export function storedLanguage(): LanguageChoice {
  const stored = readPreference('language');
  return languageChoices.find((choice) => choice === stored) ?? 'system';
}

function resolve(choice: LanguageChoice): 'de' | 'en' {
  if (choice !== 'system') return choice;
  return getLocales()[0]?.languageCode === 'de' ? 'de' : 'en';
}

function applyToDocument(language: string) {
  // Screen readers and hyphenation on the web depend on the document language.
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}

export async function setLanguage(choice: LanguageChoice): Promise<void> {
  writePreference('language', choice);
  await i18next.changeLanguage(resolve(choice));
}

i18next.on('languageChanged', applyToDocument);
void i18next.use(initReactI18next).init({
  resources: { de: { translation: de }, en: { translation: en } },
  lng: resolve(storedLanguage()),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  initAsync: false,
});

export default i18next;

const forRecipes = new Map<string, typeof i18next>();

/**
 * Texts in the language of a recipe, so that its page reads in one language: headings, units,
 * oven modes and buttons. Languages the app is not translated into keep the app language.
 */
export function recipeTexts(language: string): typeof i18next {
  const base = language.split('-')[0]!;
  if (base !== 'de' && base !== 'en') return i18next;
  if (base === i18next.language) return i18next;
  let instance = forRecipes.get(base);
  if (!instance) {
    instance = i18next.createInstance();
    void instance.init({
      resources: { de: { translation: de }, en: { translation: en } },
      lng: base,
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
      initAsync: false,
    });
    forRecipes.set(base, instance);
  }
  return instance;
}
