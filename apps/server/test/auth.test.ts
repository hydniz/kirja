import { asksToForget, api, CLIENT_HEADER } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, test } from 'vitest';
import { isWeakPassword } from '../src/auth/password';
import { FailureLimiter } from '../src/auth/rate-limit';
import { authSessions, users } from '../src/db/schema';
import { createTestServer, PASSWORD, TestDevice } from './support';

type Server = Awaited<ReturnType<typeof createTestServer>>;
let server: Server;
beforeAll(async () => {
  server = await createTestServer();
});

describe('registration', () => {
  test('the first user becomes admin, gets a household, two libraries and settings', async () => {
    const fresh = await createTestServer({ REGISTRATION_MODE: 'closed' });
    const first = await fresh.signUp('First');
    const { users: accounts } = await first.call(api.adminUsers);
    expect(accounts).toMatchObject([{ isAdmin: true, displayName: 'First' }]);
    expect((await first.rows('households')).map((h) => h.name)).toEqual(['My kitchen']);
    expect((await first.rows('libraries')).map((l) => l.kind).sort()).toEqual([
      'household',
      'personal',
    ]);
    const [settings] = await first.rows('userSettings');
    expect(settings).toMatchObject({ id: first.userId, recipeLanguages: ['en'] });
    expect(settings!.defaultLibraryId).toBe((await first.library('personal')).id);
    expect(await fresh.signUp('Second').catch((e: Error) => e.message)).toContain(
      'registration_closed',
    );
  });

  test('only one of two simultaneous first users becomes admin', async () => {
    const fresh = await createTestServer();
    const people = await Promise.all([fresh.signUp('One'), fresh.signUp('Two')]);
    const admins = await fresh.db.select().from(users).where(eq(users.isAdmin, true));
    expect(people).toHaveLength(2);
    expect(admins).toHaveLength(1);
  });

  test('needs an invite by default', async () => {
    const fresh = await createTestServer({ REGISTRATION_MODE: 'invite' });
    const admin = await fresh.signUp('Admin');
    await expect(fresh.signUp('Guest')).rejects.toThrow('invite_required');
    const { code } = await admin.call(api.createInvite, { body: { householdId: null } });
    const guest = await fresh.signUp('Guest', { inviteCode: code.toLowerCase() });
    expect(await guest.householdId()).not.toBe(await admin.householdId());
    await expect(fresh.signUp('Again', { inviteCode: code })).rejects.toThrow('invite_invalid');
  });

  test('refuses weak passwords and addresses that are taken', async () => {
    const device = new TestDevice(server.app, 'Weak');
    const body = { email: 'weak@example.com', displayName: 'Weak', locale: 'de' } as const;
    expect(await device.fails(api.register, { body: { ...body, password: 'short' } })).toBe(
      'validation_failed',
    );
    expect(await device.fails(api.register, { body: { ...body, password: 'Passwort123' } })).toBe(
      'weak_password',
    );
    await device.register({ email: 'weak@example.com' });
    expect(
      await device.fails(api.register, {
        body: { ...body, email: 'WEAK@example.com', password: PASSWORD },
      }),
    ).toBe('email_taken');
    expect(isWeakPassword('someone@example.com', 'someone@example.com')).toBe(true);
    expect(isWeakPassword('aaaaaaaaaaaa', 'a@example.com')).toBe(true);
  });
});

describe('sign-in', () => {
  test('answers the same for a wrong password and an unknown address', async () => {
    const user = await server.signUp('Login');
    const stranger = new TestDevice(server.app, 'Stranger');
    expect(
      await stranger.fails(api.login, { body: { email: user.email, password: 'wrong password' } }),
    ).toBe('invalid_credentials');
    expect(
      await stranger.fails(api.login, {
        body: { email: 'nobody@example.com', password: PASSWORD },
      }),
    ).toBe('invalid_credentials');
    const { user: found } = await stranger.call(api.login, {
      body: { email: user.email.toUpperCase(), password: PASSWORD },
    });
    expect(found.id).toBe(user.userId);
  });

  test('slows down after repeated failures for one account', async () => {
    const user = await server.signUp('Target');
    const attacker = new TestDevice(server.app, 'Attacker');
    const guess = { body: { email: user.email, password: 'wrong password' } };
    for (let i = 0; i < 6; i++) await attacker.fails(api.login, guess);
    expect(await attacker.fails(api.login, guess)).toBe('rate_limited');
  });

  test('the delay doubles and is forgotten after a success', () => {
    let now = 0;
    const limiter = new FailureLimiter(1, () => now);
    const blocked = () => {
      try {
        limiter.check('key');
        return false;
      } catch {
        return true;
      }
    };
    limiter.fail('key');
    expect(blocked()).toBe(false);
    limiter.fail('key');
    now = 1999;
    expect(blocked()).toBe(true);
    now = 2000;
    expect(blocked()).toBe(false);
    limiter.fail('key');
    now = 5999;
    expect(blocked()).toBe(true);
    limiter.succeed('key');
    expect(blocked()).toBe(false);
  });
});

describe('sessions', () => {
  test('a refresh token works once, a quick retry is tolerated, later reuse ends the session', async () => {
    const user = await server.signUp('Rotate');
    const first = user.refreshToken;
    const { tokens } = await user.call(api.refresh, { body: { refreshToken: first } });
    expect(tokens!.refreshToken).not.toBe(first);
    const retry = await user.call(api.refresh, { body: { refreshToken: first } });

    await server.db
      .update(authSessions)
      .set({ rotatedAt: Date.now() - 120_000 })
      .where(eq(authSessions.userId, user.userId));
    expect(await user.fails(api.refresh, { body: { refreshToken: first } })).toBe(
      'session_expired',
    );
    expect(
      await user.fails(api.refresh, { body: { refreshToken: retry.tokens!.refreshToken } }),
    ).toBe('session_expired');
    expect(await user.fails(api.sessions)).toBe('session_expired');
  });

  test('signing out everywhere ends all devices at once', async () => {
    const phone = await server.signUp('Phone');
    const tablet = new TestDevice(server.app, 'Tablet');
    const { tokens } = await tablet.call(api.login, {
      body: { email: phone.email, password: PASSWORD },
    });
    tablet.accessToken = tokens!.accessToken;
    expect((await phone.call(api.sessions)).sessions).toHaveLength(2);
    await phone.call(api.logoutAll);
    expect(await tablet.fails(api.sessions)).toBe('session_expired');
  });

  test('signing out everywhere tells the other devices to remove their data', async () => {
    const user = await server.signUp('Lost');
    const signIn = async (password: string) => {
      const { tokens } = await user.call(api.login, { body: { email: user.email, password } });
      return tokens!;
    };
    /** What a device gets that asks with an old token. */
    const answer = async (refreshToken: string) => {
      const response = await server.app.request('/api/auth/refresh', {
        method: 'POST',
        headers: { [CLIENT_HEADER]: 'native', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      return (await response.json()) as { code?: string; details?: unknown };
    };
    const phone = await signIn(PASSWORD);
    const newPassword = 'another long password';
    // A new password alone ends the session, the data stays.
    await user.call(api.changePassword, { body: { currentPassword: PASSWORD, newPassword } });
    const ended = await answer(phone.refreshToken);
    expect(ended).toMatchObject({ code: 'session_expired' });
    expect(asksToForget(ended.details)).toBe(false);

    const tablet = await signIn(newPassword);
    await user.call(api.logoutAll);
    // Also the phone, whose session had ended before.
    for (const { refreshToken } of [phone, tablet]) {
      const told = await answer(refreshToken);
      expect(told.code).toBe('session_expired');
      expect(asksToForget(told.details)).toBe(true);
    }
    // Signing in again starts fresh and does not list the ended ones.
    user.accessToken = (await signIn(newPassword)).accessToken;
    expect((await user.call(api.sessions)).sessions).toHaveLength(1);
    expect(asksToForget((await answer(tablet.refreshToken)).details)).toBe(true);
  });

  test('changing the password keeps this device and ends the others', async () => {
    const user = await server.signUp('Change');
    const other = new TestDevice(server.app, 'Other');
    const { tokens } = await other.call(api.login, {
      body: { email: user.email, password: PASSWORD },
    });
    other.accessToken = tokens!.accessToken;
    const newPassword = 'another long password';
    expect(
      await user.fails(api.changePassword, {
        body: { currentPassword: 'not my password', newPassword },
      }),
    ).toBe('invalid_credentials');
    await user.call(api.changePassword, { body: { currentPassword: PASSWORD, newPassword } });
    expect((await user.call(api.sessions)).sessions).toHaveLength(1);
    expect(await other.fails(api.sessions)).toBe('session_expired');
  });

  test('requests without or with a forged token are refused', async () => {
    const nobody = new TestDevice(server.app, 'Nobody');
    expect(await nobody.fails(api.pull)).toBe('unauthorized');
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    nobody.accessToken = `${part({ alg: 'none' })}.${part({ sub: 'x', sid: 'y' })}.`;
    expect(await nobody.fails(api.pull)).toBe('unauthorized');
  });
});

describe('browser sessions', () => {
  const body = JSON.stringify({
    email: 'web@example.com',
    password: PASSWORD,
    displayName: 'Web',
    locale: 'de',
  });
  const send = (path: string, headers: Record<string, string>, content = body) =>
    server.app.request(`http://localhost${path}`, { method: 'POST', body: content, headers });

  test('use httpOnly cookies and never see a token', async () => {
    const response = await send('/api/auth/register', { [CLIENT_HEADER]: 'web' });
    expect(await response.json()).toMatchObject({ tokens: null });
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    for (const cookie of cookies) expect(cookie).toMatch(/HttpOnly.*SameSite=Lax/i);
    expect(cookies.find((c) => c.startsWith('kirja_refresh'))).toContain('Path=/api/auth');

    const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
    expect((await server.app.request('/api/auth/sessions', { headers: { cookie } })).status).toBe(
      200,
    );

    const logout = (headers: Record<string, string>) =>
      send('/api/auth/logout', { cookie, ...headers }, '');
    expect((await logout({})).status).toBe(403);
    expect((await logout({ [CLIENT_HEADER]: 'web', Origin: 'https://evil.example' })).status).toBe(
      403,
    );
    expect((await logout({ [CLIENT_HEADER]: 'web', 'Sec-Fetch-Site': 'cross-site' })).status).toBe(
      403,
    );
    expect((await logout({ [CLIENT_HEADER]: 'web', Origin: 'http://localhost:3000' })).status).toBe(
      200,
    );
  });

  test('cookies are marked secure behind HTTPS', async () => {
    const secure = await createTestServer({ PUBLIC_URL: 'https://kirja.example.com' });
    const response = await secure.app.request('/api/auth/register', {
      method: 'POST',
      body,
      headers: { [CLIENT_HEADER]: 'web', Origin: 'https://kirja.example.com' },
    });
    expect(response.status).toBe(200);
    for (const cookie of response.headers.getSetCookie()) expect(cookie).toContain('Secure');
  });
});

describe('administration', () => {
  test('is closed to others and can block an account', async () => {
    const fresh = await createTestServer();
    const admin = await fresh.signUp('Admin');
    const user = await fresh.signUp('User');
    expect(await user.fails(api.adminUsers)).toBe('forbidden');
    const params = { id: user.userId };
    await admin.call(api.adminUpdateUser, { params, body: { disabled: true } });
    expect(await user.fails(api.pull)).toBe('session_expired');
    expect(await user.fails(api.login, { body: { email: user.email, password: PASSWORD } })).toBe(
      'invalid_credentials',
    );
    expect(
      await admin.fails(api.adminUpdateUser, {
        params: { id: admin.userId },
        body: { disabled: true },
      }),
    ).toBe('conflict');
  });
});
