import type { PantryItem, Staple } from '@kirja/contracts';
import { daysUntil } from './leftovers';
import { convertMeasure, toMeasure, type Product } from './products';

type Amount = Pick<PantryItem, 'quantity' | 'unit'>;

export type Supply = 'enough' | 'low' | 'missing';

/** Whether enough of something that should always be there is at home. */
export function supplyOf(product: Product, staple: Staple, there: readonly Amount[]): Supply {
  const items = there.filter(({ quantity }) => quantity === null || quantity > 0);
  if (items.length === 0) return 'missing';
  if (staple.quantity === null) return 'enough';
  const wanted = toMeasure(staple.quantity, staple.unit);
  let sum = 0;
  for (const { quantity, unit } of items) {
    // Nobody counted, or it cannot be compared: it is there, more cannot be said.
    if (quantity === null) return 'enough';
    const value = convertMeasure(toMeasure(quantity, unit), wanted.kind, product);
    if (value === null) return 'enough';
    sum += value;
  }
  return sum < wanted.value - 1e-6 ? 'low' : 'enough';
}

/** Days after which something is probably used up or spoiled. */
const keepsFor = {
  fridge: { high: 5, medium: 21, low: 60 },
  pantry: { high: 7, medium: 30, low: 180 },
  freezer: { high: 180, medium: 180, low: 180 },
} as const;
const OPENED = { high: 4, medium: 14, low: 90 } as const;

export type Doubt = 'expired' | 'opened' | 'old';

/**
 * Why something is probably no longer there, null when nothing speaks for it. `touchedOn` is the
 * day it came or its amount last changed. A look at it counts like new.
 */
export function doubtAbout(
  item: Pick<PantryItem, 'location' | 'expiresOn' | 'openedOn' | 'checkedOn'> &
    Partial<Pick<PantryItem, 'expiresIsGuess'>>,
  perishability: Product['perishability'],
  touchedOn: string,
  today: string,
): Doubt | null {
  const { location, expiresOn, openedOn, checkedOn } = item;
  const since = (day: string) => daysUntil(today, checkedOn && checkedOn > day ? checkedOn : day);
  if (expiresOn && expiresOn < today && (!checkedOn || checkedOn <= expiresOn)) {
    return item.expiresIsGuess ? 'old' : 'expired';
  }
  if (openedOn && location !== 'freezer' && since(openedOn) > OPENED[perishability]) {
    return 'opened';
  }
  // A date in the future says more than a guess.
  if (expiresOn && expiresOn >= today) return null;
  return since(touchedOn) > keepsFor[location][perishability] ? 'old' : null;
}
