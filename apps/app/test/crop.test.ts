import { expect, test } from 'vitest';
import { cropOrNull, dragged, gripAt, turned, WHOLE } from '@/features/imports/crop';

const box = { width: 300, height: 400 };
const half = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 };

test('a finger only has to be near a corner or a side', () => {
  expect(gripAt(WHOLE, box, { x: 40, y: 50 })).toEqual({ x: -1, y: -1 });
  expect(gripAt(WHOLE, box, { x: 320, y: 200 })).toEqual({ x: 1, y: 0 });
  expect(gripAt(WHOLE, box, { x: 150, y: 390 })).toEqual({ x: 0, y: 1 });
  // Outside of a small frame, and in its middle.
  expect(gripAt(half, box, { x: 10, y: 390 })).toEqual({ x: -1, y: 1 });
  expect(gripAt(half, box, { x: 150, y: 200 })).toEqual({ x: 0, y: 0 });
});

test('the frame stays on the photo and never gets lost', () => {
  const corner = dragged(half, { x: -1, y: 1 }, { x: 0.125, y: 0.9 });
  expect(corner).toEqual({ x: 0.375, y: 0.25, width: 0.375, height: 0.75 });
  expect(dragged(half, { x: 0, y: 0 }, { x: 1, y: -1 })).toEqual({ ...half, x: 0.5, y: 0 });
  // Pulled past the other side.
  const small = dragged(half, { x: 1, y: 0 }, { x: -1, y: 0 });
  expect(small.width).toBeGreaterThan(0.05);
  expect(small.x).toBe(half.x);
});

test('a turn keeps what was chosen', () => {
  // The upper left quarter of the page is at the upper right after a turn to the right.
  const page = { turns: 0, crop: { x: 0, y: 0, width: 0.5, height: 0.25 } };
  const once = turned(page);
  expect(once).toEqual({ turns: 1, crop: { x: 0.75, y: 0, width: 0.25, height: 0.5 } });
  expect(turned(turned(turned(once)))).toEqual(page);
  expect(turned({ turns: 3, crop: null })).toEqual({ turns: 0, crop: null });
});

test('the whole page is no crop', () => {
  expect(cropOrNull(WHOLE)).toBeNull();
  expect(cropOrNull(half)).toBe(half);
});
