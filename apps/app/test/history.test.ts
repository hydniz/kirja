import { addDays, dayOf } from '@kirja/core';
import { beforeEach, expect, test } from 'vitest';
import { saveCookLog } from '@/features/cook/store';
import { eatenBy, loadHistory, removeCookLog } from '@/features/history/queries';
import { planDish } from '@/features/plan/store';
import { createRecipe, manualSource } from '@/features/recipes/store';
import type { Shopper } from '@/features/shopping/store';
import { tables } from '@/data/tables';
import { createTestServer, signUp, type Device } from './support';

let anna: Device;
let shopper: Shopper;
let recipe: { recipeId: string; variantId: string; versionId: string };
const today = dayOf(Date.now());
const yesterday = addDays(today, -1);
const noon = (date: string) => new Date(`${date}T12:00:00`).getTime();
const load = () => loadHistory(anna.db.orm, shopper, addDays(today, -30), addDays(today, 1), today);

async function cook(date: string, tasterIds: string[] = []) {
  const id = anna.db.platform.newId();
  await saveCookLog(anna.db, shopper, {
    ...recipe,
    id,
    resultingVersionId: null,
    servings: 2,
    startedAt: null,
    finishedAt: noon(date),
    activeSeconds: null,
    deviations: [],
    ratingOverall: 4,
    ratingTaste: null,
    effort: null,
    result: null,
    cookAgain: null,
    notes: '',
    photoIds: [],
    feedback: tasterIds.map((tasterId) => ({ tasterId, verdict: 'neutral', note: null })),
  });
  return id;
}

const plan = (date: string) =>
  planDish(anna.db, shopper, {
    date,
    slot: 'dinner',
    recipeId: recipe.recipeId,
    recipeTitle: 'Soup',
  });

beforeEach(async () => {
  const server = await createTestServer();
  anna = await signUp(server, 'anna');
  const libraries = await anna.db.orm.select().from(tables.libraries);
  const library = libraries.find((row) => row.kind === 'household')!;
  shopper = { userId: anna.userId, householdId: library.householdId!, language: 'en' };
  recipe = await createRecipe(anna.db, shopper, {
    libraryId: library.id,
    content: {
      language: 'en',
      title: 'Soup',
      description: '',
      servings: 2,
      yieldText: '',
      difficulty: 'easy',
      times: { prepMin: null, activeMin: null, passiveMin: null, totalMin: null },
      pan: null,
      ingredientGroups: [],
      steps: [],
      notes: '',
    },
    tags: [],
    sourceName: null,
    categoryIds: [],
    photoIds: [],
    origin: 'user',
    source: manualSource,
  });
});

test('lists what was cooked by day, newest first', async () => {
  await cook(yesterday);
  await cook(today);
  const days = await load();
  expect(days.map((day) => [day.date, day.cooked.map((meal) => meal.title)])).toEqual([
    [today, ['Soup']],
    [yesterday, ['Soup']],
  ]);
});

test('keeps what was only planned apart from what was cooked', async () => {
  await plan(yesterday);
  await plan(today);
  await plan(addDays(today, 1));
  await cook(today);
  const days = await load();
  expect(days.map((day) => [day.date, day.cooked.length, day.onlyPlanned.length])).toEqual([
    [today, 1, 0],
    [yesterday, 0, 1],
  ]);
});

test('shows what one person ate', async () => {
  const [me] = await anna.db.orm.select().from(tables.tasters);
  await cook(yesterday, [me!.id]);
  await cook(today);
  expect(eatenBy(await load(), me!.id).map((day) => day.date)).toEqual([yesterday]);
});

test('a deleted log is gone', async () => {
  await removeCookLog(anna.db, await cook(today));
  expect(await load()).toEqual([]);
});
