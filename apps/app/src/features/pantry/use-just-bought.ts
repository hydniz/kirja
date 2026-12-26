import type { PantryItem } from '@kirja/contracts';
import { parseIngredient } from '@kirja/core';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { useState } from 'react';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useCatalog } from '@/features/plan/use-plan';
import { usePantry } from './use-pantry';

/** So long after it was checked off a list, something is probably part of this purchase. */
const RECENT_MS = 3 * 24 * 60 * 60 * 1000;

interface Known {
  /** The same thing in the pantry. */
  existing: PantryItem | null;
  /** It came there with this purchase, because it was checked off the shopping list. */
  isThere: boolean;
}

/** Finds what a line of a purchase is in the pantry. Undefined while loading. */
export function useJustBought(
  householdId: string,
  language: string,
): ((text: string) => Known) | undefined {
  const catalog = useCatalog();
  const pantry = usePantry();
  const [since] = useState(() => Date.now() - RECENT_MS);
  const { shoppingItems } = tables;
  const checkedOff = useLive(['checkedOff', householdId], (orm) =>
    orm
      .select({ pantryItemId: shoppingItems.pantryItemId })
      .from(shoppingItems)
      .where(
        and(
          eq(shoppingItems.householdId, householdId),
          gt(shoppingItems.checkedAt, since),
          isNull(shoppingItems.deletedAt),
        ),
      ),
  );
  if (!pantry || !catalog || !checkedOff) return undefined;
  const bought = new Set(checkedOff.map((row) => row.pantryItemId));
  return (text) => {
    const { name } = parseIngredient(text, language);
    const { key } = catalog.find(name || text);
    const same = pantry.filter(({ product }) => product.key === key).map(({ item }) => item);
    const existing = same.find((item) => bought.has(item.id)) ?? same[0] ?? null;
    return { existing, isThere: existing !== null && bought.has(existing.id) };
  };
}
