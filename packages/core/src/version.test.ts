import { expect, test } from 'vitest';
import { compareVersions } from './version';

test.each([
  ['1.0.0', '1.0.0', 0],
  ['1.2.0', '1.10.0', -1],
  ['2.0.0', '1.9.9', 1],
  ['1.0', '1.0.0', 0],
  ['1.0.1-beta.2', '1.0.1', 0],
])('compares %s with %s', (a, b, expected) => {
  expect(Math.sign(compareVersions(a, b))).toBe(expected);
});
