import { expect, test } from 'vitest';
import { ProductCatalog } from './products';
import { doubtAbout, supplyOf } from './staples';

const catalog = new ProductCatalog([], 'de');

test('something is missing, low or enough', () => {
  const flour = catalog.find('Mehl');
  const always = { quantity: null, unit: null };
  const half = { quantity: 500, unit: 'g' as const };
  expect(supplyOf(flour, always, [])).toBe('missing');
  expect(supplyOf(flour, always, [{ quantity: 10, unit: 'g' }])).toBe('enough');
  expect(supplyOf(flour, half, [{ quantity: 0, unit: 'g' }])).toBe('missing');
  expect(supplyOf(flour, half, [{ quantity: 0.4, unit: 'kg' }])).toBe('low');
  const packages = [
    { quantity: 0.4, unit: 'kg' as const },
    { quantity: 100, unit: 'g' as const },
  ];
  expect(supplyOf(flour, half, packages)).toBe('enough');
  // What nobody counted, or what cannot be compared, counts as enough.
  expect(supplyOf(flour, half, [{ quantity: null, unit: null }])).toBe('enough');
  expect(supplyOf(flour, half, [{ quantity: 1, unit: 'can' }])).toBe('enough');
});

test('what is probably no longer there', () => {
  const item = { location: 'fridge' as const, expiresOn: null, openedOn: null, checkedOn: null };
  const today = '2026-12-25';
  expect(doubtAbout(item, 'high', '2026-12-21', today)).toBeNull();
  expect(doubtAbout(item, 'high', '2026-12-19', today)).toBe('old');
  expect(doubtAbout({ ...item, checkedOn: '2026-12-24' }, 'high', '2026-12-01', today)).toBeNull();
  expect(doubtAbout({ ...item, expiresOn: '2026-12-30' }, 'high', '2026-12-01', today)).toBeNull();
  const expired = { ...item, expiresOn: '2026-12-20' };
  expect(doubtAbout(expired, 'low', '2026-12-19', today)).toBe('expired');
  expect(
    doubtAbout({ ...expired, checkedOn: '2026-12-25' }, 'low', '2026-12-19', today),
  ).toBeNull();
  // A guess that is over says only that it is probably gone.
  expect(doubtAbout({ ...expired, expiresIsGuess: true }, 'high', '2026-12-19', today)).toBe('old');
  const opened = { ...item, openedOn: '2026-12-01', expiresOn: '2027-02-01' };
  expect(doubtAbout(opened, 'medium', '2026-12-01', today)).toBe('opened');
  expect(doubtAbout({ ...opened, location: 'freezer' }, 'medium', '2026-12-01', today)).toBeNull();
});
