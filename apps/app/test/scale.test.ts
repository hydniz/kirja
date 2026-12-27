import { displaySchema } from '@kirja/contracts';
import { expect, test } from 'vitest';
import { enlarged, scaled, scaleOf } from '@/theme/scale';

test('texts grow with the chosen size, titles half as much', () => {
  const scale = scaleOf(displaySchema.parse({ textSize: 'huge' }));
  expect(scaled(16, 1)).toBe(16);
  expect(scaled(16, scale)).toBe(23);
  expect(scaled(28, scale)).toBeLessThan(28 * scale);
  expect(scaled(28, scale)).toBeGreaterThan(28);
});

test('the lines of a text keep their distance', () => {
  const style = { fontSize: 16, lineHeight: 24 };
  expect(enlarged(style, 1)).toBe(style);
  const { fontSize, lineHeight } = enlarged(style, 1.2);
  expect(lineHeight / fontSize).toBeGreaterThanOrEqual(1.5);
});

test('unknown or broken options fall back to the design', () => {
  const plain = { textSize: 'normal', accent: 'red', contrast: false, calm: false, simple: false };
  expect(displaySchema.parse({ textSize: 'gigantic', contrast: 'yes' })).toEqual(plain);
});
