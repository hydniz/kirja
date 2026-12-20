import { expect, test } from 'vitest';
import { uuidv7 } from './uuid';

test('has the version 7 layout and sorts by time', () => {
  const random = new Uint8Array(10).fill(0xff);
  const id = uuidv7(1_797_778_577_123, random);
  expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16)).toBe(1_797_778_577_123);
  expect(uuidv7(1000, random) < uuidv7(1001, new Uint8Array(10))).toBe(true);
});
