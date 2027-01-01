import { entityKeys, type User } from '@kirja/contracts';
import { and, count, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import type { Db, Tx } from './db/database';
import { tableFor } from './db/entity-tables';
import {
  authSessions,
  householdMembers,
  invites,
  apiKeys,
  calendarLinks,
  helpedAccounts,
  passwordLinks,
  shareLinks,
  libraries,
  media,
  mediaFiles,
  recipes,
  revocations,
  users,
} from './db/schema';
import { forgetUserInUsage } from './ai/usage';
import { ApiError } from './errors';
import { newId, normalizeInviteCode, sha256 } from './ids';
import { recipeTreeKeys } from './policy';
import { createRow, revoke, updateRow } from './sync/store';

type Locale = 'de' | 'en';
const defaultNames = {
  de: { household: 'Meine Küche', personal: 'Meine Rezepte', shared: 'Haushalt' },
  en: { household: 'My kitchen', personal: 'My recipes', shared: 'Household' },
};

export const toUser = (row: typeof users.$inferSelect): User => ({
  id: row.id,
  email: row.email ?? '',
  displayName: row.displayName,
  isAdmin: row.isAdmin,
});

/** Deleted accounts stay as an empty shell. */
export const isDeleted = (row: typeof users.$inferSelect) =>
  row.email === null && row.displayName === '';

export interface NewAccount {
  /** Null for someone who signs in with a code, see helped-accounts.ts. */
  email: string | null;
  passwordHash: string | null;
  displayName: string;
  locale: Locale;
  isAdmin: boolean;
  householdName?: string;
  /** Joins this household instead of starting an own one. */
  joinHouseholdId: string | null;
}

export async function createAccount(tx: Tx, account: NewAccount) {
  const names = defaultNames[account.locale];
  const [user] = await tx
    .insert(users)
    .values({
      id: newId(),
      email: account.email,
      passwordHash: account.passwordHash,
      displayName: account.displayName,
      isAdmin: account.isAdmin,
      createdAt: Date.now(),
    })
    .returning();
  const userId = user!.id;

  const library = await createRow(tx, 'libraries', {
    name: names.personal,
    description: '',
    sortOrder: 0,
    kind: 'personal',
    ownerUserId: userId,
    householdId: null,
    collectionKey: null,
    archivedAt: null,
  });
  let householdId = account.joinHouseholdId;
  if (householdId) {
    await addMember(tx, householdId, user!, 'member');
  } else {
    const name = account.householdName ?? names.household;
    householdId = await createHousehold(tx, user!, name, account.locale);
  }
  await createRow(tx, 'userSettings', {
    id: userId,
    userId,
    recipeLanguages: [account.locale],
    units: 'metric',
    currency: null,
    ovenMode: 'top_bottom',
    defaultLibraryId: library.id,
    activeHouseholdId: householdId,
    showCollectionInAll: false,
    burners: 4,
    ovens: 1,
    cooks: 1,
    timerSound: 'bell',
    purchasesToPantry: true,
    disabledAiFeatures: [],
    seenTips: null,
    nutrientHints: null,
  });
  return user!;
}

type Person = { id: string; displayName: string };

export async function createHousehold(tx: Tx, owner: Person, name: string, locale: Locale) {
  const household = await createRow(tx, 'households', { name, hiddenCategoryKeys: [] });
  await addMember(tx, household.id, owner, 'owner');
  await createRow(tx, 'libraries', {
    name: defaultNames[locale].shared,
    description: '',
    sortOrder: 1,
    kind: 'household',
    ownerUserId: null,
    householdId: household.id,
    collectionKey: null,
    archivedAt: null,
  });
  return household.id;
}

const activeMember = (householdId: string, userId: string) =>
  and(
    eq(householdMembers.householdId, householdId),
    eq(householdMembers.userId, userId),
    isNull(householdMembers.deletedAt),
  );

export async function addMember(
  tx: Tx,
  householdId: string,
  user: Person,
  role: 'owner' | 'member',
): Promise<void> {
  const [existing] = await tx
    .select({ id: householdMembers.id })
    .from(householdMembers)
    .where(activeMember(householdId, user.id));
  if (existing) return;
  await createRow(tx, 'householdMembers', {
    householdId,
    userId: user.id,
    role,
    displayName: user.displayName,
  });
  // Everybody who cooks in a household also eats there.
  await createRow(tx, 'tasters', {
    householdId,
    name: user.displayName,
    linkedUserId: user.id,
    preferencesText: '',
    dietTags: [],
    avoidIngredients: [],
  });
  // The rows of the household are older than the cursor of the new member.
  await tx
    .update(users)
    .set({ syncEpoch: sql`${users.syncEpoch} + 1` })
    .where(eq(users.id, user.id));
}

export async function setRole(
  tx: Tx,
  householdId: string,
  userId: string,
  role: 'owner' | 'member',
): Promise<void> {
  const [member] = await tx
    .select({ id: householdMembers.id })
    .from(householdMembers)
    .where(activeMember(householdId, userId));
  if (!member) throw new ApiError('not_found', 'Not a member');
  if (role === 'member') await requireAnotherOwner(tx, householdId, userId);
  await updateRow(tx, 'householdMembers', String(member.id), { role });
}

async function requireAnotherOwner(tx: Tx, householdId: string, userId: string): Promise<void> {
  const [others] = await tx
    .select({ owners: count() })
    .from(householdMembers)
    .where(
      and(
        eq(householdMembers.householdId, householdId),
        eq(householdMembers.role, 'owner'),
        ne(householdMembers.userId, userId),
        isNull(householdMembers.deletedAt),
      ),
    );
  if (others!.owners === 0) throw new ApiError('last_owner', 'A household needs an owner');
}

export async function removeMember(tx: Tx, householdId: string, userId: string): Promise<void> {
  const [member] = await tx
    .select({ id: householdMembers.id, role: householdMembers.role })
    .from(householdMembers)
    .where(activeMember(householdId, userId));
  if (!member) throw new ApiError('not_found', 'Not a member');
  if (member.role === 'owner') await requireAnotherOwner(tx, householdId, userId);
  await updateRow(tx, 'householdMembers', String(member.id), { deletedAt: Date.now() });
  await revoke(tx, [userId], 'household', householdId);
  // Whoever comes back later starts without the old address.
  await tx
    .delete(calendarLinks)
    .where(and(eq(calendarLinks.userId, userId), eq(calendarLinks.householdId, householdId)));
}

/** Uses an invite up once. Throws when it is unknown, expired, withdrawn or used up. */
export async function consumeInvite(tx: Tx, code: string) {
  const [invite] = await tx
    .select()
    .from(invites)
    .where(eq(invites.codeHash, sha256(normalizeInviteCode(code))))
    .for('update');
  const valid =
    invite &&
    invite.revokedAt === null &&
    invite.expiresAt > Date.now() &&
    invite.uses < invite.maxUses;
  if (!valid) throw new ApiError('invite_invalid', 'Invite is unknown, expired or used up');
  await tx
    .update(invites)
    .set({ uses: invite.uses + 1 })
    .where(eq(invites.id, invite.id));
  return invite;
}

/**
 * Removes everything private. Recipes and logs in shared households stay without the name.
 * Returns the keys of photo files that nothing refers to any more.
 */
export async function deleteAccount(db: Db, userId: string): Promise<string[]> {
  return db.transaction(async (tx) => {
    const memberships = await tx
      .select({ householdId: householdMembers.householdId })
      .from(householdMembers)
      .where(and(eq(householdMembers.userId, userId), isNull(householdMembers.deletedAt)));
    const alone: string[] = [];
    for (const { householdId } of memberships as { householdId: string }[]) {
      const [others] = await tx
        .select({ members: count() })
        .from(householdMembers)
        .where(
          and(
            eq(householdMembers.householdId, householdId),
            ne(householdMembers.userId, userId),
            isNull(householdMembers.deletedAt),
          ),
        );
      if (others!.members === 0) alone.push(householdId);
      else await removeMember(tx, householdId, userId);
    }

    const ownLibraries = (
      await tx
        .select({ id: libraries.id })
        .from(libraries)
        .where(
          or(
            eq(libraries.ownerUserId, userId),
            alone.length > 0 ? inArray(libraries.householdId, alone) : undefined,
          ),
        )
    ).map((row) => String(row.id));
    const ownRecipes =
      ownLibraries.length === 0
        ? []
        : (
            await tx
              .select({ id: recipes.id })
              .from(recipes)
              .where(inArray(recipes.libraryId, ownLibraries))
          ).map((row) => String(row.id));

    const photos = await tx
      .select({ id: media.id })
      .from(media)
      .where(
        or(
          and(eq(media.ownerUserId, userId), isNull(media.recipeId)),
          ownRecipes.length > 0 ? inArray(media.recipeId, ownRecipes) : undefined,
        ),
      );
    const photoIds = photos.map((row) => String(row.id));
    const orphans = photoIds.length > 0 ? await unlinkFiles(tx, photoIds) : [];

    // Children first, because required links are enforced by the database.
    if (ownRecipes.length > 0) {
      for (const key of recipeTreeKeys.toReversed()) {
        const table = tableFor(key);
        await tx.delete(table).where(inArray(table.recipeId!, ownRecipes));
      }
      await tx.delete(recipes).where(inArray(recipes.id, ownRecipes));
    }
    if (photoIds.length > 0) await tx.delete(media).where(inArray(media.id, photoIds));
    if (ownLibraries.length > 0) {
      await tx.delete(libraries).where(inArray(libraries.id, ownLibraries));
    }
    await tx.delete(invites).where(eq(invites.createdByUserId, userId));
    await tx.delete(shareLinks).where(eq(shareLinks.createdByUserId, userId));
    await tx.delete(calendarLinks).where(eq(calendarLinks.userId, userId));
    await tx.delete(apiKeys).where(eq(apiKeys.userId, userId));
    await tx.delete(passwordLinks).where(eq(passwordLinks.userId, userId));
    await tx
      .delete(helpedAccounts)
      .where(or(eq(helpedAccounts.userId, userId), eq(helpedAccounts.helperId, userId)));
    await forgetUserInUsage(tx, userId);
    if (alone.length > 0) {
      await tx.delete(invites).where(inArray(invites.householdId, alone));
      for (const key of entityKeys.toReversed()) {
        const table = tableFor(key);
        if ('householdId' in table && key !== 'cookSessions') {
          await tx.delete(table).where(inArray(table.householdId!, alone));
        }
      }
      await tx.delete(tableFor('households')).where(inArray(tableFor('households').id!, alone));
    }
    for (const key of [
      'userSettings',
      'timers',
      'bookmarks',
      'cookDrafts',
      'mealWishes',
    ] as const) {
      await tx.delete(tableFor(key)).where(eq(tableFor(key).userId!, userId));
    }
    await tx.delete(revocations).where(eq(revocations.userId, userId));
    await tx.delete(authSessions).where(eq(authSessions.userId, userId));
    await tx
      .update(users)
      .set({
        email: null,
        passwordHash: null,
        displayName: '',
        isAdmin: false,
        disabledAt: Date.now(),
      })
      .where(eq(users.id, userId));
    return orphans;
  });
}

async function unlinkFiles(tx: Tx, mediaIds: string[]): Promise<string[]> {
  const removed = await tx
    .delete(mediaFiles)
    .where(inArray(mediaFiles.mediaId, mediaIds))
    .returning({ fileKey: mediaFiles.fileKey });
  const keys = [...new Set(removed.map((row) => row.fileKey))];
  if (keys.length === 0) return [];
  const used = await tx
    .select({ fileKey: mediaFiles.fileKey })
    .from(mediaFiles)
    .where(inArray(mediaFiles.fileKey, keys));
  const stillUsed = new Set(used.map((row) => row.fileKey));
  return keys.filter((key) => !stillUsed.has(key));
}
