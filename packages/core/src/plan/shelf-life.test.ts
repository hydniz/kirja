import { expect, test } from 'vitest';
import { ProductCatalog } from './products';
import { expectedExpiry } from './shelf-life';

const catalog = new ProductCatalog([], 'de');
const expiry = (name: string, location: 'fridge' | 'freezer' | 'pantry', isOpen = false) =>
  expectedExpiry(catalog.find(name), location, '2026-12-30', isOpen);

test('fresh things get a date by what they are and where they lie', () => {
  expect(expiry('Lachs', 'fridge')).toBe('2026-12-31');
  expect(expiry('Hackfleisch', 'fridge')).toBe('2027-01-01');
  expect(expiry('Milch', 'fridge')! > expiry('Hackfleisch', 'fridge')!).toBe(true);
  expect(expiry('Hackfleisch', 'freezer')).toBe('2027-03-30');
  expect(expiry('Milch', 'fridge', true)! < expiry('Milch', 'fridge')!).toBe(true);
});

test('what keeps for long, or what nobody knows, gets none', () => {
  expect(expiry('Mehl', 'pantry')).toBeNull();
  expect(expiry('Salz', 'pantry', true)).toBeNull();
  expect(expiry('Zaubertrank', 'fridge')).toBeNull();
});
