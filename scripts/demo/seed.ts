import type { Deviation, StepTimer } from '@kirja/contracts';
import {
  addDays,
  builtInCategories,
  dayOf,
  ingredientLines,
  translateTimerLabels,
  parseIngredient,
  upperEnd,
} from '@kirja/core';
import type { RecipeContent, TranslatedTexts } from '@kirja/core';
import { tables } from '@/data/tables';
import {
  addToPantry,
  changePantryItem,
  usualLocation,
  type Location,
} from '@/features/pantry/store';
import { loadPantry } from '@/features/pantry/staples';
import { loadCatalog } from '@/features/plan/dishes';
import { planDish } from '@/features/plan/store';
import {
  emptyStep,
  toContent,
  writeStep,
  type IngredientRow,
} from '@/features/recipes/editor/draft';
import * as store from '@/features/recipes/store';
import { addTyped } from '@/features/shopping/store';
import type { Device } from '../../apps/app/test/device';
import { buns, bunVariants, otherRecipes, type DemoRecipe, type DemoVariant } from './content';
import { pictures } from './pictures';

const DAY = 24 * 60 * 60 * 1000;
type Language = 'de' | 'en';

function build(recipe: DemoRecipe, language: Language, newId: () => string): RecipeContent {
  const rows = recipe.ingredients[language].split('\n').map((text): IngredientRow => ({
    id: newId(),
    text: text.replace(/:$/, ''),
    isGroup: text.endsWith(':'),
    line: null,
  }));
  const [prepMin, activeMin, passiveMin, totalMin] = recipe.times.map(String);
  return toContent(
    {
      language,
      title: recipe.title[language],
      description: recipe.description?.[language] ?? '',
      servings: String(recipe.servings),
      yieldText: recipe.yieldText?.[language] ?? '',
      difficulty: recipe.difficulty,
      times: {
        prepMin: prepMin!,
        activeMin: activeMin!,
        passiveMin: passiveMin!,
        totalMin: totalMin!,
      },
      pan: recipe.pan ?? null,
      ingredients: rows,
      steps: recipe.steps[language].map((text) =>
        writeStep(emptyStep(newId()), text, language, newId),
      ),
      notes: recipe.notes?.[language] ?? '',
    },
    newId,
  );
}

/** The same recipe written in another language, attached to the ids of the original. */
function translate(original: RecipeContent, other: RecipeContent): TranslatedTexts {
  const lines = ingredientLines(other);
  return {
    title: other.title,
    description: other.description,
    notes: other.notes,
    yieldText: other.yieldText,
    groups: Object.fromEntries(
      other.ingredientGroups.flatMap(({ name }, index) => (name ? [[String(index), name]] : [])),
    ),
    ingredients: Object.fromEntries(
      ingredientLines(original).map((line, index) => {
        const { displayName, preparation, note } = lines[index]!;
        return [line.id, { displayName, preparation, note }];
      }),
    ),
    steps: Object.fromEntries(
      original.steps.map(({ id, timers }, index) => {
        const { text } = other.steps[index]!;
        return [id, { text, timerLabels: labels(timers, text, other.language) }];
      }),
    ),
  };
}
const labels = (timers: StepTimer[], text: string, language: string) =>
  translateTimerLabels(timers, text, language);

const changeLine = (
  content: RecipeContent,
  name: string,
  change: (line: RecipeContent['ingredientGroups'][0]['items'][0]) => typeof line | null,
): RecipeContent => ({
  ...content,
  ingredientGroups: content.ingredientGroups.map((group) => ({
    ...group,
    items: group.items.flatMap((line) => {
      if (line.displayName !== name) return [line];
      const next = change(line);
      return next ? [next] : [];
    }),
  })),
});

/** Fills the account of a device with a kitchen that has been in use for a while. */
export async function seedDemo(device: Device, language: Language): Promise<void> {
  const { db, media, files } = device;
  const { newId } = db.platform;
  const now = Date.now();
  const libraries = await db.orm.select().from(tables.libraries);
  const personal = libraries.find((row) => row.kind === 'personal')!;
  const household = libraries.find((row) => row.kind === 'household')!;
  const householdId = household.householdId!;
  const author: store.Author = { userId: device.userId, householdId };

  const baking = await db.write((tx) =>
    tx.insert('libraries', {
      name: language === 'de' ? 'Backen' : 'Baking',
      description: '',
      sortOrder: 1,
      kind: 'personal',
      ownerUserId: device.userId,
      householdId: null,
      collectionKey: null,
      archivedAt: null,
    }),
  );
  const libraryIds = { personal: personal.id, household: household.id, baking: baking.id };

  async function add(recipe: DemoRecipe) {
    const photoIds: string[] = [];
    for (const image of pictures[recipe.title.de]?.() ?? []) {
      const source = newId();
      files.sources.set(source, new Uint8Array(await image));
      photoIds.push(await media.add(source, null));
    }
    const created = await store.createRecipe(db, author, {
      libraryId: libraryIds[recipe.library],
      content: build(recipe, 'de', newId),
      tags: recipe.tags,
      sourceName: recipe.source?.[language] ?? null,
      categoryIds: builtInCategories
        .filter(({ key }) => recipe.categories.includes(key))
        .map(({ id }) => id),
      photoIds,
      origin: 'user',
      source: store.manualSource,
    });
    const version = await versionOf(created.versionId);
    const english = build(recipe, 'en', newId);
    await store.saveTranslation(db, author, version, 'en', translate(version, english));
    return created;
  }
  const versionOf = async (id: string) =>
    (await db.orm.select().from(tables.recipeVersions)).find((row) => row.id === id)!;

  const added = new Map<string, Awaited<ReturnType<typeof add>>>();
  for (const recipe of otherRecipes.toReversed()) added.set(recipe.title.de, await add(recipe));
  const bun = await add(buns);

  // Two improvements, so that there is something to compare.
  const first = await versionOf(bun.versionId);
  const second = (await store.saveVersion(db, author, first.id, {
    content: changeLine(store.contentOf(first), 'Milch', (line) => ({ ...line, quantity: 280 })),
    isMinor: false,
    changeNote: language === 'de' ? 'Teig war etwas trocken' : 'Dough was a bit dry',
  }))!;
  const before = store.contentOf(await versionOf(second));
  const third = (await store.saveVersion(db, author, second, {
    content: {
      ...changeLine(before, 'Zimt', (line) => ({ ...line, quantity: 2 })),
      times: { ...before.times, totalMin: 140 },
    },
    isMinor: false,
    changeNote: null,
  }))!;

  for (const variant of bunVariants) await addVariant(variant);
  async function addVariant({ name, dietTags, excluded, changes }: DemoVariant) {
    const { variantId, versionId } = await store.createVariant(db, author, third, {
      name: name.de,
      description: '',
      dietTags,
      excludedIngredients: excluded,
    });
    const base = await versionOf(versionId);
    let content = store.contentOf(base);
    const english = new Map<string, TranslatedTexts['ingredients'][string]>();
    for (const [ingredient, line] of changes) {
      content = changeLine(content, ingredient, (old) => {
        if (!line) return null;
        const [parsed] = ingredientLines(
          build({ ...buns, ingredients: { de: line.de, en: line.en } }, 'de', newId),
        );
        const [translated] = ingredientLines(
          build({ ...buns, ingredients: { de: line.de, en: line.en } }, 'en', newId),
        );
        const { displayName, preparation, note } = translated!;
        english.set(old.id, { displayName, preparation, note });
        return { ...parsed!, id: old.id };
      });
    }
    const saved = await store.saveVersion(db, author, versionId, {
      content,
      isMinor: false,
      changeNote: null,
    });
    const translations = await db.orm.select().from(tables.recipeTranslations);
    const carried = translations.find((row) => row.versionId === saved)!;
    await store.saveTranslation(db, author, await versionOf(saved!), 'en', {
      title: carried.title,
      description: carried.description,
      notes: carried.notes,
      yieldText: carried.yieldText,
      groups: carried.groups,
      steps: carried.steps,
      ingredients: { ...carried.ingredients, ...Object.fromEntries(english) },
    });
    const variant = (await db.orm.select().from(tables.recipeVariants)).find(
      (row) => row.id === variantId,
    )!;
    await store.setVariantName(db, variant, 'en', name.en);
  }

  // People who eat along, and what they thought of it.
  const tasterIds = await db.write(async (tx) => {
    const ids: string[] = [];
    for (const name of language === 'de' ? ['Paula', 'Gast'] : ['Paula', 'Guest']) {
      const { id } = await tx.insert('tasters', {
        householdId,
        name,
        linkedUserId: null,
        preferencesText: '',
        dietTags: [],
        avoidIngredients: [],
      });
      ids.push(id);
    }
    return ids;
  });
  const butter = ingredientLines(before).find((line) => line.displayName === 'Butter')!;
  const moreButter: Deviation = {
    id: newId(),
    kind: 'quantity_change',
    targetId: butter.id,
    timerId: null,
    from: { displayName: butter.displayName, quantity: 75, unit: 'g' },
    to: { quantity: 100, unit: 'g' },
    note: null,
  };
  type Verdict = 'loved' | 'liked' | 'neutral' | 'disliked';
  async function cooked(
    recipe: { recipeId: string; variantId: string; versionId: string },
    daysAgo: number,
    rating: number,
    notes: string,
    verdicts: (Verdict | null)[] = [],
    deviations: Deviation[] = [],
  ) {
    const { servings } = await versionOf(recipe.versionId);
    await db.write(async (tx) => {
      const session = await tx.insert('cookSessions', {
        ...recipe,
        userId: device.userId,
        householdId,
        startedAt: null,
        finishedAt: now - daysAgo * DAY,
        activeSeconds: null,
        servings,
        deviations,
        ratingOverall: rating,
        ratingTaste: rating,
        effort: 'ok',
        result: 'great',
        cookAgain: rating > 3 ? 'yes' : 'maybe',
        notes,
        resultingVersionId: null,
      });
      for (const [index, verdict] of verdicts.entries()) {
        if (!verdict) continue;
        await tx.insert('tasterFeedback', {
          recipeId: recipe.recipeId,
          sessionId: session.id,
          tasterId: tasterIds[index]!,
          verdict,
          note: null,
        });
      }
    });
  }
  const say = (de: string, en: string) => (language === 'de' ? de : en);
  const latest = { ...bun, versionId: third };
  const extra = () => [{ ...moreButter, id: newId() }];
  await cooked(bun, 64, 4, say('Teig etwas trocken', 'Dough a bit dry'), ['liked']);
  await cooked({ ...bun, versionId: second }, 41, 4, '', ['loved', 'disliked'], extra());
  await cooked(latest, 20, 5, '', ['loved'], extra());
  await cooked(
    latest,
    6,
    5,
    say('12 Minuten reichen', '12 minutes are enough'),
    ['loved'],
    extra(),
  );
  await cooked(added.get('Zitronenpasta mit Erbsen')!, 3, 4, '');
  await cooked(added.get('Kichererbsen-Curry mit Reis')!, 12, 5, '', ['liked', 'liked']);
  await cooked(added.get('Rote Linsensuppe')!, 33, 4, '');
  await cooked(added.get('Ofengemüse mit Feta')!, 18, 3, '', ['neutral', 'disliked']);

  // The week ahead, most of it already on the shopping list, and what is at home.
  const shopper = { userId: device.userId, householdId, language };
  const today = dayOf(now);
  const keep = async (texts: string, location: Location | null) => {
    const catalog = await loadCatalog(db.orm, householdId, language);
    for (const line of texts.split('\n')) {
      const { quantity, unit, name } = parseIngredient(line, language);
      await addToPantry(db, shopper, {
        text: name,
        quantity: quantity === null ? null : upperEnd(quantity),
        unit,
        location: location ?? usualLocation(catalog.find(name)),
        expiresOn: null,
        openedOn: null,
      });
    }
  };
  await keep(
    say(
      '500 g Spaghetti\n1 kg Mehl\n6 Eier\n200 g Feta\n250 g Butter\n3 Zitronen\nSalz\nOlivenöl',
      '500 g spaghetti\n1 kg flour\n6 eggs\n200 g feta\n250 g butter\n3 lemons\nsalt\nolive oil',
    ),
    null,
  );
  await keep(say('400 g Erbsen', '400 g peas'), 'freezer');
  const feta = (await loadPantry(db.orm, householdId)).find(
    (item) => item.text === 'Feta' || item.text === 'feta',
  );
  if (feta) await changePantryItem(db, shopper, feta.id, { expiresOn: addDays(today, 3) });
  const dishes: [title: string, inDays: number, isListed: boolean][] = [
    ['Zitronenpasta mit Erbsen', 0, true],
    ['Kichererbsen-Curry mit Reis', 1, true],
    ['Rote Linsensuppe', 3, true],
    ['Ofengemüse mit Feta', 4, false],
  ];
  for (const [title, inDays, toList] of dishes) {
    const recipe = added.get(title)!;
    const { title: german } = await versionOf(recipe.versionId);
    const english = otherRecipes.find((other) => other.title.de === title)!.title.en;
    await planDish(db, shopper, {
      date: addDays(today, inDays),
      slot: 'dinner',
      recipeId: recipe.recipeId,
      variantId: recipe.variantId,
      recipeTitle: say(german, english),
      servings: 2,
      tasterIds: tasterIds.slice(0, 1),
      toList,
    });
  }
  await addTyped(db, shopper, null, say('2 l Milch\nBackpapier', '2 l milk\nbaking paper'));

  // Photos and rows go out in turns.
  await device.settle();
  await device.settle();
}
