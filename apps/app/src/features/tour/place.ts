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
const GAP = 14;
export const AROUND = 6;
const EDGE = 3;
const RADIUS = 10;
/** Of long lists only the beginning is lit when the card has to stand above or below. */
const MOST = 0.44;

/** Whether a card this wide has room next to the part, such as beside a column. */
const fitsBeside = (part: Rect, screen: Size, cardWidth: number): boolean => {
  const needed = AROUND + GAP + cardWidth + GAP;
  return part.x >= needed || screen.width - (part.x + part.width) >= needed;
};

/** The lowest line the lit area may reach. */
const lowestLine = (part: Rect, screen: Size, cardWidth: number): number => {
  const edge = screen.height - EDGE;
  if (fitsBeside(part, screen, cardWidth)) return edge;
  return Math.min(edge, Math.max(EDGE, part.y - AROUND) + screen.height * MOST);
};

/** How high a part can be so that all of it is lit, seen from where it begins. */
export const mostLit = (part: Rect, screen: Size, cardWidth: number): number =>
  lowestLine(part, screen, cardWidth) - AROUND - part.y;

/** The lit area: a little larger than the part itself, with its whole outline on the screen. */
export function lit(part: Rect, screen: Size, cardWidth: number): Rect {
  const x = Math.max(EDGE, part.x - AROUND);
  const y = Math.max(EDGE, part.y - AROUND);
  const bottom = Math.min(part.y + part.height + AROUND, lowestLine(part, screen, cardWidth));
  return {
    x,
    y,
    width: Math.max(0, Math.min(screen.width - EDGE, part.x + part.width + AROUND) - x),
    height: Math.max(0, bottom - y),
  };
}

const within = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export type Side = 'below' | 'above' | 'right' | 'left';
export interface Place {
  left: number;
  top: number;
  /** Where the card stands as seen from the lit area, null when it points at nothing. */
  side: Side | null;
}

/**
 * Where the card goes: below or above the lit area, next to it when that is narrow and high, and
 * over it only without any room.
 */
export function placeCard(light: Rect | null, card: Size, screen: Size, insets: Edges): Place {
  const top = insets.top + GAP;
  const left = insets.left + GAP;
  const lowest = Math.max(top, screen.height - insets.bottom - GAP - card.height);
  const rightmost = Math.max(left, screen.width - insets.right - GAP - card.width);
  if (!light) {
    return {
      left: within((screen.width - card.width) / 2, left, rightmost),
      top: within((screen.height - card.height) / 2, top, lowest),
      side: null,
    };
  }
  const centered = within(light.x + (light.width - card.width) / 2, left, rightmost);
  const middle = within(light.y + (light.height - card.height) / 2, top, lowest);
  const below = light.y + light.height + GAP;
  const above = light.y - GAP - card.height;
  const right = light.x + light.width + GAP;
  const before = light.x - GAP - card.width;
  const places: (Place & { fits: boolean })[] = [
    { side: 'below', left: centered, top: below, fits: below <= lowest },
    { side: 'above', left: centered, top: above, fits: above >= top },
    { side: 'right', left: right, top: middle, fits: right <= rightmost },
    { side: 'left', left: before, top: middle, fits: before >= left },
  ];
  const isHigh = light.height > light.width / 2 && light.height > card.height / 2;
  if (isHigh) places.unshift(...places.splice(2));
  const place = places.find(({ fits }) => fits);
  return place
    ? { side: place.side, left: place.left, top: place.top }
    : { left: centered, top: lowest, side: null };
}

/** The tip of the card, inside it from its own corner: in the middle of what is lit. */
export function placePointer(place: Place, light: Rect, card: Size, size: number) {
  const { side, left, top } = place;
  const half = size / 2;
  const along = (start: number, length: number, from: number, whole: number) =>
    within(start + length / 2 - from, RADIUS + size, whole - RADIUS - size) - half;
  if (side === 'below' || side === 'above') {
    const x = along(light.x, light.width, left, card.width);
    return { left: x, top: side === 'below' ? -half : card.height - half };
  }
  const y = along(light.y, light.height, top, card.height);
  return { top: y, left: side === 'right' ? -half : card.width - half };
}

/** The outline of the lit area. */
export function lightPath({ x, y, width, height }: Rect): string {
  const r = Math.min(RADIUS, width / 2, height / 2);
  const corner = (dx: number, dy: number) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
  return [
    `M${x + r} ${y}h${width - 2 * r}${corner(r, r)}v${height - 2 * r}${corner(-r, r)}`,
    `h${2 * r - width}${corner(-r, -r)}v${2 * r - height}${corner(r, -r)}Z`,
  ].join('');
}

/** Everything except the lit area, for a shape filled by the even-odd rule. */
export const shadePath = (light: Rect | null, screen: Size): string =>
  `M0 0H${screen.width}V${screen.height}H0Z${light ? lightPath(light) : ''}`;
