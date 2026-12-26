import type { PantryItem } from '@kirja/contracts';
import { addDays } from './week';
import type { Product } from './products';

type Perishable = Pick<Product, 'aisle' | 'perishability'>;

/** Days something bought fresh usually keeps. Rather too short: better used early than spoiled. */
const inFridge: Record<string, Partial<Record<Product['perishability'], number>>> = {
  fish: { high: 1, medium: 7 },
  meat: { high: 2, medium: 7 },
  dairy: { high: 7, medium: 14 },
};
const inFridgeOtherwise = { high: 4, medium: 10 } as const;
const inCupboard = { high: 3, medium: 10 } as const;
const frozen: Record<string, number> = { meat: 90, fish: 90, bakery: 60 };
const FROZEN_OTHERWISE = 180;
/** Once it is open, whatever the package says. */
const OPEN = { high: 2, medium: 5 } as const;

/**
 * When something is probably no longer good, as a date. Null for what keeps so long that a guess
 * would only be in the way, and for things nobody has described.
 */
export function expectedExpiry(
  { aisle, perishability }: Perishable,
  location: PantryItem['location'],
  from: string,
  isOpen = false,
): string | null {
  if (aisle === 'other') return null;
  if (location === 'freezer') {
    if (perishability === 'low' && aisle !== 'frozen') return null;
    return addDays(from, frozen[aisle] ?? FROZEN_OTHERWISE);
  }
  if (perishability === 'low') return null;
  const closed =
    location === 'fridge'
      ? (inFridge[aisle]?.[perishability] ?? inFridgeOtherwise[perishability])
      : inCupboard[perishability];
  return addDays(from, isOpen ? Math.min(closed, OPEN[perishability]) : closed);
}
