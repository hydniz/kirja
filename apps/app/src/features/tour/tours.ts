import type { MetaResponse } from '@kirja/contracts';

/**
 * What a tip needs besides being on the page. Whoever gets it later, for example because the server
 * offers AI from then on, sees the tip at that point.
 */
type Need = keyof Omit<MetaResponse['features'], 'registration'> | 'admin';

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
    { id: 'read', spot: 'library.new', needs: 'aiPhotoImport' },
    { id: 'words', spot: 'library.search', needs: 'ai' },
  ],
  recipe: [
    { id: 'cook' },
    { id: 'servings' },
    { id: 'plan' },
    { id: 'versions' },
    { id: 'menu' },
    { id: 'variants', spot: 'recipe.menu', needs: 'aiVariants' },
    { id: 'nutrition', needs: 'aiNutrition' },
  ],
  editor: [{ id: 'ingredients' }, { id: 'steps' }, { id: 'structure', needs: 'ai' }],
  import: [{ id: 'kinds' }, { id: 'photo', needs: 'aiPhotoImport' }],
  review: [{ id: 'check', spot: 'editor.ingredients', needs: 'ai' }],
  versions: [{ id: 'best' }, { id: 'compare' }],
  cook: [
    { id: 'ingredients' },
    { id: 'steps' },
    { id: 'timer' },
    { id: 'finish' },
    { id: 'ask', needs: 'ai' },
  ],
  log: [{ id: 'rating' }, { id: 'tasters' }, { id: 'differences' }],
  plan: [{ id: 'add' }, { id: 'drag' }, { id: 'list' }, { id: 'leftovers' }, { id: 'meal' }],
  leftovers: [
    { id: 'what' },
    { id: 'fits' },
    { id: 'write', spot: 'pantry.newRecipe', needs: 'ai' },
  ],
  history: [{ id: 'add' }, { id: 'eaters' }],
  meal: [{ id: 'dishes' }, { id: 'ready' }],
  timeline: [{ id: 'steps' }, { id: 'ready' }],
  shopping: [{ id: 'add' }, { id: 'row' }, { id: 'lists' }],
  store: [{ id: 'order' }],
  pantry: [
    { id: 'add' },
    { id: 'staples' },
    { id: 'cook' },
    { id: 'review' },
    { id: 'scan', needs: 'aiPhotoImport' },
  ],
  pantryCook: [{ id: 'fits' }, { id: 'write', spot: 'pantry.newRecipe', needs: 'ai' }],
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
