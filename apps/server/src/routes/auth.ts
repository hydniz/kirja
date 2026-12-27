import { api, asksToForget, type AuthResponse } from '@kirja/contracts';
import { and, count, eq, isNull } from 'drizzle-orm';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { consumeInvite, createAccount, deleteAccount, isDeleted, toUser } from '../accounts';
import { hashPassword, isWeakPassword, verifyPassword } from '../auth/password';
import { FailureLimiter, RequestLimiter } from '../auth/rate-limit';
import { ACCESS_SECONDS, REFRESH_SECONDS, type SessionTokens } from '../auth/sessions';
import { helpedAccounts, syncState, users } from '../db/schema';
import { ApiError } from '../errors';
import {
  ACCESS_COOKIE,
  clientAddress,
  isNativeClient,
  isSecureRequest,
  OK,
  REFRESH_COOKIE,
} from '../http';
import { redeemStartCode } from '../helped-accounts';
import { logEvent } from '../log';
import { createPasswordLink, readPasswordLink, redeemPasswordLink } from '../password-links';
import { readServerSettings } from '../server-settings';
import type { RouteDeps } from './deps';

const invalidCredentials = () =>
  new ApiError('invalid_credentials', 'E-mail address or password is wrong');

export function authRoutes({ handle, db, config, sessions, storage, notifier }: RouteDeps) {
  const perAddress = new FailureLimiter(20);
  const perAccount = new FailureLimiter(5);
  const registrations = new RequestLimiter(20, 60 * 60 * 1000);

  function respond(c: Context, user: AuthResponse['user'], tokens: SessionTokens): AuthResponse {
    if (isNativeClient(c)) return { user, tokens: { ...tokens, expiresIn: ACCESS_SECONDS } };
    const options = {
      httpOnly: true,
      secure: isSecureRequest(c, config),
      sameSite: 'Lax',
    } as const;
    setCookie(c, ACCESS_COOKIE, tokens.accessToken, {
      ...options,
      path: '/api',
      maxAge: ACCESS_SECONDS,
    });
    setCookie(c, REFRESH_COOKIE, tokens.refreshToken, {
      ...options,
      path: '/api/auth',
      maxAge: REFRESH_SECONDS,
    });
    return { user, tokens: null };
  }

  function clearCookies(c: Context) {
    deleteCookie(c, ACCESS_COOKIE, { path: '/api' });
    deleteCookie(c, REFRESH_COOKIE, { path: '/api/auth' });
  }

  /** Photos stay in the cache of a browser for long, they have to go with the rest. */
  const emptyCache = (c: Context) => c.header('Clear-Site-Data', '"cache"');

  const clientName = (c: Context) => (isNativeClient(c) ? 'native' : 'web');

  handle(api.register, async ({ c, body }) => {
    registrations.hit(clientAddress(c, config));
    const email = body.email.toLowerCase();
    if (isWeakPassword(body.password, email)) {
      throw new ApiError('weak_password', 'This password is very common');
    }
    const passwordHash = await hashPassword(body.password);

    const user = await db.transaction(async (tx) => {
      // Two people registering at once on a fresh server must not both become admin.
      await tx.select().from(syncState).for('update');
      const [existing] = await tx.select({ total: count() }).from(users);
      const isFirst = existing!.total === 0;
      const { registration } = await readServerSettings(tx, config);
      if (!isFirst && registration === 'closed') {
        throw new ApiError('registration_closed', 'Registration is closed');
      }
      if (!isFirst && registration === 'invite' && !body.inviteCode) {
        throw new ApiError('invite_required', 'An invite is needed');
      }
      const invite = body.inviteCode ? await consumeInvite(tx, body.inviteCode) : null;
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (taken) throw new ApiError('email_taken', 'There is already an account');
      return createAccount(tx, {
        email,
        passwordHash,
        displayName: body.displayName,
        locale: body.locale,
        isAdmin: isFirst,
        householdName: body.householdName,
        joinHouseholdId: invite?.householdId ?? null,
      });
    });
    notifier.notify();
    logEvent('registered', { userId: user.id, admin: user.isAdmin });
    return respond(c, toUser(user), await sessions.create(db, user.id, clientName(c)));
  });

  handle(api.login, async ({ c, body }) => {
    const email = body.email.toLowerCase();
    const address = clientAddress(c, config);
    perAddress.check(address);
    perAccount.check(email);
    const [user] = await db.select().from(users).where(eq(users.email, email));
    const valid = await verifyPassword(body.password, user?.passwordHash ?? null);
    if (!user || !valid || user.disabledAt !== null) {
      perAddress.fail(address);
      perAccount.fail(email);
      logEvent('login_failed');
      throw invalidCredentials();
    }
    perAccount.succeed(email);
    logEvent('login', { userId: user.id });
    return respond(c, toUser(user), await sessions.create(db, user.id, clientName(c)));
  });

  handle(api.refresh, async ({ c, body }) => {
    const token = isNativeClient(c) ? body.refreshToken : getCookie(c, REFRESH_COOKIE);
    if (!token) throw new ApiError('unauthorized', 'No refresh token');
    try {
      const { userId, ...tokens } = await sessions.rotate(db, token);
      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user || user.disabledAt !== null) {
        throw new ApiError('session_expired', 'Sign in again');
      }
      return respond(c, toUser(user), tokens);
    } catch (error) {
      // A browser that closes before its data is gone has to get the same answer again.
      if (error instanceof ApiError) {
        if (asksToForget(error.details)) emptyCache(c);
        else clearCookies(c);
      }
      throw error;
    }
  });

  handle(api.logout, async ({ c, sessionId }) => {
    await sessions.end(db, sessionId);
    clearCookies(c);
    emptyCache(c);
    return OK;
  });

  handle(api.logoutAll, async ({ c, userId }) => {
    await sessions.endAllAndForget(db, userId);
    clearCookies(c);
    emptyCache(c);
    logEvent('logout_all', { userId });
    return OK;
  });

  handle(api.sessions, async ({ userId, sessionId }) => ({
    sessions: (await sessions.list(db, userId)).map((session) => ({
      id: session.id,
      client: session.client,
      createdAt: session.createdAt,
      lastUsedAt: session.lastUsedAt,
      current: session.id === sessionId,
    })),
  }));

  async function requirePassword(userId: string, password: string) {
    perAccount.check(userId);
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      perAccount.fail(userId);
      throw invalidCredentials();
    }
    perAccount.succeed(userId);
    return user;
  }

  /** An account without a password has none to ask for, being signed in is all there is. */
  async function requireOwnPassword(userId: string, password: string) {
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    return user && user.email === null && user.passwordHash === null
      ? user
      : requirePassword(userId, password);
  }

  handle(api.changePassword, async ({ body, userId, sessionId }) => {
    const user = await requirePassword(userId, body.currentPassword);
    if (isWeakPassword(body.newPassword, user.email ?? '')) {
      throw new ApiError('weak_password', 'This password is very common');
    }
    const passwordHash = await hashPassword(body.newPassword);
    await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
    await sessions.endAll(db, userId, sessionId);
    logEvent('password_changed', { userId });
    return OK;
  });

  handle(api.redeemPasswordLink, async ({ c, body }) => {
    const address = clientAddress(c, config);
    perAddress.check(address);
    try {
      const { email } = await readPasswordLink(db, body.code);
      if (isWeakPassword(body.newPassword, email!)) {
        throw new ApiError('weak_password', 'This password is very common');
      }
      const user = await redeemPasswordLink(db, body.code, await hashPassword(body.newPassword));
      await sessions.endAll(db, user.id);
      perAccount.succeed(email!);
      logEvent('password_changed', { userId: user.id });
      return { email: email! };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'link_invalid') perAddress.fail(address);
      throw error;
    }
  });

  handle(api.start, async ({ c, body }) => {
    const address = clientAddress(c, config);
    perAddress.check(address);
    try {
      const { user, display } = await redeemStartCode(db, body.code);
      logEvent('start_code_used', { userId: user.id });
      const tokens = await sessions.create(db, user.id, clientName(c));
      return { ...respond(c, toUser(user), tokens), display };
    } catch (error) {
      if (error instanceof ApiError && error.code === 'link_invalid') perAddress.fail(address);
      throw error;
    }
  });

  handle(api.addPassword, async ({ body, userId }) => {
    const email = body.email.toLowerCase();
    if (isWeakPassword(body.newPassword, email)) {
      throw new ApiError('weak_password', 'This password is very common');
    }
    const passwordHash = await hashPassword(body.newPassword);
    const user = await db.transaction(async (tx) => {
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
      if (taken) throw new ApiError('email_taken', 'There is already an account');
      const [changed] = await tx
        .update(users)
        .set({ email, passwordHash })
        .where(and(eq(users.id, userId), isNull(users.email)))
        .returning();
      if (!changed) throw new ApiError('conflict', 'This account has a password');
      // From now on nobody else can make a code for this account.
      await tx.delete(helpedAccounts).where(eq(helpedAccounts.userId, userId));
      return changed;
    });
    logEvent('password_added', { userId });
    return toUser(user);
  });

  handle(api.adminPasswordLink, async ({ params }) => {
    const link = await createPasswordLink(db, params.id);
    logEvent('password_link_created', { userId: params.id });
    return link;
  });

  handle(api.deleteAccount, async ({ c, body, userId }) => {
    const user = await requireOwnPassword(userId, body.password);
    if (user.isAdmin) await requireAnotherAdmin(userId);
    const orphans = await deleteAccount(db, userId);
    await Promise.all(orphans.map((key) => storage.remove(key)));
    notifier.notify();
    clearCookies(c);
    logEvent('account_deleted', { userId });
    return OK;
  });

  async function requireAnotherAdmin(userId: string) {
    const others = await db.select().from(users);
    const active = others.filter((user) => user.id !== userId && !isDeleted(user));
    if (active.length > 0 && !active.some((user) => user.isAdmin)) {
      throw new ApiError('last_owner', 'Make someone else admin first');
    }
  }

  handle(api.adminUsers, async () => ({
    users: (await db.select().from(users))
      .filter((user) => !isDeleted(user))
      .map((user) => ({
        ...toUser(user),
        createdAt: user.createdAt,
        disabledAt: user.disabledAt,
      })),
  }));

  handle(api.adminUpdateUser, async ({ params, body, userId }) => {
    if (params.id === userId) throw new ApiError('conflict', 'Not possible for the own account');
    const changes = {
      ...(body.isAdmin === undefined ? {} : { isAdmin: body.isAdmin }),
      ...(body.disabled === undefined ? {} : { disabledAt: body.disabled ? Date.now() : null }),
    };
    if (Object.keys(changes).length > 0) {
      const changed = await db
        .update(users)
        .set(changes)
        .where(eq(users.id, params.id))
        .returning({ id: users.id });
      if (changed.length === 0) throw new ApiError('not_found', 'No such user');
    }
    if (body.disabled) await sessions.endAll(db, params.id);
    logEvent('user_changed_by_admin', { userId: params.id });
    return OK;
  });
}
