import { api, displaySchema } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, test } from 'vitest';
import { helpedAccounts, passwordLinks } from '../src/db/schema';
import { createPeople, createTestServer, PASSWORD, TestDevice } from './support';

const display = displaySchema.parse({ textSize: 'huge', simple: true });
let server: Awaited<ReturnType<typeof createTestServer>>;
let anna: TestDevice;
let ben: TestDevice;
let eve: TestDevice;
let householdId: string;
beforeEach(async () => {
  server = await createTestServer();
  ({ anna, ben, eve, householdId } = await createPeople(server));
});

const setUp = (by: TestDevice) =>
  by.call(api.createHelpedAccount, {
    params: { id: householdId },
    body: { displayName: 'Otto', locale: 'de', display },
  });
const start = (code: string) =>
  new TestDevice(server.app, 'tablet').call(api.start, { body: { code } });

test('an owner sets up an account, its code signs in once with the chosen options', async () => {
  await expect(setUp(ben)).rejects.toThrow('forbidden');
  await expect(setUp(eve)).rejects.toThrow('forbidden');
  const { code, userId } = await setUp(anna);
  const members = await ben.rows('householdMembers');
  expect(members.map((member) => member.displayName)).toContain('Otto');

  const answer = await start(code);
  expect(answer.user).toEqual({ id: userId, email: '', displayName: 'Otto', isAdmin: false });
  expect(answer.display).toEqual(display);
  expect(answer.tokens).not.toBeNull();
  await expect(start(code)).rejects.toThrow('link_invalid');
});

test('a code ends after a day, and with a newer one', async () => {
  const { code, userId, expiresAt } = await setUp(anna);
  expect(expiresAt - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000);
  const params = { id: householdId, userId };
  const body = { display, endSessions: false };
  const next = await anna.call(api.renewStartCode, { params, body });
  await expect(start(code)).rejects.toThrow('link_invalid');
  await server.db
    .update(helpedAccounts)
    .set({ expiresAt: Date.now() - 1 })
    .where(eq(helpedAccounts.userId, userId));
  await expect(start(next.code)).rejects.toThrow('link_invalid');
});

test('only who set the account up makes another code, and never for other accounts', async () => {
  const { userId } = await setUp(anna);
  const body = { display, endSessions: false };
  const renew = (by: TestDevice, whose: string) =>
    by.call(api.renewStartCode, { params: { id: householdId, userId: whose }, body });
  await expect(renew(ben, userId)).rejects.toThrow('forbidden');
  await expect(renew(eve, userId)).rejects.toThrow('forbidden');
  await expect(renew(anna, ben.userId)).rejects.toThrow('not_found');
  await anna.call(api.updateMember, {
    params: { id: householdId, userId: ben.userId },
    body: { role: 'owner' },
  });
  await expect(renew(ben, userId)).rejects.toThrow('not_found');
  const { accounts } = await anna.call(api.helpedAccounts, { params: { id: householdId } });
  expect(accounts).toEqual([{ userId, display }]);
  await renew(anna, userId);
});

test('a lost device can be signed out, and an own password ends the help', async () => {
  const { code, userId } = await setUp(anna);
  const params = { id: householdId, userId };
  const tablet = new TestDevice(server.app, 'tablet');
  tablet.enter(await tablet.call(api.start, { body: { code } }));
  const next = await anna.call(api.renewStartCode, {
    params,
    body: { display, endSessions: true },
  });
  await expect(tablet.call(api.sessions)).rejects.toThrow('session_expired');

  const phone = new TestDevice(server.app, 'phone');
  phone.enter(await phone.call(api.start, { body: { code: next.code } }));
  const body = { email: 'otto@example.com', newPassword: 'a long enough secret' };
  expect((await phone.call(api.addPassword, { body })).email).toBe('otto@example.com');
  await expect(phone.call(api.addPassword, { body })).rejects.toThrow();
  await expect(
    anna.call(api.renewStartCode, { params, body: { display, endSessions: false } }),
  ).rejects.toThrow('not_found');
  const signIn = { email: 'otto@example.com', password: 'a long enough secret' };
  await tablet.call(api.login, { body: signIn });
});

test('such an account can be blocked, listed and deleted like any other', async () => {
  const { code, userId } = await setUp(anna);
  const admin = anna;
  const listed = async () => (await admin.call(api.adminUsers)).users.map(({ id }) => id);
  const params = { id: userId };
  await admin.call(api.adminUpdateUser, { params, body: { disabled: true } });
  expect(await listed()).toContain(userId);
  await expect(start(code)).rejects.toThrow('link_invalid');
  await admin.call(api.adminUpdateUser, { params, body: { disabled: false } });
  await expect(admin.call(api.adminPasswordLink, { params })).rejects.toThrow('not_found');
  expect(await server.db.select().from(passwordLinks)).toEqual([]);

  const phone = new TestDevice(server.app, 'phone');
  phone.enter(await phone.call(api.start, { body: { code } }));
  await phone.call(api.deleteAccount, { body: { password: '' } });
  expect(await listed()).not.toContain(userId);
  // Everybody else still needs the password.
  await expect(ben.call(api.deleteAccount, { body: { password: '' } })).rejects.toThrow(
    'invalid_credentials',
  );
  await ben.call(api.deleteAccount, { body: { password: PASSWORD } });
});
