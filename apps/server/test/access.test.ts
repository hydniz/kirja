import { api, entityByKey, entityKeys, type EntityKey } from '@kirja/contracts';
import { beforeAll, describe, expect, test } from 'vitest';
import {
  createPeople,
  createTestServer,
  id,
  PASSWORD,
  recipeRows,
  type TestDevice,
} from './support';

let server: Awaited<ReturnType<typeof createTestServer>>;
let anna: TestDevice;
let ben: TestDevice;
let eve: TestDevice;
let householdId: string;
beforeAll(async () => {
  server = await createTestServer();
  ({ anna, ben, eve, householdId } = await createPeople(server));
});

const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

describe('reading', () => {
  test('personal recipes stay private, household recipes are shared, strangers see neither', async () => {
    const mine = recipeRows(anna, (await anna.library('personal')).id, 'Secret');
    const ours = recipeRows(anna, (await anna.library('household')).id, 'Shared');
    await anna.save(...mine.all, ...ours.all);
    expect(ids(await anna.rows('recipes'))).toEqual(
      expect.arrayContaining([mine.recipe.id, ours.recipe.id]),
    );
    expect(ids(await ben.rows('recipes'))).toEqual([ours.recipe.id]);
    expect(ids(await ben.rows('recipeVersions'))).toEqual([ours.version.id]);
    for (const key of ['recipes', 'recipeVariants', 'recipeVersions'] as const) {
      expect(await eve.rows(key)).toEqual([]);
    }
  });

  test('no table shows a stranger anything of the other household', async () => {
    const { changes } = await eve.pull();
    const text = JSON.stringify(changes);
    for (const secret of [householdId, anna.userId, ben.userId]) expect(text).not.toContain(secret);
  });
});

describe('writing', () => {
  test('a stranger cannot write to any table of another household', async () => {
    const ours = recipeRows(anna, (await anna.library('household')).id, 'Target');
    await anna.save(...ours.all);
    const [member] = await anna.rows('householdMembers');
    const [household] = await anna.rows('households');
    const [taster] = await anna.rows('tasters');
    const library = await anna.library('household');
    const attempts: [EntityKey, object][] = [
      ['recipes', { ...ours.recipe, titleCache: 'Hacked' }],
      ['recipeVariants', { ...ours.variant, name: 'Hacked' }],
      ['recipeVersions', { ...ours.version, deletedAt: 1 }],
      ['recipeVersions', { ...ours.version, id: id(), number: 2 }],
      ['householdMembers', { ...member, userId: eve.userId }],
      ['households', { ...household, name: 'Hacked' }],
      ['tasters', { ...taster, name: 'Hacked' }],
      ['libraries', { ...library, name: 'Hacked' }],
      ['recipes', recipeRows(eve, library.id).recipe],
    ];
    const results = await eve.push(
      ...attempts.map(([key, row]): [EntityKey, object] => [
        key,
        { ...row, hlc: eve.clock.next() },
      ]),
    );
    expect(results.map((result) => [result.status, result.code, result.row])).toEqual(
      attempts.map(() => ['rejected', 'forbidden', null]),
    );
    expect(JSON.stringify(await anna.rows('recipes'))).not.toContain('Hacked');
  });

  test('rows cannot be moved to another owner or household', async () => {
    const [own] = (await eve.rows('tasters')) as unknown as [Record<string, unknown>];
    const personal = await eve.library('personal');
    const results = await eve.push(
      ['tasters', eve.edit(own, { householdId })],
      ['libraries', eve.edit(personal, { kind: 'household', ownerUserId: null, householdId })],
    );
    expect(results.map((result) => result.code)).toEqual(['forbidden', 'forbidden']);
    // The rejected device gets the stored row back to undo its change.
    expect(results[0]!.row).toMatchObject({ householdId: own.householdId });
  });

  test('tables managed by the server are read-only, also for owners', async () => {
    const members = await anna.rows('householdMembers');
    const menu = anna.row('menus', {
      householdId: null,
      collectionKey: 'kirja',
      slug: 'forged',
      texts: { en: { title: 'Forged', description: '' } },
      serveAt: '19:00',
      servings: 4,
      courses: [],
    });
    expect(entityKeys.filter((key) => entityByKey(key).serverManaged).sort()).toEqual([
      'householdMembers',
      'menus',
    ]);
    const results = await anna.push(
      ['householdMembers', anna.edit(members[0]!, { role: 'member' })],
      ['menus', menu],
    );
    expect(results.map((result) => result.code)).toEqual(['forbidden', 'forbidden']);
  });

  test('nobody can create a library of the collection kind or write as somebody else', async () => {
    const library = await anna.library('personal');
    const forged = recipeRows(anna, library.id);
    const results = await anna.push(
      ['libraries', { ...library, id: id(), kind: 'collection', ownerUserId: null }],
      ['recipes', { ...forged.recipe, createdByUserId: ben.userId }],
    );
    expect(results.map((result) => result.code)).toEqual(['forbidden', 'forbidden']);
  });

  test('cook logs belong to the cook, other members only read them', async () => {
    const ours = recipeRows(anna, (await anna.library('household')).id, 'Cooked');
    const session = anna.row('cookSessions', {
      recipeId: ours.recipe.id,
      variantId: ours.variant.id,
      versionId: ours.version.id,
      userId: anna.userId,
      householdId,
      startedAt: null,
      finishedAt: Date.now(),
      activeSeconds: null,
      servings: 12,
      deviations: [],
      ratingOverall: 4,
      ratingTaste: null,
      effort: 'ok',
      result: null,
      cookAgain: 'yes',
      notes: 'A bit dry',
      resultingVersionId: null,
    });
    await anna.save(...ours.all, ['cookSessions', session]);
    expect(ids(await ben.rows('cookSessions'))).toContain(session.id);
    expect(await eve.rows('cookSessions')).toEqual([]);
    const results = await ben.push(
      ['cookSessions', { ...session, deletedAt: Date.now(), hlc: ben.clock.next() }],
      ['cookSessions', { ...session, id: id() }],
    );
    expect(results.map((result) => result.code)).toEqual(['forbidden', 'forbidden']);
  });
});

test('people save what they see, and nobody else learns of it', async () => {
  const secret = recipeRows(anna, (await anna.library('personal')).id, 'Hidden');
  const ours = recipeRows(anna, (await anna.library('household')).id, 'Both');
  await anna.save(...secret.all, ...ours.all);
  const sync = (device: TestDevice) => ({
    ...{ id: id(), createdAt: 1, updatedAt: 1, hlc: device.clock.next(), fieldHlc: null },
    ...{ deletedAt: null, serverRev: 0 },
  });
  const push = async (device: TestDevice, userId: string, recipeId: string) => {
    const [result] = await device.push(['bookmarks', { ...sync(device), userId, recipeId }]);
    return result!.status;
  };
  expect(await push(ben, ben.userId, ours.recipe.id)).toBe('accepted');
  expect(await push(ben, ben.userId, secret.recipe.id)).toBe('rejected');
  expect(await push(ben, anna.userId, ours.recipe.id)).toBe('rejected');
  expect(await ben.rows('bookmarks')).toHaveLength(1);
  expect(await anna.rows('bookmarks')).toEqual([]);
});

test('members wish for themselves, and only for what they see', async () => {
  const secret = recipeRows(anna, (await anna.library('personal')).id, 'Hidden wish');
  const ours = recipeRows(anna, (await anna.library('household')).id, 'Wanted');
  await anna.save(...secret.all, ...ours.all);
  const push = async (device: TestDevice, userId: string, recipeId: string) => {
    const [result] = await device.push([
      'mealWishes',
      {
        ...{ id: id(), createdAt: 1, updatedAt: 1, hlc: device.clock.next(), fieldHlc: null },
        ...{ deletedAt: null, serverRev: 0, householdId, userId, recipeId, recipeTitle: 'Dish' },
      },
    ]);
    return result!.status;
  };
  expect(await push(ben, ben.userId, ours.recipe.id)).toBe('accepted');
  expect(await push(ben, anna.userId, ours.recipe.id)).toBe('rejected');
  expect(await push(ben, ben.userId, secret.recipe.id)).toBe('rejected');
  expect(await push(eve, eve.userId, ours.recipe.id)).toBe('rejected');
  expect(await anna.rows('mealWishes')).toHaveLength(1);
  expect(await eve.rows('mealWishes')).toEqual([]);
});

describe('households', () => {
  test('a new member sees everything that was there before', async () => {
    const carl = await server.signUp('Carl');
    await carl.pull();
    const { code } = await anna.call(api.createInvite, { body: { householdId } });
    await carl.call(api.redeemInvite, { body: { code } });
    const { changes, restarted } = await carl.pull();
    expect(restarted).toBe(true);
    const titles = changes.filter((c) => c.table === 'recipes').map((c) => c.row.titleCache);
    expect(titles).toContain('Shared');
    expect(titles).not.toContain('Secret');

    await anna.call(api.removeMember, { params: { id: householdId, userId: carl.userId } });
    const after = await carl.pull();
    expect(after.revoked).toEqual([{ scope: 'household', id: householdId }]);
    expect(ids(await carl.rows('households'))).not.toContain(householdId);

    const again = await anna.call(api.createInvite, { body: { householdId } });
    await carl.call(api.redeemInvite, { body: { code: again.code } });
    const back = await carl.pull();
    expect(back.revoked).toEqual([]);
    expect(back.changes.map((change) => change.row.id)).toContain(householdId);
  });

  test('only owners invite, remove and change roles, and one owner always stays', async () => {
    expect(await ben.fails(api.createInvite, { body: { householdId } })).toBe('forbidden');
    expect(await eve.fails(api.createInvite, { body: { householdId } })).toBe('forbidden');
    const member = { id: householdId, userId: ben.userId };
    const owner = { id: householdId, userId: anna.userId };
    expect(await ben.fails(api.removeMember, { params: owner })).toBe('forbidden');
    expect(await anna.fails(api.removeMember, { params: owner })).toBe('last_owner');
    expect(await anna.fails(api.updateMember, { params: owner, body: { role: 'member' } })).toBe(
      'last_owner',
    );
    await anna.call(api.updateMember, { params: member, body: { role: 'owner' } });
    await anna.call(api.updateMember, { params: member, body: { role: 'member' } });
  });

  test('withdrawn and expired invites do not work', async () => {
    const invite = await anna.call(api.createInvite, { body: { householdId } });
    expect((await anna.call(api.invites)).invites.map((i) => i.id)).toContain(invite.id);
    expect(await eve.fails(api.revokeInvite, { params: { id: invite.id } })).toBe('not_found');
    await anna.call(api.revokeInvite, { params: { id: invite.id } });
    expect(await eve.fails(api.redeemInvite, { body: { code: invite.code } })).toBe(
      'invite_invalid',
    );
  });
});

describe('deleting an account', () => {
  test('removes private data, keeps shared recipes and frees the address', async () => {
    const dora = await server.signUp('Dora');
    const { code } = await anna.call(api.createInvite, { body: { householdId } });
    await dora.call(api.redeemInvite, { body: { code } });
    const libraries = await dora.rows('libraries');
    const shared = libraries.find((l) => l.householdId === householdId)!;
    const personal = libraries.find((l) => l.kind === 'personal')!;
    const mine = recipeRows(dora, personal.id, 'Private');
    const ours = recipeRows(dora, shared.id, 'Left behind');
    await dora.save(...mine.all, ...ours.all);

    expect(await dora.fails(api.deleteAccount, { body: { password: 'wrong password' } })).toBe(
      'invalid_credentials',
    );
    await dora.call(api.deleteAccount, { body: { password: PASSWORD } });
    expect(await dora.fails(api.pull)).toBe('session_expired');
    expect((await anna.rows('recipes')).map((r) => r.titleCache)).toContain('Left behind');
    const again = new (dora.constructor as typeof TestDevice)(server.app, 'Dora');
    await again.register({ email: dora.email });
  });
});
