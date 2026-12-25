import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useShopper } from '@/features/plan/use-plan';
import { usualCurrency } from '@/lib/currency';

/** The currency prices are proposed in. */
export function useUsualCurrency(): string {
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
  return usualCurrency((rows ?? []).map((row) => row.price));
}
