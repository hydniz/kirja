import {
  ingredientLines,
  totalsOf,
  type RecipeCosts,
  type RecipeSort,
  type RecipeSummary,
} from '@kirja/core';
import { and, inArray, isNull } from 'drizzle-orm';
import { useMemo } from 'react';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useCatalog } from '@/features/plan/use-plan';
import { useMoney } from '@/features/totals/use-money';

/** A sum that lacks more than a quarter of the ingredients would only look cheap or light. */
const isComparable = ({ counted, missing }: { counted: number; missing: readonly string[] }) =>
  counted > 0 && missing.length * 3 <= counted;

export interface CostList {
  costs: ReadonlyMap<string, RecipeCosts>;
  currency: string;
}

const none: ReadonlyMap<string, RecipeCosts> = new Map();

/** Price and energy of one serving. Only worked out while the list is sorted by them. */
export function useCosts(
  sort: RecipeSort,
  summaries: readonly RecipeSummary[] | undefined,
): CostList {
  const isWanted = sort === 'price' || sort === 'energy';
  const catalog = useCatalog();
  const money = useMoney();
  const { recipeVersions } = tables;
  const wanted = isWanted ? (summaries ?? []).map(({ versionId }) => versionId) : [];
  const versions = useLive(['costs', wanted.join()], async (orm) => {
    const found = [];
    for (let start = 0; start < wanted.length; start += 500) {
      const rows = await orm
        .select({
          id: recipeVersions.id,
          servings: recipeVersions.servings,
          ingredientGroups: recipeVersions.ingredientGroups,
          steps: recipeVersions.steps,
        })
        .from(recipeVersions)
        .where(
          and(
            inArray(recipeVersions.id, wanted.slice(start, start + 500)),
            isNull(recipeVersions.deletedAt),
          ),
        );
      found.push(...rows);
    }
    return found;
  });
  const costs = useMemo(() => {
    if (!isWanted || !catalog || !versions || !summaries) return none;
    const byId = new Map(versions.map((version) => [version.id, version]));
    return new Map(
      summaries.flatMap(({ id, versionId }) => {
        const version = byId.get(versionId);
        if (!version || version.servings <= 0) return [];
        const { price, energy } = totalsOf(ingredientLines(version), 1, catalog, version, money);
        const isInMoney = price.currency === money.currency;
        return [
          [
            id,
            {
              price: isInMoney && isComparable(price) ? price.value / version.servings : null,
              kcal: isComparable(energy) ? energy.value / version.servings : null,
            },
          ] as const,
        ];
      }),
    );
  }, [isWanted, catalog, versions, summaries, money]);
  return { costs, currency: money.currency };
}
