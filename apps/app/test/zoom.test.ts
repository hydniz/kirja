import { expect, test } from 'vitest';
import { FITTED, MAX_ZOOM, moved, zoomedTo } from '@/features/photos/zoom-view';

const room = { width: 400, height: 800 };

test('what is under the finger stays there', () => {
  const at = { x: 300, y: 200 };
  const view = zoomedTo(FITTED, 2, at, room);
  // The point 100 right and 200 above the middle is drawn at the same place again.
  expect(100 * view.scale + view.x).toBe(100);
  expect(-200 * view.scale + view.y).toBe(-200);
  const closer = zoomedTo(view, 4, at, room);
  expect(100 * closer.scale + closer.x).toBe(100);
});

test('the photo never leaves the view', () => {
  const view = zoomedTo(FITTED, 2, { x: 200, y: 400 }, room);
  expect(moved(view, { x: 999, y: -999 }, room)).toEqual({ scale: 2, x: 200, y: -400 });
  expect(zoomedTo(moved(view, { x: 999, y: 0 }, room), 0.2, { x: 0, y: 0 }, room)).toEqual({
    scale: 1,
    x: 0,
    y: 0,
  });
  expect(zoomedTo(view, 99, { x: 200, y: 400 }, room).scale).toBe(MAX_ZOOM);
});
