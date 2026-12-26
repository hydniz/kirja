import type { Ingredient, IngredientFlag, IngredientLine, RecipeVariant } from '@kirja/contracts';
import {
  flagsOf,
  ProductCatalog,
  textLanguage,
  type ConversionHints,
  type RecipeSummary,
} from '@kirja/core';
import { and, eq, isNull } from 'drizzle-orm';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useActiveHousehold } from '@/features/household/use-household';
import { isWritable, useLibraries } from '@/features/library/use-libraries';
import appTexts from '@/i18n';
import { useApp, useUser } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { loadRecipe, loadSummaries, type RecipeData } from './queries';
import { FIRST_VARIANT, forkRecipe, type Author } from './store';

/** Undefined while loading, null when the recipe is not on this device. */
export const useRecipe = (id: string): RecipeData | null | undefined =>
  useLive(['recipe', id], (orm) => loadRecipe(orm, id));

export function useAuthor(): Author {
  const { id } = useUser();
  return { userId: id, householdId: useActiveHousehold()?.id ?? null };
}

/**
 * The library new recipes go to: the chosen default, or the first one that can take them.
 * Undefined while loading.
 */
export function useDefaultLibraryId(): string | null | undefined {
  const settings = useSettings();
  const libraries = useLibraries();
  if (!libraries || !settings) return undefined;
  const writable = libraries.filter(isWritable);
  return (
    writable.find((library) => library.id === settings.defaultLibraryId)?.id ??
    writable[0]?.id ??
    null
  );
}

/**
 * Changing a recipe of the collection works on a copy in an own library, so that versions and
 * cook logs stay personal. Returns the copy and the version in it that matches `versionId`.
 */
export function useOwnCopy() {
  const { db } = useApp();
  const author = useAuthor();
  const fallback = useDefaultLibraryId();
  const libraries = useLibraries();
  return async (recipeId: string, versionId: string, libraryId = fallback) => {
    const target = libraries?.find((library) => library.id === libraryId);
    if (!target || !isWritable(target)) throw new Error('No library to copy into');
    const fork = await forkRecipe(db, author, recipeId, target.id, versionId);
    return { recipeId: fork.recipeId, versionId: fork.idOf(versionId) };
  };
}

export interface IngredientFacts extends ConversionHints {
  flags: IngredientFlag[];
  indivisible: boolean;
  /** Where this is known from, null for ingredients nobody described. */
  entry: { name: string; isBuiltIn: boolean; origin: Ingredient['origin'] } | null;
}

/** What it takes to look an ingredient up. */
export type NamedIngredient = Pick<IngredientLine, 'ingredientId' | 'displayName'>;

/** What is known about an ingredient, from the catalog of a household or the built-in one. */
export function useIngredientFacts(): (line: NamedIngredient) => IngredientFacts {
  const { i18n } = useTranslation(undefined, { i18n: appTexts });
  const language = textLanguage(i18n.language);
  const rows = useLive(['ingredients'], (orm) =>
    orm.select().from(tables.ingredients).where(isNull(tables.ingredients.deletedAt)),
  );
  const catalog = useMemo(() => new ProductCatalog(rows ?? [], language), [rows, language]);
  return useCallback(
    ({ displayName, ingredientId }) => {
      const { own, base } = catalog.lookup(displayName, ingredientId);
      const entry = own ?? base;
      const names = own?.names ?? base;
      return {
        flags: flagsOf(displayName, entry?.flags ?? []),
        densityGPerMl: entry?.densityGPerMl,
        isLiquid: entry?.defaultUnit === 'ml' || entry?.defaultUnit === 'l',
        indivisible: entry?.flags.includes('egg') ?? false,
        entry: names && {
          name: names[language] ?? names.de ?? names.en ?? displayName,
          isBuiltIn: own ? own.baseKey !== null : true,
          origin: own?.origin ?? null,
        },
      };
    },
    [catalog, language],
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

/** Recipes that can be planned or cooked, also those of the collection. Undefined while loading. */
export function useCookable(): RecipeSummary[] | undefined {
  const languages = useSettings()?.recipeLanguages;
  const libraries = useLibraries();
  const all = useLive(['summaries', languages?.join()], (orm) =>
    loadSummaries(orm, languages ?? []),
  );
  return useMemo(() => {
    if (!all || !libraries || !languages) return undefined;
    const kinds = new Map(libraries.map((library) => [library.id, library.kind]));
    return all.filter(
      (recipe) =>
        recipe.archivedAt === null &&
        kinds.has(recipe.libraryId) &&
        recipe.languages.some((language) => languages.includes(language)),
    );
  }, [all, libraries, languages]);
}

/** Whether the reader has put the recipe on their own list. */
export function useIsSaved(recipeId: string): boolean {
  const { bookmarks } = tables;
  const rows = useLive(['saved', recipeId], (orm) =>
    orm
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .where(and(eq(bookmarks.recipeId, recipeId), isNull(bookmarks.deletedAt)))
      .limit(1),
  );
  return (rows?.length ?? 0) > 0;
}
