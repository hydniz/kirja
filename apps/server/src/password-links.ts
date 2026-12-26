import { eq } from 'drizzle-orm';
import type { Db, Tx } from './db/database';
import { passwordLinks, users } from './db/schema';
import { ApiError } from './errors';
import { newInviteCode, normalizeInviteCode, sha256 } from './ids';

const VALID_MS = 24 * 60 * 60 * 1000;

/**
 * A code with which someone chooses a new password without knowing the old one. Kirja sends no
 * mail, so an admin hands it over. An older code of the same person stops working.
 */
export async function createPasswordLink(db: Db, userId: string, now = Date.now()) {
  return db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, userId));
    if (!user?.email) throw new ApiError('not_found', 'No such user');
    if (user.disabledAt !== null) throw new ApiError('conflict', 'This account is blocked');
    const code = newInviteCode();
    const link = { codeHash: sha256(normalizeInviteCode(code)), expiresAt: now + VALID_MS };
    await tx
      .insert(passwordLinks)
      .values({ userId, ...link })
      .onConflictDoUpdate({ target: passwordLinks.userId, set: link });
    return { code, expiresAt: link.expiresAt };
  });
}

const invalid = () => new ApiError('link_invalid', 'Link is unknown, expired or used');

const findLink = async (db: Db | Tx, code: string, now: number) => {
  const [found] = await db
    .select({ user: users, expiresAt: passwordLinks.expiresAt })
    .from(passwordLinks)
    .innerJoin(users, eq(users.id, passwordLinks.userId))
    .where(eq(passwordLinks.codeHash, sha256(normalizeInviteCode(code))));
  const isValid = found?.user.email && found.expiresAt > now && found.user.disabledAt === null;
  if (!isValid) throw invalid();
  return found.user;
};

/** Whose link it is, without using it up. */
export const readPasswordLink = (db: Db, code: string, now = Date.now()) => findLink(db, code, now);

/** Takes the new password. Every code works once, also when two devices use it at once. */
export const redeemPasswordLink = (db: Db, code: string, passwordHash: string, now = Date.now()) =>
  db.transaction(async (tx) => {
    const user = await findLink(tx, code, now);
    const used = await tx
      .delete(passwordLinks)
      .where(eq(passwordLinks.codeHash, sha256(normalizeInviteCode(code))))
      .returning({ userId: passwordLinks.userId });
    if (used.length === 0) throw invalid();
    await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
    return user;
  });
