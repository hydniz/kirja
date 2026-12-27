import type { ShoppingItem } from '@kirja/contracts';
import { learnOrder, tripsOf } from '@kirja/core';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { useState } from 'react';
import type { Orm } from '@/data/database';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useCatalog } from '@/features/plan/use-plan';
import { readPreference, writePreference } from '@/lib/preferences';
import { useNow } from '@/lib/use-now';
import { completeOrder, type Shopping } from './use-shopping';

/** Stores are rebuilt now and then. */
const LOOKS_BACK = 90 * 24 * 60 * 60 * 1000;

/** What was checked off in a store, also what has left the list since then. */
export const loadChecked = async (
  orm: Orm,
  listId: string,
  storeId: string | null,
  since: number,
): Promise<ShoppingItem[]> => {
  const { shoppingItems } = tables;
  return (await orm
    .select()
    .from(shoppingItems)
    .where(
      and(
        eq(shoppingItems.listId, listId),
        storeId === null ? isNull(shoppingItems.storeId) : eq(shoppingItems.storeId, storeId),
        gt(shoppingItems.checkedAt, since),
      ),
    )) as ShoppingItem[];
};

/**
 * The way people really take through their store, when it differs from the list. Trips from before
 * the last change of the store do not count, or an order made by hand would be questioned at once.
 */
export function useLearnedOrder(shopping: Shopping | undefined) {
  const catalog = useCatalog();
  const now = useNow(5 * 60 * 1000);
  const list = shopping?.list ?? null;
  const store = shopping?.stores.find(({ id }) => id === list?.storeId) ?? null;
  const key = `walk:${store?.id ?? list?.id ?? ''}`;
  const [declined, setDeclined] = useState<Record<string, number>>({});
  const declinedAt = declined[key] ?? (Number(readPreference(key)) || 0);
  const since = Math.max(now - LOOKS_BACK, store?.updatedAt ?? 0, declinedAt);
  // Without the time, or every look at the clock would ask the database again.
  const from = Math.max(store?.updatedAt ?? 0, declinedAt);
  const checked = useLive(['walk', list?.id, store?.id, from], async (orm) =>
    list ? loadChecked(orm, list.id, store?.id ?? null, from) : [],
  );
  if (!shopping || !catalog || !checked || checked.length === 0) return null;
  const trips = tripsOf(
    checked
      .filter((item) => item.checkedAt! > since)
      .map((item) => ({
        aisle:
          item.aisle === 'other' ? catalog.find(item.text, item.ingredientId).aisle : item.aisle,
        at: item.checkedAt!,
        by: item.checkedBy,
      })),
    now,
  );
  const order = learnOrder(completeOrder(store?.aisleOrder ?? []), trips);
  if (!order) return null;
  return {
    order,
    store,
    decline: () => {
      const at = Date.now();
      writePreference(key, String(at));
      setDeclined({ ...declined, [key]: at });
    },
  };
}
