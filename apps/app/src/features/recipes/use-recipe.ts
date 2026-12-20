import type { IngredientFlag, IngredientLine, RecipeVariant } from '@kirja/contracts';
import { flagsOf, type ConversionHints } from '@kirja/core';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useActiveHousehold } from '@/features/household/use-household';
import { useUser } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { loadRecipe, type RecipeData } from './queries';
import { baseIndex, FIRST_VARIANT, type Author } from './store';

/** Undefined while loading, null when the recipe is not on this device. */
export const useRecipe = (id: string): RecipeData | null | undefined =>
  useLive(['recipe', id], (orm) => loadRecipe(orm, id));

export function useAuthor(): Author {
  const { id } = useUser();
  return { userId: id, householdId: useActiveHousehold()?.id ?? null };
}

export interface IngredientFacts extends ConversionHints {
  flags: IngredientFlag[];
  indivisible: boolean;
}

/** What is known about an ingredient, from the catalog of a household or the built-in one. */
export function useIngredientFacts(): (line: IngredientLine) => IngredientFacts {
  const rows = useLive(['ingredients'], (orm) => orm.select().from(tables.ingredients));
  const byId = useMemo(() => new Map(rows?.map((row) => [row.id, row])), [rows]);
  return useCallback(
    (line) => {
      const entry = byId.get(line.ingredientId ?? '') ?? baseIndex.find(line.displayName);
      const flags = flagsOf(line.displayName, entry?.flags ?? []);
      return {
        flags,
        densityGPerMl: entry?.densityGPerMl,
        isLiquid: entry?.defaultUnit === 'ml' || entry?.defaultUnit === 'l',
        indivisible: entry?.flags.includes('egg') ?? false,
      };
    },
    [byId],
  );
}

/** Name of a variant in the language the recipe is shown in. */
export function useVariantName(data: RecipeData | null | undefined) {
  const { t } = useTranslation();
  const preferred = useSettings()?.recipeLanguages ?? [];
  /** Without a language: the first recipe language of the reader that has a name for it. */
  return (variant: RecipeVariant, language?: string): string => {
    const names = (data?.variantTranslations ?? []).filter(
      (row) => row.variantId === variant.id && row.name,
    );
    const wanted = language ? [language] : preferred;
    for (const candidate of wanted) {
      const translated = names.find((row) => row.language === candidate);
      if (translated) return translated.name;
    }
    return variant.name === FIRST_VARIANT ? t('recipe.original') : variant.name;
  };
}
