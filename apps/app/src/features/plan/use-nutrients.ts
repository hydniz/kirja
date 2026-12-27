import type { Taster } from '@kirja/contracts';
import {
  addDays,
  daysUntil,
  ingredientLines,
  lackingIn,
  nutrientsOf,
  servingShare,
  type Nutrient,
} from '@kirja/core';
import { useMemo, useState } from 'react';
import { useLive } from '@/data/use-live';
import { useTasters } from '@/features/household/use-household';
import { useCandidates, type DishCandidate } from '@/features/pantry/use-pantry';
import { useIngredientFacts } from '@/features/recipes/use-recipe';
import { useUser } from '@/features/session/AppProvider';
import { useSettings, wantsNutrients } from '@/features/settings/use-settings';
import { readPreference, writePreference } from '@/lib/preferences';
import { useToday } from '@/lib/week';
import { loadVersions } from './dishes';
import { loadPlan } from './store';
import { conflictsOf, useCatalog, useShopper } from './use-plan';

/* What the plan of several weeks brings little of */

/** Mostly what was eaten, and the next days, so that a better plan is noticed at once. */
const DAYS_BACK = 21;
const DAYS_AHEAD = 6;
/** Someone who has read it does not want to read it again tomorrow. */
const QUIET_DAYS = 28;

const quietKey = (nutrient: Nutrient) => `nutrientHint.${nutrient}`;

export interface NutrientHints {
  lacking: Nutrient[];
  /** The reader as someone who eats along. */
  person: Taster;
  /** Says nothing about these for the next weeks. */
  dismiss: () => void;
}

/** Null when the reader turned it off or there is nothing to say. */
export function useNutrientHints(): NutrientHints | null {
  const settings = useSettings();
  const isWanted = settings !== undefined && wantsNutrients(settings);
  const shopper = useShopper();
  const { id: userId } = useUser();
  const catalog = useCatalog();
  const today = useToday();
  const tasters = useTasters(shopper?.householdId ?? '');
  const person = tasters?.find((taster) => taster.linkedUserId === userId);
  const [dismissedAt, setDismissedAt] = useState(0);
  const dishes = useLive(
    ['nutrients', isWanted, shopper?.householdId, person?.id, today],
    async (orm) => {
      if (!isWanted || !shopper || !person) return [];
      const from = addDays(today, -DAYS_BACK);
      const entries = await loadPlan(orm, shopper.householdId, from, addDays(today, DAYS_AHEAD));
      const own = entries.filter(
        ({ tasterIds }) => tasterIds.length === 0 || tasterIds.includes(person.id),
      );
      const versions = await loadVersions(orm, own);
      return own.map((entry) => ({ date: entry.date, version: versions.get(entry) ?? null }));
    },
  );
  const lacking = useMemo(
    () =>
      dishes && catalog
        ? lackingIn(
            dishes.map(({ date, version }) => ({
              date,
              nutrients: version && nutrientsOf(version, ingredientLines(version), catalog),
            })),
          )
        : [],
    [dishes, catalog],
  );
  const open = useMemo(
    () =>
      lacking.filter((nutrient) => {
        const quietSince = dismissedAt >= 0 ? readPreference(quietKey(nutrient)) : null;
        return !quietSince || daysUntil(today, quietSince) >= QUIET_DAYS;
      }),
    [lacking, today, dismissedAt],
  );
  if (!person || open.length === 0) return null;
  return {
    lacking: open,
    person,
    dismiss: () => {
      for (const nutrient of open) writePreference(quietKey(nutrient), today);
      setDismissedAt((count) => count + 1);
    },
  };
}

const HELPFUL = 4;
/** A dish that is meant to help should bring a good part of what a day needs. */
const MIN_SHARE: Record<Nutrient, number> = { omega3: 0.5, fiber: 0.25, iron: 0.25, calcium: 0.25 };

/** Recipes that bring a lot of something and suit the person. Undefined while they are loading. */
export function useHelpfulDishes(nutrient: Nutrient, person: Taster): DishCandidate[] | undefined {
  const candidates = useCandidates();
  const catalog = useCatalog();
  const factsOf = useIngredientFacts();
  if (!candidates || !catalog) return undefined;
  const seen = new Set<string>();
  return candidates
    .flatMap((dish) => {
      const serving = nutrientsOf(dish.version, ingredientLines(dish.version), catalog);
      const share = serving ? servingShare(serving, nutrient) : 0;
      return share >= MIN_SHARE[nutrient] ? [{ dish, share }] : [];
    })
    .sort((a, b) => b.share - a.share)
    .map(({ dish }) => dish)
    .filter(({ recipe, version }) => {
      if (seen.has(recipe.id)) return false;
      const conflicts = conflictsOf(version, [person], [person.id], recipe.dislikedBy, factsOf);
      if (conflicts.length > 0) return false;
      seen.add(recipe.id);
      return true;
    })
    .slice(0, HELPFUL);
}
