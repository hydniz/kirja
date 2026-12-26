import type { Page } from './store';

/** Most photos one recipe can be read from. */
export const MAX_PAGES = 8;

/** Photos sorted by recipe, each recipe with its pages in order. */
export type Pages = readonly (readonly Page[])[];

export const toPages = (mediaIds: readonly string[]): Page[] =>
  mediaIds.map((mediaId) => ({ mediaId, turns: 0, crop: null }));

/** Every new photo starts as a recipe of its own. */
export const addRecipes = (recipes: Pages, mediaIds: readonly string[]): Pages => [
  ...recipes,
  ...toPages(mediaIds).map((page) => [page]),
];

/** The pages of a file belong together, as long as they fit into one recipe. */
export const addFile = (recipes: Pages, mediaIds: readonly string[]): Pages =>
  mediaIds.length > MAX_PAGES
    ? addRecipes(recipes, mediaIds)
    : [...recipes, ...(mediaIds.length > 0 ? [toPages(mediaIds)] : [])];

/** Makes every page of a recipe a recipe of its own. */
export const splitAll = (recipes: Pages, index: number): Pages =>
  recipes.flatMap((pages, at) => (at === index ? pages.map((page) => [page]) : [pages]));

export const canJoin = (recipes: Pages, index: number): boolean =>
  index > 0 && (recipes[index - 1]?.length ?? 0) + (recipes[index]?.length ?? 0) <= MAX_PAGES;

/** Makes a recipe the next pages of the one before it. */
export function joinPrevious(recipes: Pages, index: number): Pages {
  if (!canJoin(recipes, index)) return recipes;
  const joined = [...recipes[index - 1]!, ...recipes[index]!];
  return [...recipes.slice(0, index - 1), joined, ...recipes.slice(index + 1)];
}

/** Starts a new recipe with this page. The pages after it come along. */
export function splitBefore(recipes: Pages, mediaId: string): Pages {
  return recipes.flatMap((pages) => {
    const at = pages.findIndex((page) => page.mediaId === mediaId);
    return at > 0 ? [pages.slice(0, at), pages.slice(at)] : [pages];
  });
}

export const changePage = (recipes: Pages, mediaId: string, changes: Partial<Page>): Pages =>
  recipes.map((pages) =>
    pages.map((page) => (page.mediaId === mediaId ? { ...page, ...changes } : page)),
  );

export const removePage = (recipes: Pages, mediaId: string): Pages =>
  recipes
    .map((pages) => pages.filter((page) => page.mediaId !== mediaId))
    .filter((pages) => pages.length > 0);
