import { and, eq, gt, lt, ne, or } from 'drizzle-orm';
import { sign, verify } from 'hono/jwt';
import type { Db, Tx } from '../db/database';
import { authSessions, users } from '../db/schema';
import { ApiError } from '../errors';
import { newId, randomToken, sha256 } from '../ids';
import { logEvent } from '../log';

export const ACCESS_SECONDS = 15 * 60;
export const REFRESH_SECONDS = 90 * 24 * 60 * 60;
/**
 * A phone can lose the answer to a refresh and try again with the old token. Within this time
 * that is taken as a retry, later as a stolen token.
 */
const RETRY_MS = 60 * 1000;

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}
export interface Identity {
  userId: string;
  sessionId: string;
}

export class SessionService {
  constructor(
    private readonly secret: string,
    private readonly now: () => number = Date.now,
  ) {}

  async create(db: Db | Tx, userId: string, client: string): Promise<SessionTokens> {
    const id = newId();
    const refreshToken = randomToken();
    const now = this.now();
    await db.insert(authSessions).values({
      id,
      userId,
      refreshHash: sha256(refreshToken),
      rotatedAt: now,
      client,
      createdAt: now,
      lastUsedAt: now,
      expiresAt: now + REFRESH_SECONDS * 1000,
    });
    return { accessToken: await this.accessToken({ userId, sessionId: id }), refreshToken };
  }

  async rotate(db: Db, refreshToken: string): Promise<SessionTokens & { userId: string }> {
    const hash = sha256(refreshToken);
    const now = this.now();
    const next = randomToken();

    const result = await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(authSessions)
        .where(or(eq(authSessions.refreshHash, hash), eq(authSessions.previousHash, hash)))
        .for('update');
      if (!session || session.expiresAt <= now) return null;

      const reused = session.refreshHash !== hash;
      if (reused && now - session.rotatedAt > RETRY_MS) {
        await tx.delete(authSessions).where(eq(authSessions.id, session.id));
        logEvent('refresh_token_reused', { userId: session.userId });
        return null;
      }
      await tx
        .update(authSessions)
        .set({
          refreshHash: sha256(next),
          previousHash: hash,
          // A retry must not extend the time in which the old token is still taken.
          rotatedAt: reused ? session.rotatedAt : now,
          lastUsedAt: now,
          expiresAt: now + REFRESH_SECONDS * 1000,
        })
        .where(eq(authSessions.id, session.id));
      return { userId: session.userId, sessionId: session.id };
    });
    // Thrown out here, because an error inside would undo the removal of the session.
    if (!result) throw new ApiError('session_expired', 'Sign in again');
    return {
      accessToken: await this.accessToken(result),
      refreshToken: next,
      userId: result.userId,
    };
  }

  /** Checks the signature and that the session still exists, so signing out works at once. */
  async identify(db: Db, accessToken: string): Promise<Identity> {
    const payload = await verify(accessToken, this.secret, 'HS256').catch(() => null);
    const sessionId = payload?.sid;
    const userId = payload?.sub;
    if (typeof sessionId !== 'string' || typeof userId !== 'string') {
      throw new ApiError('unauthorized', 'Missing or expired access token');
    }
    const [row] = await db
      .select({ disabledAt: users.disabledAt })
      .from(authSessions)
      .innerJoin(users, eq(users.id, authSessions.userId))
      .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, userId)));
    if (!row || row.disabledAt !== null) throw new ApiError('session_expired', 'Sign in again');
    return { userId, sessionId };
  }

  async end(db: Db | Tx, sessionId: string): Promise<void> {
    await db.delete(authSessions).where(eq(authSessions.id, sessionId));
  }

  async endAll(db: Db | Tx, userId: string, exceptSessionId?: string): Promise<void> {
    await db
      .delete(authSessions)
      .where(
        and(
          eq(authSessions.userId, userId),
          exceptSessionId ? ne(authSessions.id, exceptSessionId) : undefined,
        ),
      );
  }

  async list(db: Db, userId: string) {
    return db
      .select()
      .from(authSessions)
      .where(and(eq(authSessions.userId, userId), gt(authSessions.expiresAt, this.now())));
  }

  async removeExpired(db: Db): Promise<void> {
    await db.delete(authSessions).where(lt(authSessions.expiresAt, this.now()));
  }

  private accessToken({ userId, sessionId }: Identity): Promise<string> {
    const exp = Math.floor(this.now() / 1000) + ACCESS_SECONDS;
    return sign({ sub: userId, sid: sessionId, exp }, this.secret, 'HS256');
  }
}
