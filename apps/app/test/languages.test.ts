import { expect, test } from 'vitest';
import { followAppLanguage } from '@/features/recipes/languages';

test('recipes follow the language of the app unless another order was chosen', () => {
  expect(followAppLanguage(['en'], 'en', 'de')).toEqual(['de', 'en']);
  expect(followAppLanguage(['en', 'fi', 'de'], 'en', 'de')).toEqual(['de', 'en', 'fi']);
  expect(followAppLanguage(['fi', 'en'], 'en', 'de')).toEqual(['fi', 'en']);
  expect(followAppLanguage(['en'], 'en', 'en')).toEqual(['en']);
});
