import { displaySchema, type Display } from '@kirja/contracts';
import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
import { createAccount } from './accounts';
import type { Db, Tx } from './db/database';
import { helpedAccounts, householdMembers, users } from './db/schema';
import { ApiError } from './errors';
import { newInviteCode, normalizeInviteCode, sha256 } from './ids';
import { loadAccess, requireOwner } from './policy';

const VALID_MS = 24 * 60 * 60 * 1000;

const newCode = (now: number) => {
  const code = newInviteCode();
  return { code, codeHash: sha256(normalizeInviteCode(code)), expiresAt: now + VALID_MS };
};

/**
 * An account for someone who does not want to type an e-mail address or a password. The code signs
 * them in once and brings the display options along. Until they choose an e-mail address and a
 * password of their own, only the person who set the account up can make another code.
 */
export async function createHelpedAccount(
  tx: Tx,
  helperId: string,
  householdId: string,
  person: { displayName: string; locale: 'de' | 'en'; display: Display },
  now = Date.now(),
) {
  requireOwner(await loadAccess(tx, helperId), householdId);
  const user = await createAccount(tx, {
    email: null,
    passwordHash: null,
    displayName: person.displayName,
    locale: person.locale,
    isAdmin: false,
    joinHouseholdId: householdId,
  });
  const { code, ...link } = newCode(now);
  await tx
    .insert(helpedAccounts)
    .values({ userId: user.id, helperId, display: person.display, ...link });
  return { userId: user.id, code, expiresAt: link.expiresAt };
}

/** The people in this household whose accounts the helper set up and still looks after. */
export async function findHelped(db: Db | Tx, helperId: string, householdId: string) {
  requireOwner(await loadAccess(db, helperId), householdId);
  const members = await db
    .select({ userId: householdMembers.userId })
    .from(householdMembers)
    .where(and(eq(householdMembers.householdId, householdId), isNull(householdMembers.deletedAt)));
  const ids = members.map((member) => member.userId as string);
  if (ids.length === 0) return [];
  return db
    .select({ userId: helpedAccounts.userId, display: helpedAccounts.display })
    .from(helpedAccounts)
    .innerJoin(users, eq(users.id, helpedAccounts.userId))
    .where(
      and(
        eq(helpedAccounts.helperId, helperId),
        inArray(helpedAccounts.userId, ids),
        isNull(users.email),
        isNull(users.disabledAt),
      ),
    );
}

/** Another code, for a new or a lost device. The one before stops working. */
export async function renewStartCode(
  tx: Tx,
  helperId: string,
  householdId: string,
  userId: string,
  display: Display,
  now = Date.now(),
) {
  const helped = await findHelped(tx, helperId, householdId);
  if (!helped.some((person) => person.userId === userId)) {
    throw new ApiError('not_found', 'No such account');
  }
  const { code, ...link } = newCode(now);
  await tx
    .update(helpedAccounts)
    .set({ display, ...link })
    .where(eq(helpedAccounts.userId, userId));
  return { code, expiresAt: link.expiresAt };
}

/** Uses the code up and tells whose it was. Works once, also when two devices use it at once. */
export const redeemStartCode = (db: Db, code: string, now = Date.now()) =>
  db.transaction(async (tx) => {
    const [used] = await tx
      .update(helpedAccounts)
      .set({ codeHash: null, expiresAt: null })
      .where(
        and(
          eq(helpedAccounts.codeHash, sha256(normalizeInviteCode(code))),
          gt(helpedAccounts.expiresAt, now),
        ),
      )
      .returning();
    const [user] = used ? await tx.select().from(users).where(eq(users.id, used.userId)) : [];
    if (!used || !user || user.disabledAt !== null || user.email !== null) {
      throw new ApiError('link_invalid', 'Code is unknown, expired or used');
    }
    return { user, display: displaySchema.parse(used.display) };
  });
