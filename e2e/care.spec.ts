import type { Page } from '@playwright/test';
import { answerWith, expect, photo, signUp, test, withAi, writePancakes } from './support';

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name }).filter({ visible: true });
const dialog = (page: Page) => page.getByRole('dialog');
/** Sheets slide in, a picture before that shows them half way. */
async function picture(page: Page, name: string) {
  await page.waitForTimeout(500);
  await page.screenshot({ path: `test-results/screens/${name}.png` });
}

async function keep(page: Page, name: string, more?: () => Promise<void>) {
  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog(page).getByRole('textbox').first().fill(name);
  await more?.();
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

test('staples go on the list, a look through the pantry clears it up', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await keep(page, '1 l milk', async () => {
    await dialog(page).getByRole('switch', { name: 'Always keep at home' }).click();
  });
  await expect(page.getByText('there', { exact: true })).toBeVisible();
  await keep(page, '200 g feta', async () => {
    await dialog(page)
      .getByRole('button', { name: /^Best before/ })
      .click();
    await dialog(page).getByRole('button', { name: 'Previous month' }).click();
    await dialog(page)
      .getByRole('button', { name: /\b15\b/ })
      .click();
  });

  await page.getByRole('button', { name: 'Staples: Add' }).click();
  await dialog(page).getByLabel('Name').fill('Flour');
  await dialog(page).getByLabel('Buy more below').fill('500');
  await picture(page, 'staple-form');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('missing', { exact: true })).toBeVisible();
  await picture(page, 'pantry-staples');

  await button(page, 'Check 1 thing').click();
  await expect(dialog(page).getByText(/^expired on/)).toBeVisible();
  await picture(page, 'pantry-review');
  await dialog(page).getByRole('button', { name: 'Feta: Gone' }).click();
  await expect(dialog(page).getByText('All checked')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('1 thing removed')).toBeVisible();

  await page.goto('/shopping');
  await expect(page.getByText('Flour').first()).toBeVisible();
  await expect(page.getByText('Milk')).toBeHidden();
});

test('photos of a package fill in energy, price and nutrients', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await answerWith(page, {
    isFood: true,
    kcalPer100: 352,
    per: 'g',
    fromLabel: true,
    proteinG: 12.5,
    fatG: 1.2,
    carbsG: 71,
    packageAmount: 500,
    packageUnit: 'g',
  });
  await page.goto('/settings/catalog?search=Honey');
  await page.getByText('Honey', { exact: true }).last().click();
  await dialog(page).getByRole('button', { name: 'Fill in' }).click();
  await dialog(page).getByRole('button', { name: 'From photos' }).click();
  const chooser = page.waitForEvent('filechooser');
  await dialog(page).getByRole('button', { name: 'Choose', exact: true }).click();
  await (await chooser).setFiles([await photo(), await photo()]);
  await expect(dialog(page).getByRole('button', { name: 'Read photos' })).toBeEnabled();
  await picture(page, 'food-photos');
  await dialog(page).getByRole('button', { name: 'Read photos' }).click();
  await expect(dialog(page).getByLabel('kcal')).toHaveValue('352');
  await expect(dialog(page).getByLabel('Protein g')).toHaveValue('12.5');
  await picture(page, 'food-facts');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toBeHidden();
  await page.getByText('Honey', { exact: true }).last().click();
  await expect(dialog(page).getByText('12.5 g')).toBeVisible();
  await picture(page, 'food-kept');
});

test('duplicates are merged one by one and can be taken back', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await page.goto('/settings/catalog');
  for (const name of ['Zatar', 'Mountain blend', 'White powder']) {
    await button(page, /^Ingredient$/).click();
    await dialog(page).getByRole('textbox').first().fill(name);
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(dialog(page)).toBeHidden();
  }
  await answerWith(page, {
    pairs: [
      { name: 'Mountain blend', sameAs: 'Zatar' },
      { name: 'White powder', sameAs: 'Flour' },
    ],
  });
  await button(page, 'Find duplicates').click();
  await expect(dialog(page).getByText('is the same as Zatar')).toBeVisible();
  await picture(page, 'duplicates');
  await dialog(page).getByRole('button', { name: 'White powder: Keep apart' }).click();
  await dialog(page).getByRole('button', { name: 'Mountain blend: Merge' }).click();
  await expect(dialog(page).getByText('No duplicates found')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Mountain blend')).toBeHidden();
  await expect(page.getByText('1 ingredient merged')).toBeVisible();
  await button(page, 'Undo').click();
  await expect(page.getByText('Mountain blend')).toBeVisible();
});

test('gaps in a recipe are filled as accepted', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await answerWith(page, {
    changes: [
      {
        target: 'step',
        targetId: '',
        action: 'add',
        text: 'Sprinkle with sugar.',
        reason: 'No step uses the sugar.',
      },
      {
        target: 'title',
        targetId: '',
        action: 'change',
        text: 'Crepes',
        reason: 'The batter is thin.',
      },
    ],
    fields: [
      { field: 'prepMin', value: '25', reason: 'Mixing and frying.' },
      { field: 'difficulty', value: 'easy', reason: 'Nothing can go wrong.' },
      { field: 'category', value: 'breakfast', reason: 'Often eaten in the morning.' },
    ],
  });
  await button(page, 'More').first().click();
  await dialog(page).getByText('Find gaps and mistakes').click();
  await button(page, 'Check').click();
  await expect(page.getByRole('heading', { name: 'Corrections' })).toBeVisible();
  await page.getByRole('checkbox', { name: /The batter is thin/ }).click();
  await picture(page, 'corrections');
  await button(page, 'Save as version').click();
  await expect(page.getByRole('heading', { name: 'Pancakes' })).toBeVisible();
  await expect(
    page.getByText('Sprinkle with sugar.').filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(page.getByText('25 min').filter({ visible: true }).first()).toBeVisible();
  await picture(page, 'corrected');
});

test('a sentence in the search becomes filters', async ({ page }) => {
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await button(page, 'My recipes').click();
  await dialog(page).getByText('Kirja').click();
  await answerWith(page, {
    search: '',
    minMinutes: null,
    maxMinutes: 120,
    difficulties: [],
    dietTags: [],
    withIngredients: ['lentil'],
    withoutIngredients: ['chili'],
    categories: [],
    minRating: null,
    cooked: 'all',
    inSeason: false,
  });
  const search = page.getByLabel('Search', { exact: true });
  await search.fill('lentils');
  await expect(button(page, 'Turn into filters')).toBeHidden();
  await search.fill('something quick with lentils, not spicy');
  await picture(page, 'search-words');
  await button(page, 'Turn into filters').click();
  await expect(search).toHaveValue('');
  await expect(page.getByRole('link', { name: /lentil/i }).first()).toBeVisible();
  await picture(page, 'search-filtered');
  await button(page, /filter/i)
    .last()
    .click();
  await expect(dialog(page).getByLabel('Contains')).toHaveValue('lentil');
  await dialog(page).getByRole('switch', { name: 'In season now' }).scrollIntoViewIfNeeded();
  await picture(page, 'filter-season');
});

test('a spoken question while cooking gets a short answer', async ({ page }) => {
  // A browser that understands speech, but only with the help of its maker.
  await page.addInitScript(() => {
    class Speech {
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      static available = () => Promise.resolve('unavailable');
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: 'Can I use water instead of milk' }]] });
          this.onend?.();
        }, 300);
      }
      stop() {
        this.onend?.();
      }
    }
    Object.assign(window, { SpeechRecognition: Speech });
  });
  await withAi(page);
  await signUp(page, 'Cook', 'en');
  await writePancakes(page);
  await answerWith(page, { answer: 'Yes, use 300 ml of water and a spoon of oil.' });
  await button(page, 'Cook').first().click();
  await button(page, 'Start').click();
  await button(page, 'Ask a question').click();
  await expect(dialog(page).getByText('Question about step 1')).toBeVisible();
  await button(page, 'Speak').click();
  await expect(dialog(page).getByText(/^This device does not recognize speech/)).toBeVisible();
  await picture(page, 'question-consent');
  await button(page, 'Agree').click();
  await expect(dialog(page).getByText(/^Yes, use 300 ml/)).toBeVisible();
  await expect(dialog(page).getByLabel('Question')).toHaveValue('Can I use water instead of milk');
  await picture(page, 'question-answer');
});

test('the plan says what has to begin the evening before', async ({ page }) => {
  await signUp(page, 'Cook', 'en');
  await writePancakes(page, 'Whisk everything and chill overnight.\nFry for 2 minutes.');
  await keep(page, '300 g salmon');
  await page.goto('/');
  await page.getByText('Pancakes').first().click();
  await button(page, 'Plan').first().click();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long' }).format(tomorrow);
  if (weekday === 'Monday') await dialog(page).getByRole('button', { name: 'Next week' }).click();
  await dialog(page)
    .getByRole('radio', { name: new RegExp(`^${weekday}`) })
    .click();
  await dialog(page).getByRole('button', { name: 'Plan', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  await page.goto('/plan');
  const hint = page.getByText('Today for Pancakes tomorrow: Whisk everything');
  await expect(hint).toBeVisible();
  await picture(page, 'plan-ahead');
  await button(page, 'Done').click();
  await expect(hint).toBeHidden();
  await page.goto('/settings/reminders');
  await page.getByRole('switch', { name: 'Remind on the evening before' }).click();
  await page.getByRole('switch', { name: 'Remind on the evening before' }).scrollIntoViewIfNeeded();
  await picture(page, 'settings-ahead');
});
