import { api } from '@kirja/contracts';
import { builtInCategories, formatHlc, parseHlc } from '@kirja/core';
import { eq, gt } from 'drizzle-orm';
import { beforeAll, describe, expect, test } from 'vitest';
import { categories, syncState } from '../src/db/schema';
import { prepareDatabase } from '../src/db/setup';
import { pull } from '../src/sync/pull';
import { createPeople, createTestServer, id, recipeRows, type TestDevice } from './support';

let server: Awaited<ReturnType<typeof createTestServer>>;
let anna: TestDevice;
let ben: TestDevice;
let householdId: string;
let listId: string;
beforeAll(async () => {
  server = await createTestServer();
  ({ anna, ben, householdId } = await createPeople(server));
  const list = anna.row('shoppingLists', {
    householdId,
    name: '',
    isMain: true,
    storeId: null,
    archivedAt: null,
  });
  listId = list.id;
  await anna.save(['shoppingLists', list]);
});

const item = (device: TestDevice, text: string) =>
  device.row('shoppingItems', {
    householdId,
    listId,
    ingredientId: null,
    text,
    quantity: 1,
    unit: 'l',
    boughtQuantity: null,
    boughtUnit: null,
    sources: [],
    aisle: 'dairy',
    manual: true,
    ignorePantry: false,
    pantryItemId: null,
    note: null,
    storeId: null,
    checkedAt: null,
    checkedBy: null,
  });

describe('push', () => {
  test('simultaneous changes to one shopping item are both kept', async () => {
    const milk = item(anna, 'Milk');
    await anna.save(['shoppingItems', milk]);
    const checked = anna.edit(milk, { checkedAt: 5, checkedBy: anna.userId });
    const amount = ben.edit(milk, { quantity: 2 });
    await Promise.all([anna.save(['shoppingItems', checked]), ben.save(['shoppingItems', amount])]);
    const stored = (await anna.rows('shoppingItems')).find((row) => row.id === milk.id);
    expect(stored).toMatchObject({ quantity: 2, checkedAt: 5 });
  });

  test('an older write loses, the device gets the winning row back', async () => {
    const [taster] = await anna.rows('tasters');
    const early = ben.edit(taster!, { name: 'Early' });
    await anna.save(['tasters', anna.edit(taster!, { name: 'Late', hlc: undefined })]);
    const older = { ...early, hlc: formatHlc({ time: 1000, counter: 0, node: 'ben' }) };
    const [result] = await ben.push(['tasters', older]);
    expect(result).toMatchObject({ status: 'accepted', row: { name: 'Late' } });
  });

  test('one bad row does not stop the others', async () => {
    const good = item(anna, 'Bread');
    const results = await anna.push(
      ['shoppingItems', { ...item(anna, 'Broken'), quantity: 'two' }],
      ['shoppingItems', { ...item(anna, 'Lost'), listId: id() }],
      ['shoppingItems', good],
    );
    expect(results.map((r) => [r.status, r.code])).toEqual([
      ['rejected', 'validation_failed'],
      ['rejected', 'conflict'],
      ['accepted', undefined],
    ]);
  });

  test('versions are never changed after the first write', async () => {
    const { all, version } = recipeRows(anna, (await anna.library('personal')).id);
    await anna.save(...all);
    const [result] = await anna.push([
      'recipeVersions',
      { ...version, title: 'Changed', hlc: anna.clock.next() },
    ]);
    expect(result!.row).toMatchObject({ title: 'Korvapuusti' });
  });

  test('an app that does not know a field yet leaves it as it is', async () => {
    const price = {
      amount: 1,
      currency: 'EUR',
      quantity: 1,
      unit: 'kg',
      paidOn: '2026-12-24',
    } as const;
    const row = anna.row('ingredients', {
      householdId,
      baseKey: null,
      names: { de: 'Mehl', en: null, aliases: [] },
      aisle: 'other',
      densityGPerMl: null,
      pieceWeightG: null,
      flags: [],
      perishability: 'low',
      defaultUnit: null,
      price,
      energy: null,
      staple: null,
      packages: null,
      origin: null,
    });
    await anna.save(['ingredients', row]);
    const { price: _price, energy: _energy, ...old } = ben.edit(row, { aisle: 'baking' });
    await ben.save(['ingredients', old]);
    const [stored] = await anna.rows('ingredients');
    expect(stored).toMatchObject({ aisle: 'baking', price, energy: null });
    await ben.save(['ingredients', { ...old, id: id() }]);
  });

  test('a clock that runs years ahead does not win forever', async () => {
    const future = Date.now() + 5 * 365 * 24 * 3600 * 1000;
    const tea = item(anna, 'Tea');
    const hlc = formatHlc({ time: future, counter: 0, node: 'broken' });
    const fieldHlc = Object.fromEntries(Object.keys(tea.fieldHlc!).map((f) => [f, hlc]));
    const [result] = await anna.push(['shoppingItems', { ...tea, hlc, fieldHlc }]);
    const stored = result!.row as typeof tea;
    expect(parseHlc(stored.hlc)!.time).toBeLessThan(Date.now() + 60_000);
    ben.clock.receive(stored.hlc);
    await ben.save(['shoppingItems', ben.edit(stored, { quantity: 9 })]);
    const now = (await anna.rows('shoppingItems')).find((row) => row.id === tea.id);
    expect(now!.quantity).toBe(9);
  });
});

describe('pull', () => {
  test('returns every row once across pages, in order', async () => {
    await anna.save(
      ...Array.from({ length: 30 }, (_, i): ['shoppingItems', object] => [
        'shoppingItems',
        item(anna, `Item ${i}`),
      ]),
    );
    const all = await pull(server.db, ben.userId, { cursor: 0, epoch: 0 });
    const seen: string[] = [];
    let cursor = 0;
    for (;;) {
      const page = await pull(server.db, ben.userId, { cursor, epoch: all.epoch }, 7);
      expect(page.changes.length).toBeLessThanOrEqual(7);
      seen.push(...page.changes.map((change) => String(change.row.id)));
      cursor = page.cursor;
      if (!page.more) break;
    }
    expect(seen).toEqual(all.changes.map((change) => change.row.id));
    expect(new Set(seen).size).toBe(seen.length);
  });

  test('delivers deletes as tombstones', async () => {
    const soap = item(anna, 'Soap');
    await anna.save(['shoppingItems', soap]);
    await ben.pull();
    await anna.save(['shoppingItems', anna.edit(soap, { deletedAt: Date.now() })]);
    const { changes } = await ben.pull();
    expect(changes).toHaveLength(1);
    expect(changes[0]!.row).toMatchObject({ id: soap.id, deletedAt: expect.any(Number) });
  });

  test('moving a recipe shares its whole tree, moving it back takes it away', async () => {
    const personal = (await anna.library('personal')).id;
    const shared = (await anna.library('household')).id;
    const { all, recipe, variant, version } = recipeRows(anna, personal, 'Wanderer');
    await anna.save(...all);
    expect((await ben.pull()).changes.map((c) => c.row.id)).not.toContain(recipe.id);

    const moved = anna.edit(recipe, { libraryId: shared });
    await anna.save(['recipes', moved]);
    const received = (await ben.pull()).changes.map((change) => change.row.id);
    expect(received.sort()).toEqual([recipe.id, variant.id, version.id].sort());

    await anna.save(['recipes', anna.edit(moved, { libraryId: personal })]);
    const after = await ben.pull();
    expect(after.revoked).toEqual([{ scope: 'recipe', id: recipe.id }]);
    expect(after.changes).toEqual([]);
    expect((await anna.pull()).revoked).toEqual([]);
  });

  test('a waiting pull answers as soon as someone else writes', async () => {
    await ben.pull();
    const started = performance.now();
    const waiting = ben.call(api.pull, {
      query: { cursor: ben.cursor, epoch: ben.epoch, wait: 20 },
    });
    const butter = item(anna, 'Butter');
    await anna.save(['shoppingItems', butter]);
    expect((await waiting).changes.map((c) => c.row.id)).toEqual([butter.id]);
    expect(performance.now() - started).toBeLessThan(10_000);
  });

  test('a cursor from before a restored backup starts over', async () => {
    const result = await pull(server.db, anna.userId, { cursor: 10 ** 9, epoch: anna.epoch });
    expect(result.restart).toBe(true);
    expect(result.changes.length).toBeGreaterThan(0);
  });
});

test('built-in categories reach every user, and changes to them as well', async () => {
  const categoriesSince = async (cursor: number) => {
    const page = await pull(server.db, anna.userId, { cursor, epoch: 0 }, 10_000);
    const rows = page.changes.filter((c) => c.table === 'categories').map((c) => c.row);
    return { cursor: page.cursor, rows };
  };
  const first = await categoriesSince(0);
  expect(first.rows).toHaveLength(builtInCategories.length);

  const [{ rev }] = (await server.db.select({ rev: syncState.rev }).from(syncState)) as [
    { rev: number },
  ];
  await prepareDatabase(server.db);
  expect(await server.db.select({ rev: syncState.rev }).from(syncState)).toEqual([{ rev }]);

  const { id: categoryId, names } = builtInCategories[0]!;
  await server.db
    .update(categories)
    .set({ names: { de: 'Alt', en: 'Old' } })
    .where(eq(categories.id, categoryId));
  await prepareDatabase(server.db);
  const changed = await server.db
    .select({ id: categories.id, names: categories.names })
    .from(categories)
    .where(gt(categories.serverRev, rev));
  expect(changed).toEqual([{ id: categoryId, names }]);
});
