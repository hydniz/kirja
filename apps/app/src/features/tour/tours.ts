import type { AiGroup } from '@kirja/contracts';

/**
 * What a tip needs besides being on the page. Whoever gets it later, for example because the server
 * offers AI from then on, sees the tip at that point.
 */
type Need = AiGroup | 'admin';

interface Tip {
  id: string;
  /** The part it points at, `page.id` when left out. Null for an explanation of the whole. */
  spot?: string | null;
  needs?: Need;
}

/**
 * The explanations of each page, in the order they are shown. A tip whose part is not on the page
 * waits until it is, for example the one about versions until a recipe has a second one. The texts
 * are at `tour.<page>.<id>`.
 */
export const tours = {
  library: [
    { id: 'welcome', spot: null },
    { id: 'nav', spot: 'nav' },
    { id: 'switcher' },
    { id: 'search' },
    { id: 'new' },
    { id: 'row' },
    { id: 'read', spot: 'library.new', needs: 'import' },
    { id: 'words', spot: 'library.search', needs: 'search' },
  ],
  recipe: [
    { id: 'cook' },
    { id: 'servings' },
    { id: 'plan' },
    { id: 'versions' },
    { id: 'menu' },
    { id: 'variants', spot: 'recipe.menu', needs: 'recipes' },
    { id: 'nutrition', needs: 'ingredients' },
  ],
  editor: [{ id: 'ingredients' }, { id: 'steps' }, { id: 'structure', needs: 'recipes' }],
  import: [{ id: 'kinds' }, { id: 'photo', needs: 'import' }],
  review: [{ id: 'check', spot: 'editor.ingredients', needs: 'import' }],
  versions: [{ id: 'best' }, { id: 'compare' }],
  cook: [{ id: 'ingredients' }, { id: 'steps' }, { id: 'more' }, { id: 'ask', needs: 'cooking' }],
  log: [{ id: 'rating' }, { id: 'more' }],
  plan: [{ id: 'add' }, { id: 'drag' }, { id: 'list' }, { id: 'more' }],
  leftovers: [
    { id: 'what' },
    { id: 'fits' },
    { id: 'write', spot: 'pantry.newRecipe', needs: 'recipes' },
  ],
  history: [{ id: 'add' }, { id: 'eaters' }],
  meal: [{ id: 'dishes' }, { id: 'ready' }],
  timeline: [{ id: 'steps' }, { id: 'ready' }],
  shopping: [{ id: 'add' }, { id: 'row' }, { id: 'lists' }],
  store: [{ id: 'order' }],
  pantry: [
    { id: 'add' },
    { id: 'staples' },
    { id: 'cook', spot: 'pantry.more' },
    { id: 'review' },
    { id: 'scan', spot: 'pantry.more', needs: 'photos' },
  ],
  pantryCook: [{ id: 'fits' }, { id: 'write', spot: 'pantry.newRecipe', needs: 'recipes' }],
  scan: [{ id: 'subject' }, { id: 'photos' }],
  catalog: [{ id: 'own' }],
  household: [{ id: 'invite' }, { id: 'tasters' }],
  settings: [
    { id: 'you' },
    { id: 'hints', spot: null },
    { id: 'data' },
    { id: 'admin', needs: 'admin' },
    { id: 'help' },
  ],
  server: [
    { id: 'health', needs: 'admin' },
    { id: 'backup', needs: 'admin' },
    { id: 'ai', needs: 'admin' },
  ],
} as const satisfies Record<string, readonly Tip[]>;

export type TourPage = keyof typeof tours;

export interface PageTip {
  /** Remembered once it was read. */
  key: string;
  spot: string | null;
  needs?: Need;
  title: 'tour.library.welcome.title';
  text: 'tour.library.welcome.text';
}

export function tipsOf(page: TourPage): PageTip[] {
  return tours[page].map((tip: Tip) => {
    const key = `${page}.${tip.id}`;
    return {
      key,
      spot: tip.spot === undefined ? key : tip.spot,
      needs: tip.needs,
      title: `tour.${key}.title` as PageTip['title'],
      text: `tour.${key}.text` as PageTip['text'],
    };
  });
}
