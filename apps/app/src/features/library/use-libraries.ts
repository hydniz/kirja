import type { Category, Library } from '@kirja/contracts';
import { facets } from '@kirja/core';
import { asc, isNull } from 'drizzle-orm';
import { useTranslation } from 'react-i18next';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useActiveHousehold } from '@/features/household/use-household';
import type { IconName } from '@/ui';

/** All libraries in their order, including archived ones. */
export function useAllLibraries(): Library[] | undefined {
  const { libraries } = tables;
  return useLive(['libraries'], (orm) =>
    orm
      .select()
      .from(libraries)
      .where(isNull(libraries.deletedAt))
      .orderBy(asc(libraries.sortOrder), asc(libraries.createdAt)),
  );
}

const kindOrder: Record<Library['kind'], number> = { personal: 0, household: 1, collection: 2 };

export function useLibraries(): Library[] | undefined {
  return useAllLibraries()
    ?.filter((library) => library.archivedAt === null)
    .sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind]);
}

/** Libraries new recipes can go to. */
export const isWritable = (library: Library) => library.kind !== 'collection';

export const libraryIcons: Record<Library['kind'], IconName> = {
  personal: 'person',
  household: 'people',
  collection: 'recipes',
};

export interface CategoryList {
  all: Category[];
  /** Without those the household hides. */
  offered: Category[];
  facetOf: ReadonlyMap<string, string>;
  nameOf: (category: Category) => string;
}

export function useCategories(): CategoryList | undefined {
  const { i18n } = useTranslation();
  const { categories } = tables;
  const household = useActiveHousehold();
  const rows = useLive(['categories'], (orm) =>
    orm.select().from(categories).where(isNull(categories.deletedAt)),
  );
  if (!rows) return undefined;
  const language = i18n.language === 'de' ? 'de' : 'en';
  const all = rows.sort(
    (a, b) =>
      facets.indexOf(a.facet) - facets.indexOf(b.facet) ||
      a.sortOrder - b.sortOrder ||
      a.createdAt - b.createdAt,
  );
  const hidden = household?.hiddenCategoryKeys ?? [];
  return {
    all,
    offered: all.filter(
      (category) => category.householdId !== null || !hidden.includes(category.key),
    ),
    facetOf: new Map(all.map((category) => [category.id, category.facet])),
    nameOf: (category) => category.names[language],
  };
}
