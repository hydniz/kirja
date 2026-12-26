import type { Rect } from '@/ui';

export interface Size {
  width: number;
  height: number;
}
export interface Edges {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Between the light and the card, and between both and the edge of the screen. */
const GAP = 12;
const AROUND = 6;
/** Of long lists only the beginning is lit, the card needs room too. */
const MOST = 0.5;

/** The lit area: a little larger than the part itself and never beyond the screen. */
export function lit(part: Rect, screen: Size): Rect {
  const x = Math.max(0, part.x - AROUND);
  const y = Math.max(0, part.y - AROUND);
  const bottom = Math.min(screen.height, part.y + part.height + AROUND, y + screen.height * MOST);
  return {
    x,
    y,
    width: Math.max(0, Math.min(screen.width, part.x + part.width + AROUND) - x),
    height: Math.max(0, bottom - y),
  };
}

const within = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** Where the card goes: below, above or beside the lit area, and over it only without any room. */
export function placeCard(light: Rect | null, card: Size, screen: Size, insets: Edges) {
  const top = insets.top + GAP;
  const left = insets.left + GAP;
  const lowest = Math.max(top, screen.height - insets.bottom - GAP - card.height);
  const rightmost = Math.max(left, screen.width - insets.right - GAP - card.width);
  if (!light) {
    return {
      left: within((screen.width - card.width) / 2, left, rightmost),
      top: within((screen.height - card.height) / 2, top, lowest),
    };
  }
  const centered = within(light.x + (light.width - card.width) / 2, left, rightmost);
  const below = light.y + light.height + GAP;
  if (below <= lowest) return { left: centered, top: below };
  const above = light.y - GAP - card.height;
  if (above >= top) return { left: centered, top: above };
  const beside = within(light.y, top, lowest);
  const right = light.x + light.width + GAP;
  if (right <= rightmost) return { left: right, top: beside };
  const before = light.x - GAP - card.width;
  if (before >= left) return { left: before, top: beside };
  return { left: centered, top: lowest };
}

const RADIUS = 10;

/** Everything except the lit area, for a shape filled by the even-odd rule. */
export function shadePath(light: Rect | null, screen: Size): string {
  const all = `M0 0H${screen.width}V${screen.height}H0Z`;
  if (!light) return all;
  const { x, y, width, height } = light;
  const r = Math.min(RADIUS, width / 2, height / 2);
  const corner = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return [
    all,
    `M${x + r} ${y}h${width - 2 * r}${corner(r, r)}v${height - 2 * r}${corner(-r, r)}`,
    `h${2 * r - width}${corner(-r, -r)}v${2 * r - height}${corner(r, -r)}Z`,
  ].join('');
}
