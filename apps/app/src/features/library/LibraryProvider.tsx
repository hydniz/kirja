import type { Library } from '@kirja/contracts';
import {
  compareRecipes,
  correctSearch,
  matchesFilter,
  noFilter,
  type RecipeFilter,
  type RecipeSort,
  type RecipeSummary,
} from '@kirja/core';
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useActiveHousehold, useTasters } from '@/features/household/use-household';
import { useLive } from '@/data/use-live';
import { loadSummaries } from '@/features/recipes/queries';
import { useSettings } from '@/features/settings/use-settings';
import { readPreference, writePreference } from '@/lib/preferences';
import { useSimpleView } from '@/theme/theme';
import { useNow } from '@/lib/use-now';
import type { Undo } from '@/ui';
import { useCosts, type CostList } from './use-costs';
import { isWritable, useCategories, useLibraries, type CategoryList } from './use-libraries';

export const ALL_LIBRARIES = 'all';
/** Archived recipes of all libraries that can be changed. */
export const ARCHIVE = 'archive';

interface LibraryState {
  libraries: Library[];
  categories: CategoryList;
  /** Null shows all libraries at once, or the archive. */
  library: Library | null;
  isArchive: boolean;
  /** Archived recipes the reader can restore. */
  archived: RecipeSummary[];
  selectLibrary: (id: string) => void;
  /** Every recipe on this device that is not archived. */
  all: RecipeSummary[];
  /** Recipes of the chosen library, before any filter. */
  inLibrary: RecipeSummary[];
  /** What the list shows. */
  recipes: RecipeSummary[];
  /** Nothing matched the search as it was typed, so the list shows what is spelled like it. */
  isCorrected: boolean;
  /** Recipes left out only because nobody wrote down how long they take. */
  untimed: number;
  filter: RecipeFilter;
  /** A function gets the filter as it is at that moment. */
  changeFilter: (
    changes: Partial<RecipeFilter> | ((current: RecipeFilter) => Partial<RecipeFilter>),
  ) => void;
  resetFilter: () => void;
  /** Number of filters apart from search, categories and saved recipes. */
  activeFilters: number;
  sort: RecipeSort;
  setSort: (sort: RecipeSort) => void;
  /** Price and energy, only known while the list is sorted by them. */
  costs: CostList;
  showAllLanguages: boolean;
  setShowAllLanguages: (value: boolean) => void;
  /** Ids of chosen recipes, null while nothing can be chosen. */
  selection: ReadonlySet<string> | null;
  setSelection: (selection: ReadonlySet<string> | null) => void;
  /** Chooses a recipe or takes the choice back. Always the same function. */
  toggleSelected: (id: string) => void;
  /** What just happened and can be taken back, also after leaving the page of a recipe. */
  undo: Undo | null;
  setUndo: (undo: Undo | null) => void;
}

const LibraryContext = createContext<LibraryState | null>(null);

function toggled(selection: ReadonlySet<string> | null, id: string): ReadonlySet<string> {
  const next = new Set(selection);
  if (!next.delete(id)) next.add(id);
  return next;
}

/** The recipe list and how it is filtered. Lives above list and detail, so going back keeps it. */
export function LibraryProvider({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const settings = useSettings();
  const libraries = useLibraries();
  const categories = useCategories();
  const languages = settings?.recipeLanguages;
  const summaries = useLive(['summaries', languages?.join()], (orm) =>
    loadSummaries(orm, languages ?? []),
  );
  const isSimple = useSimpleView();
  const [chosenId, setLibraryId] = useState(() => readPreference('library'));
  const [chosenFilter, setFilter] = useState(noFilter);
  const [chosenSort, setSort] = useState<RecipeSort>('added');
  // The simple view has no buttons for any of these, so nothing of them may work in secret.
  const libraryId = isSimple ? ALL_LIBRARIES : chosenId;
  const sort = isSimple ? 'name' : chosenSort;
  const filter = useMemo(
    () =>
      isSimple
        ? { ...noFilter, search: chosenFilter.search, savedOnly: chosenFilter.savedOnly }
        : chosenFilter,
    [isSimple, chosenFilter],
  );
  const { costs, currency } = useCosts(sort, summaries);
  const [showAllLanguages, setShowAllLanguages] = useState(false);
  const [selection, setSelection] = useState<ReadonlySet<string> | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);

  const toggleSelected = useCallback(
    (id: string) => setSelection((current) => toggled(current, id)),
    [],
  );

  const now = useNow(60 * 60 * 1000);
  const household = useActiveHousehold();
  const tasters = useTasters(household?.id ?? '');
  const needs = useMemo(() => new Map(tasters?.map((taster) => [taster.id, taster])), [tasters]);

  const state = useMemo((): LibraryState | null => {
    if (!settings || !languages || !libraries || !categories || !summaries) return null;
    const writable = new Set(libraries.filter(isWritable).map(({ id }) => id));
    const live = summaries.filter((recipe) => recipe.archivedAt === null);
    const archived = summaries.filter(
      (recipe) => recipe.archivedAt !== null && writable.has(recipe.libraryId),
    );
    const isArchive = libraryId === ARCHIVE && archived.length > 0;
    const library =
      libraryId === ALL_LIBRARIES || isArchive
        ? null
        : (libraries.find((candidate) => candidate.id === libraryId) ??
          libraries.find((candidate) => candidate.id === settings.defaultLibraryId) ??
          libraries[0] ??
          null);
    const own = new Set(
      libraries.filter(({ kind }) => kind !== 'collection').map((candidate) => candidate.id),
    );
    const isEmpty = !live.some((recipe) => own.has(recipe.libraryId));
    const shown = library
      ? [library.id]
      : libraries
          .filter(({ id }) => own.has(id) || settings.showCollectionInAll || (isSimple && isEmpty))
          .map((candidate) => candidate.id);
    const isReadable = (recipe: RecipeSummary) =>
      matchesFilter(
        recipe,
        { ...noFilter, languages: showAllLanguages ? null : languages },
        categories.facetOf,
        0,
      );
    const inLibrary = (isArchive ? archived : live).filter(
      (recipe) =>
        // What someone saved is shown wherever it is, or they would have to know where to look.
        (isArchive || filter.savedOnly || shown.includes(recipe.libraryId)) && isReadable(recipe),
    );
    const matches = (recipe: RecipeSummary, wanted: RecipeFilter) =>
      matchesFilter(recipe, wanted, categories.facetOf, now, (id) => needs.get(id));
    const exact = inLibrary.filter((recipe) => matches(recipe, filter));
    const corrected =
      exact.length === 0 && filter.search !== ''
        ? correctSearch(
            filter.search,
            inLibrary.map((recipe) => recipe.searchText),
          )
        : null;
    const found =
      corrected === null
        ? exact
        : inLibrary.filter((recipe) => matches(recipe, { ...filter, search: corrected }));
    const isTimed = filter.minMinutes !== null || filter.maxMinutes !== null;
    const anyTime = { ...filter, minMinutes: null, maxMinutes: null };
    return {
      libraries,
      categories,
      library,
      isArchive,
      archived,
      selectLibrary: (id) => {
        setLibraryId(id);
        writePreference('library', id);
        setFilter(noFilter);
        setSelection(null);
      },
      all: live,
      inLibrary,
      isCorrected: corrected !== null && found.length > 0,
      recipes: [...found].sort(compareRecipes(sort, i18n.language, costs)),
      untimed: isTimed
        ? inLibrary.filter((recipe) => recipe.totalMin === null && matches(recipe, anyTime)).length
        : 0,
      filter,
      changeFilter: (changes) =>
        setFilter((current) => ({
          ...current,
          ...(typeof changes === 'function' ? changes(current) : changes),
        })),
      resetFilter: () => setFilter(noFilter),
      activeFilters: countActive(filter),
      sort,
      setSort,
      costs: { costs, currency },
      showAllLanguages,
      setShowAllLanguages,
      selection,
      setSelection,
      toggleSelected,
      undo,
      setUndo,
    };
  }, [
    isSimple,
    needs,
    settings,
    languages,
    libraries,
    categories,
    summaries,
    libraryId,
    filter,
    sort,
    costs,
    currency,
    showAllLanguages,
    selection,
    toggleSelected,
    undo,
    now,
    i18n.language,
  ]);
  // Local data is there within milliseconds, an empty frame is calmer than a spinner.
  if (!state) return null;
  return <LibraryContext value={state}>{children}</LibraryContext>;
}

function countActive(filter: RecipeFilter): number {
  const {
    search: _search,
    categoryIds: _categoryIds,
    savedOnly: _savedOnly,
    minMinutes,
    ...rest
  } = filter;
  // The time range is one filter, whichever ends are set.
  const time = minMinutes !== null && rest.maxMinutes === null ? 1 : 0;
  return (
    time +
    Object.entries(rest).filter(([key, value]) => {
      if (Array.isArray(value)) return value.length > 0;
      return value !== noFilter[key as keyof RecipeFilter];
    }).length
  );
}

/** The library state, or null on screens outside the recipe list. */
export function useLibraryIfShown(): LibraryState | null {
  return use(LibraryContext);
}

export function useLibrary(): LibraryState {
  const state = use(LibraryContext);
  if (!state) throw new Error('useLibrary needs a LibraryProvider');
  return state;
}
