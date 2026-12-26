import { api } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { passwordLinks } from '../src/db/schema';
import { createTestServer, PASSWORD, TestDevice } from './support';

const NEW = 'another long password';

test('someone who forgot the password chooses a new one with a link from an admin', async () => {
  const server = await createTestServer();
  const admin = await server.signUp('Alex');
  const mia = await server.signUp('Mia');
  const { users } = await admin.call(api.adminUsers);
  const { email } = users.find((user) => user.id === mia.userId)!;
  const params = { id: mia.userId };

  await expect(mia.call(api.adminPasswordLink, { params })).rejects.toThrow('forbidden');
  const old = await admin.call(api.adminPasswordLink, { params });
  const { code } = await admin.call(api.adminPasswordLink, { params });
  const phone = new TestDevice(server.app, 'phone');
  const choose = (body: { code: string; newPassword: string }) =>
    phone.call(api.redeemPasswordLink, { body });

  // Only the newest link works, a bad password does not use it up, and it works once.
  await expect(choose({ code: old.code, newPassword: NEW })).rejects.toThrow('link_invalid');
  await expect(choose({ code, newPassword: 'password1234' })).rejects.toThrow('weak_password');
  expect(await choose({ code, newPassword: NEW })).toEqual({ email });
  await expect(choose({ code, newPassword: NEW })).rejects.toThrow('link_invalid');

  await expect(mia.call(api.sessions)).rejects.toThrow('session_expired');
  await expect(phone.call(api.login, { body: { email, password: PASSWORD } })).rejects.toThrow(
    'invalid_credentials',
  );
  await phone.call(api.login, { body: { email, password: NEW } });
});

test('a link ends after a day, and with a blocked account', async () => {
  const server = await createTestServer();
  const admin = await server.signUp('Alex');
  const mia = await server.signUp('Mia');
  const params = { id: mia.userId };
  const { code, expiresAt } = await admin.call(api.adminPasswordLink, { params });
  expect(expiresAt - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000);
  const choose = () => admin.call(api.redeemPasswordLink, { body: { code, newPassword: NEW } });

  await admin.call(api.adminUpdateUser, { params, body: { disabled: true } });
  await expect(choose()).rejects.toThrow('link_invalid');
  await expect(admin.call(api.adminPasswordLink, { params })).rejects.toThrow('conflict');
  await admin.call(api.adminUpdateUser, { params, body: { disabled: false } });
  await server.db
    .update(passwordLinks)
    .set({ expiresAt: Date.now() - 1 })
    .where(eq(passwordLinks.userId, mia.userId));
  await expect(choose()).rejects.toThrow('link_invalid');
});
