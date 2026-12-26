import type { IngredientLine, PantryItem, Step } from '@kirja/contracts';
import { expect, test } from 'vitest';
import { stepAhead, toThaw } from './ahead';
import { ProductCatalog } from './products';

const step = (text: string, hours: number | null, kind: 'passive' | 'active' = 'passive') => ({
  id: text,
  text,
  timers:
    hours === null
      ? []
      : ([
          { id: 't', label: '', durationSec: hours * 3600, maxDurationSec: null, kind },
        ] satisfies Step['timers']),
});

test('long waiting has to begin the day before', () => {
  const soak = step('Die Kichererbsen einweichen.', 12);
  const cook = step('Weich kochen.', 1, 'active');
  expect(stepAhead([soak, cook], 'dinner')).toBe(soak.text);
  expect(stepAhead([cook], 'dinner')).toBeNull();
  // Two hours of rising fit before dinner, but not before breakfast.
  const rise = step('Den Teig gehen lassen.', 2);
  expect(stepAhead([rise], 'dinner')).toBeNull();
  expect(stepAhead([rise], 'breakfast')).toBe(rise.text);
  // Several waits add up, and the first one tells what to begin with.
  const chill = step('Kalt stellen.', 5);
  expect(stepAhead([rise, cook, chill], 'dinner')).toBe(rise.text);
});

test('words count too, and how long something keeps does not', () => {
  const before = step('Am Vortag die Brühe ansetzen.', null);
  expect(stepAhead([step('Würfeln.', null), before], 'dinner')).toBe(before.text);
  expect(stepAhead([step('Prepare it the day before.', null)], 'lunch')).not.toBeNull();
  expect(stepAhead([step('Keeps in the fridge for 3 days.', 72)], 'dinner')).toBeNull();
});

test('what lies only in the freezer has to thaw', () => {
  const catalog = new ProductCatalog([], 'de');
  const line = (displayName: string, quantity: number) =>
    ({ displayName, quantity, unit: 'g', ingredientId: null }) as unknown as IngredientLine;
  const dish = {
    ...{ planEntryId: null, recipeId: '', versionId: '', title: '', factor: 1 },
    lines: [line('Hackfleisch', 500), line('Erbsen', 200)],
  };
  const item = (text: string, quantity: number | null, location: PantryItem['location']) =>
    ({ id: text, text, quantity, unit: 'g', location, ingredientId: null }) as PantryItem;
  const names = (pantry: PantryItem[]) => toThaw(dish, pantry, catalog).map(({ name }) => name);
  const frozen = [item('Hackfleisch', 500, 'freezer'), item('Erbsen', 500, 'freezer')];
  expect(names(frozen)).toEqual(['Hackfleisch']);
  expect(names([...frozen, item('Hackfleisch', 500, 'fridge')])).toEqual([]);
  expect(names([...frozen, item('Hackfleisch', 100, 'fridge')])).toEqual(['Hackfleisch']);
  expect(names([item('Hackfleisch', 500, 'fridge')])).toEqual([]);
});
