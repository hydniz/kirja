import type { Page } from './store';

/** Parts of the turned photo, from 0 to 1. */
export type Crop = NonNullable<Page['crop']>;

/** Which sides move: -1 the left or upper one, 1 the right or lower one, 0 none of the two. */
export interface Grip {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export const WHOLE: Crop = { x: 0, y: 0, width: 1, height: 1 };
const LEAST = 0.08;
/** How far inside the frame a side can still be taken, in pixels. */
const REACH = 72;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * What a finger takes hold of. Nobody has to hit a corner: a side counts from anywhere outside the
 * frame and from its outer third. The middle moves the frame.
 */
export function gripAt(crop: Crop, box: { width: number; height: number }, at: Point): Grip {
  const side = (value: number, start: number, size: number) => {
    const reach = Math.min(size / 3, REACH);
    return value < start + reach ? -1 : value > start + size - reach ? 1 : 0;
  };
  return {
    x: side(at.x, crop.x * box.width, crop.width * box.width),
    y: side(at.y, crop.y * box.height, crop.height * box.height),
  };
}

interface Point {
  x: number;
  y: number;
}

/** The frame after a finger has moved by this part of the photo. */
export function dragged(crop: Crop, grip: Grip, by: Point): Crop {
  const isMove = grip.x === 0 && grip.y === 0;
  const along = (start: number, size: number, side: -1 | 0 | 1, delta: number) => {
    const end = start + size;
    if (isMove) return [clamp(start + delta, 0, 1 - size), size] as const;
    if (side === -1) {
      const next = clamp(start + delta, 0, end - LEAST);
      return [next, end - next] as const;
    }
    return side === 1 ? ([start, clamp(end + delta, start + LEAST, 1) - start] as const) : null;
  };
  const [x, width] = along(crop.x, crop.width, grip.x, by.x) ?? [crop.x, crop.width];
  const [y, height] = along(crop.y, crop.height, grip.y, by.y) ?? [crop.y, crop.height];
  return { x, y, width, height };
}

/** Null when the frame leaves nothing out. */
export const cropOrNull = (crop: Crop): Crop | null =>
  crop.width > 0.99 && crop.height > 0.99 ? null : crop;

/** A quarter turn to the right. What was chosen stays chosen. */
export function turned<T extends Pick<Page, 'turns' | 'crop'>>(page: T): T {
  const { crop } = page;
  return {
    ...page,
    turns: (page.turns + 1) % 4,
    crop: crop && {
      x: Math.max(0, 1 - crop.y - crop.height),
      y: crop.x,
      width: crop.height,
      height: crop.width,
    },
  };
}
