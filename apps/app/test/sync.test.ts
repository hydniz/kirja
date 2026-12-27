import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { api, type Entities, type EntityKey, type NewRow, type Row } from '@kirja/contracts';
import { eq, gt, isNull } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeAll, describe, expect, test } from 'vitest';
import { LocalDatabase } from '@/data/database';
import { migrations } from '@/data/migrations.generated';
import { localMedia, outbox, rejectedChanges } from '@/data/schema';
import { countPending } from '@/data/sync-engine';
import { tableFor, tables } from '@/data/tables';
import { bundleMigrations, target } from '../../../scripts/bundle-migrations';
import { recipes as serverRecipes, recipeVariants, syncState } from '../../server/src/db/schema';
import {
  createTestServer,
  type Device,
  nodeDriver,
  secondDevice,
  type Server,
  signUp,
} from './support';

let server: Server;
let anna: Device;
let ben: Device;
let householdId: string;
let listId: string;

async function rows<K extends EntityKey>(device: Device, key: K): Promise<Row<Entities[K]>[]> {
  const table = tableFor(key);
  const found = await device.db.orm.select().from(table).where(isNull(table.deletedAt!));
  return found as unknown as Row<Entities[K]>[];
}
async function find<K extends EntityKey>(device: Device, key: K, id: string) {
  return (await rows(device, key)).find((row) => row.id === id) ?? null;
}
const library = async (device: Device, kind: 'personal' | 'household') =>
  (await rows(device, 'libraries')).find((row) => row.kind === kind)!.id;

const item = (text: string): NewRow<Entities['shoppingItems']> => ({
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

async function addRecipe(device: Device, libraryId: string, title: string) {
  return device.db.write(async (tx) => {
    const recipe = await tx.insert('recipes', {
      libraryId,
      createdByUserId: device.userId,
      titleCache: title,
      originalLanguage: 'en',
      coverMediaId: null,
      tags: [],
      origin: 'user',
      aiModel: null,
      aiTask: null,
      authors: [],
      forkedFromRecipeId: null,
      forkedFromVersionId: null,
      defaultVariantId: null,
      collectionSlug: null,
      sourceName: null,
      archivedAt: null,
    });
    const variant = await tx.insert('recipeVariants', {
      recipeId: recipe.id,
      name: 'Original',
      description: '',
      dietTags: [],
      excludedIngredients: [],
      forkedFromVersionId: null,
      bestVersionId: null,
      sortOrder: 0,
    });
    return { recipeId: recipe.id, variantId: variant.id };
  });
}

beforeAll(async () => {
  server = await createTestServer();
  anna = await signUp(server, 'Anna');
  householdId = (await rows(anna, 'households'))[0]!.id;
  const { code } = await anna.api.call(api.createInvite, { body: { householdId } });
  ben = await signUp(server, 'Ben', { inviteCode: code });
  const list = await anna.db.write((tx) =>
    tx.insert('shoppingLists', {
      householdId,
      name: '',
      isMain: true,
      storeId: null,
      archivedAt: null,
    }),
  );
  listId = list.id;
  await anna.settle();
});

describe('local database', () => {
  test('bundled migrations are up to date', async () => {
    expect(await readFile(target, 'utf8')).toBe(await bundleMigrations());
  });

  test('migrates once, keeps its node and fetches everything again after an upgrade', async () => {
    const file = new DatabaseSync(':memory:');
    const platform = {
      now: Date.now,
      newId: () => 'id',
      newNodeId: () => crypto.randomUUID().slice(0, 8),
    };
    const first = await LocalDatabase.open(nodeDriver(file), platform);
    const nodeId = await first.readMeta('nodeId');
    await first.write((tx) => tx.setMeta('cursor', 7));
    const second = await LocalDatabase.open(nodeDriver(file), platform);
    expect(await second.readMeta('nodeId')).toBe(nodeId);
    expect(await second.readMeta('cursor')).toBe(7);

    migrations.push({ name: 'test', sql: 'create table extra (id text);' });
    const upgraded = await LocalDatabase.open(nodeDriver(file), platform);
    migrations.pop();
    expect(await upgraded.readMeta('cursor')).toBe(0);
  });

  test('a failed write changes nothing and later writes still work', async () => {
    const before = await countPending(anna.db.orm);
    await expect(
      anna.db.write(async (tx) => {
        await tx.insert('shoppingItems', item('Ghost'));
        throw new Error('stop');
      }),
    ).rejects.toThrow('stop');
    expect((await rows(anna, 'shoppingItems')).map((row) => row.text)).not.toContain('Ghost');
    expect(await countPending(anna.db.orm)).toBe(before);
    // The page says so until somebody has read it.
    expect(anna.db.hasUnsaved()).toBe(true);
    anna.db.setUnsaved(false);
  });

  test('only tells listeners of tables that changed, after the change is visible', async () => {
    const seen: string[][] = [];
    const stop = anna.db.watch(
      (orm) => orm.select({ text: tables.shoppingItems.text }).from(tables.shoppingItems),
      (result) => seen.push(result.map((row) => row.text)),
    );
    await expect.poll(() => seen.length).toBe(1);
    await anna.db.write((tx) => tx.insert('shoppingItems', item('Eggs')));
    await expect.poll(() => seen.length).toBe(2);
    expect(seen[1]).toContain('Eggs');
    const [taster] = await rows(anna, 'tasters');
    await anna.db.write((tx) => tx.update('tasters', taster!.id, { preferencesText: 'salty' }));
    stop();
    await anna.db.write((tx) => tx.insert('shoppingItems', item('Flour')));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(seen).toHaveLength(2);
  });
});

describe('two devices', () => {
  test('concurrent edits of one shopping item are both kept', async () => {
    const milk = await anna.db.write((tx) => tx.insert('shoppingItems', item('Milk')));
    await anna.settle();
    await ben.settle();
    await anna.db.write((tx) => tx.update('shoppingItems', milk.id, { checkedAt: 5 }));
    await ben.db.write((tx) => tx.update('shoppingItems', milk.id, { quantity: 3 }));
    await Promise.all([anna.settle(), ben.settle()]);
    await Promise.all([anna.settle(), ben.settle()]);
    for (const device of [anna, ben]) {
      expect(await find(device, 'shoppingItems', milk.id)).toMatchObject({
        checkedAt: 5,
        quantity: 3,
      });
    }
  });

  test('a delete and a later edit end the same on both', async () => {
    const [taster] = await ben.db.write(async (tx) => [
      await tx.insert('tasters', {
        householdId,
        name: 'Guest',
        linkedUserId: null,
        preferencesText: '',
        dietTags: [],
        avoidIngredients: [],
      }),
    ]);
    await ben.settle();
    await anna.settle();
    await anna.db.write((tx) => tx.remove('tasters', taster!.id));
    await anna.settle();
    await ben.settle();
    expect(await find(ben, 'tasters', taster!.id)).toBeNull();
  });

  test('a device that was offline for days catches up in both directions', async () => {
    ben.online = false;
    const made: string[] = [];
    for (let i = 0; i < 25; i++) {
      made.push((await ben.db.write((tx) => tx.insert('shoppingItems', item(`Ben ${i}`)))).id);
      made.push((await anna.db.write((tx) => tx.insert('shoppingItems', item(`Anna ${i}`)))).id);
    }
    await ben.sync.run();
    expect(ben.sync.status()).toMatchObject({ running: false, failure: 'offline' });
    await anna.settle();
    ben.online = true;
    await ben.settle();
    await anna.settle();
    for (const device of [anna, ben]) {
      const ids = new Set((await rows(device, 'shoppingItems')).map((row) => row.id));
      expect(made.every((id) => ids.has(id))).toBe(true);
      expect(await countPending(device.db.orm)).toBe(0);
    }
  });

  test('a lost answer leads to a second push without doing harm', async () => {
    const tea = await anna.db.write((tx) => tx.insert('shoppingItems', item('Tea')));
    anna.onAnswer = (path) => {
      if (path.endsWith('/push')) anna.online = false;
    };
    await anna.sync.run();
    expect(await countPending(anna.db.orm)).toBeGreaterThan(0);
    anna.onAnswer = null;
    anna.online = true;
    await anna.settle();
    expect(await countPending(anna.db.orm)).toBe(0);
    expect((await rows(anna, 'shoppingItems')).filter((row) => row.id === tea.id)).toHaveLength(1);
  });

  test('a change made while the push is on its way is neither lost nor undone', async () => {
    const rice = await anna.db.write((tx) => tx.insert('shoppingItems', item('Rice')));
    let edited = false;
    anna.onAnswer = async (path) => {
      if (edited || !path.endsWith('/push')) return;
      edited = true;
      await anna.db.write((tx) => tx.update('shoppingItems', rice.id, { quantity: 8 }));
    };
    await anna.settle();
    anna.onAnswer = null;
    expect(edited).toBe(true);
    await anna.settle();
    await ben.settle();
    expect(await find(anna, 'shoppingItems', rice.id)).toMatchObject({ quantity: 8 });
    expect(await find(ben, 'shoppingItems', rice.id)).toMatchObject({ quantity: 8 });
  });

  test('a change made while a sync is running is sent without waiting for the next one', async () => {
    const oats = await anna.db.write((tx) => tx.insert('shoppingItems', item('Oats')));
    const stop = anna.sync.followChanges(0);
    // The pull after the push is the last step of a run.
    let pushed = false;
    anna.onAnswer = async (path) => {
      if (path.endsWith('/push')) pushed = true;
      else if (pushed && path.includes('/pull')) {
        anna.onAnswer = null;
        await anna.db.write((tx) => tx.update('shoppingItems', oats.id, { quantity: 3 }));
      }
    };
    await anna.sync.run();
    await expect.poll(() => countPending(anna.db.orm)).toBe(0);
    stop();
    await ben.settle();
    expect(await find(ben, 'shoppingItems', oats.id)).toMatchObject({ quantity: 3 });
  });

  test('changes are followed from the moment somebody signs in', async () => {
    let signedIn = false;
    const stop = anna.sync.followChanges(0, () => signedIn);
    const tea = await anna.db.write((tx) => tx.insert('shoppingItems', item('Tea')));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await countPending(anna.db.orm)).toBe(1);
    signedIn = true;
    await anna.db.write((tx) => tx.update('shoppingItems', tea.id, { quantity: 2 }));
    await expect.poll(() => countPending(anna.db.orm)).toBe(0);
    stop();
  });

  test('a wrong clock is corrected, the last change still wins', async () => {
    const salt = await anna.db.write((tx) => tx.insert('shoppingItems', item('Salt')));
    await anna.settle();
    ben.clockOffset = 3 * 24 * 3600 * 1000;
    await ben.settle();
    await ben.db.write((tx) => tx.update('shoppingItems', salt.id, { quantity: 2 }));
    await ben.settle();
    await anna.settle();
    await anna.db.write((tx) => tx.update('shoppingItems', salt.id, { quantity: 4 }));
    await anna.settle();
    await ben.settle();
    ben.clockOffset = 0;
    expect(await find(ben, 'shoppingItems', salt.id)).toMatchObject({ quantity: 4 });
  });
});

describe('access', () => {
  test('moving a recipe shows it to the household and takes it away again', async () => {
    const personal = await library(anna, 'personal');
    const shared = await library(anna, 'household');
    const { recipeId, variantId } = await addRecipe(anna, personal, 'Wanderer');
    await anna.settle();
    await ben.settle();
    expect(await find(ben, 'recipes', recipeId)).toBeNull();

    await anna.db.write((tx) => tx.update('recipes', recipeId, { libraryId: shared }));
    await anna.settle();
    await ben.settle();
    expect(await find(ben, 'recipeVariants', variantId)).not.toBeNull();

    await anna.db.write((tx) => tx.update('recipes', recipeId, { libraryId: personal }));
    await anna.settle();
    await ben.settle();
    expect(await find(ben, 'recipes', recipeId)).toBeNull();
    expect(await find(ben, 'recipeVariants', variantId)).toBeNull();
    expect(await find(anna, 'recipeVariants', variantId)).not.toBeNull();
  });

  test('a refused change is undone and kept aside', async () => {
    await ben.db.write((tx) => tx.update('households', householdId, { name: 'Mine now' }));
    await ben.settle();
    expect(await find(ben, 'households', householdId)).toMatchObject({ name: 'My kitchen' });
    const [kept] = await ben.db.orm.select().from(rejectedChanges);
    expect(kept).toMatchObject({ code: 'forbidden', row: { name: 'Mine now' } });
  });

  test('leaving a household removes its data, joining again brings it back', async () => {
    const carl = await signUp(server, 'Carl');
    const join = async () => {
      const { code } = await anna.api.call(api.createInvite, { body: { householdId } });
      await carl.api.call(api.redeemInvite, { body: { code } });
      await carl.settle();
    };
    await join();
    const count = (await rows(carl, 'shoppingItems')).length;
    expect(count).toBeGreaterThan(0);

    await carl.db.write((tx) => tx.insert('shoppingItems', item('Never sent')));
    await anna.api.call(api.removeMember, { params: { id: householdId, userId: carl.userId } });
    await carl.settle();
    expect(await rows(carl, 'shoppingItems')).toEqual([]);
    expect(await find(carl, 'households', householdId)).toBeNull();
    expect((await rows(carl, 'libraries')).map((row) => row.kind).sort()).toEqual([
      'household',
      'personal',
    ]);
    expect(await carl.db.orm.select().from(rejectedChanges)).toHaveLength(1);

    await join();
    expect(await rows(carl, 'shoppingItems')).toHaveLength(count);
  });

  test('an expired access token is renewed without the user noticing', async () => {
    const other = await secondDevice(server, anna);
    await other.api.setTokens({ ...other.tokens!, accessToken: 'expired' });
    await Promise.all([other.api.call(api.sessions), other.api.call(api.sessions)]);
    await other.settle();
    await anna.api.call(api.logoutAll);
    await other.sync.run();
    expect(other.sync.status()).toMatchObject({ failure: 'session_expired', mustForget: true });
    const { tokens } = await anna.api.call(api.login, {
      body: {
        email: (await anna.db.readMeta('user'))!.email,
        password: 'correct horse battery',
      },
    });
    await anna.api.setTokens(tokens);
  });
});

describe('photos', () => {
  test('taken offline, sent later, one broken file does not block the others', async () => {
    const photo = await sharp({
      create: { width: 300, height: 200, channels: 3, background: '#e9d9c4' },
    })
      .jpeg()
      .toBuffer();
    anna.files.sources.set('good', new Uint8Array(photo));
    anna.files.sources.set('broken', new Uint8Array([1, 2, 3]));
    anna.online = false;
    const { recipeId } = await addRecipe(anna, await library(anna, 'household'), 'With photo');
    const ids: string[] = [];
    for (const source of ['good', 'broken', 'good', 'good', 'good']) {
      ids.push(await anna.media.add(source, recipeId));
    }
    await anna.sync.run();
    anna.online = true;
    await anna.settle();
    const states = await anna.db.orm.select().from(localMedia);
    expect(states.map(({ state, code }) => [state, code])).toEqual(
      ids.map((_, i) => (i === 1 ? ['failed', 'unsupported_image'] : ['done', null])),
    );
    await ben.settle();
    expect(await find(ben, 'media', ids[0]!)).toMatchObject({ width: 300, height: 200 });

    // Another try only concerns the photo that was refused.
    await anna.media.retry(ids);
    const waiting = await anna.db.orm
      .select()
      .from(localMedia)
      .where(eq(localMedia.state, 'pending'));
    expect(waiting.map(({ mediaId }) => mediaId)).toEqual([ids[1]]);
    await anna.settle();
  });
});

describe('a server restored from a backup', () => {
  test('gets back what only the devices still have', async () => {
    const [state] = await server.db.select().from(syncState);
    const { recipeId, variantId } = await addRecipe(
      anna,
      await library(anna, 'personal'),
      'After the backup',
    );
    await anna.settle();
    await server.db.delete(recipeVariants).where(gt(recipeVariants.serverRev, state!.rev));
    await server.db.delete(serverRecipes).where(gt(serverRecipes.serverRev, state!.rev));
    await server.db.update(syncState).set({ rev: state!.rev });

    await anna.db.write((tx) => tx.update('recipeVariants', variantId, { name: 'Edited' }));
    await anna.settle();
    const [restored] = await server.db
      .select()
      .from(recipeVariants)
      .where(eq(recipeVariants.recipeId, recipeId));
    expect(restored).toMatchObject({ name: 'Edited' });
    expect(await anna.db.orm.select().from(outbox)).toEqual([]);
    expect(await anna.db.orm.select().from(rejectedChanges)).toEqual([]);
  });

  test('signing out leaves nothing behind', async () => {
    await ben.db.wipe();
    for (const key of ['recipes', 'shoppingItems', 'households'] as const) {
      expect(await rows(ben, key)).toEqual([]);
    }
    expect(await ben.db.readMeta('user')).toBeNull();
    expect(await ben.db.readMeta('nodeId')).not.toBeNull();
  });
});
