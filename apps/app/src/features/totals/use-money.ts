import type { Money } from '@kirja/core';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { useMemo } from 'react';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useShopper } from '@/features/plan/use-plan';
import { useSettings } from '@/features/settings/use-settings';
import { usualCurrency } from '@/lib/currency';
import { useExchangeRates } from './rates';

function usePrices() {
  const householdId = useShopper()?.householdId ?? '';
  const { ingredients } = tables;
  const rows = useLive(['prices', householdId], (orm) =>
    orm
      .select({ price: ingredients.price })
      .from(ingredients)
      .where(
        and(
          eq(ingredients.householdId, householdId),
          isNotNull(ingredients.price),
          isNull(ingredients.deletedAt),
        ),
      ),
  );
  return (rows ?? []).flatMap((row) => row.price ?? []);
}

/** The currency of this person: as chosen in the settings, otherwise the one they probably use. */
export function useCurrency(): string {
  const prices = usePrices();
  return useSettings()?.currency ?? usualCurrency(prices);
}

/** The currency sums are shown in, with rates when there are prices in others. */
export function useMoney(): Money & { day: string | null } {
  const prices = usePrices();
  const currency = useSettings()?.currency ?? usualCurrency(prices);
  const { day, rates } = useExchangeRates(prices.some((price) => price.currency !== currency));
  return useMemo(() => ({ currency, rates, day }), [currency, rates, day]);
}
