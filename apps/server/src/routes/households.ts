import { api, displaySchema } from '@kirja/contracts';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { addMember, consumeInvite, createHousehold, removeMember, setRole } from '../accounts';
import { RequestLimiter } from '../auth/rate-limit';
import { invites, users } from '../db/schema';
import { ApiError } from '../errors';
import { OK } from '../http';
import { newId, newInviteCode, normalizeInviteCode, sha256 } from '../ids';
import { createHelpedAccount, findHelped, renewStartCode } from '../helped-accounts';
import { logEvent } from '../log';
import { loadAccess, requireOwner } from '../policy';
import { readServerSettings } from '../server-settings';
import type { RouteDeps } from './deps';

const DAY = 24 * 60 * 60 * 1000;

export function householdRoutes({ handle, db, config, sessions, notifier }: RouteDeps) {
  const redemptions = new RequestLimiter(20, 60 * 60 * 1000);

  async function person(userId: string) {
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    return user!;
  }

  async function mayManageInvite(userId: string, householdId: string | null): Promise<boolean> {
    if (householdId === null) return (await person(userId)).isAdmin;
    return (await loadAccess(db, userId)).roles.get(householdId) === 'owner';
  }

  handle(api.createInvite, async ({ body, userId }) => {
    if (!(await mayManageInvite(userId, body.householdId))) {
      throw new ApiError('forbidden', 'Only admins and owners invite people');
    }
    const code = newInviteCode();
    const invite = {
      id: newId(),
      householdId: body.householdId,
      maxUses: body.maxUses,
      uses: 0,
      expiresAt: Date.now() + body.expiresInDays * DAY,
    };
    await db.insert(invites).values({
      ...invite,
      codeHash: sha256(normalizeInviteCode(code)),
      createdByUserId: userId,
      createdAt: Date.now(),
    });
    return { ...invite, code };
  });

  handle(api.invites, async ({ userId }) => {
    const open = await db
      .select()
      .from(invites)
      .where(and(isNull(invites.revokedAt), gt(invites.expiresAt, Date.now())));
    const { roles } = await loadAccess(db, userId);
    const { isAdmin } = await person(userId);
    return {
      invites: open
        .filter((invite) => invite.uses < invite.maxUses)
        .filter((invite) =>
          invite.householdId ? roles.get(invite.householdId) === 'owner' : isAdmin,
        )
        .map(({ id, householdId, maxUses, uses, expiresAt }) => ({
          id,
          householdId,
          maxUses,
          uses,
          expiresAt,
        })),
    };
  });

  handle(api.revokeInvite, async ({ params, userId }) => {
    const [invite] = await db.select().from(invites).where(eq(invites.id, params.id));
    if (!invite || !(await mayManageInvite(userId, invite.householdId))) {
      throw new ApiError('not_found', 'No such invite');
    }
    await db.update(invites).set({ revokedAt: Date.now() }).where(eq(invites.id, invite.id));
    return OK;
  });

  handle(api.redeemInvite, async ({ body, userId }) => {
    redemptions.hit(userId);
    // Loaded before the transaction, inside it this would wait for a second connection.
    const user = await person(userId);
    const householdId = await db.transaction(async (tx) => {
      const invite = await consumeInvite(tx, body.code);
      if (!invite.householdId) throw new ApiError('invite_invalid', 'Only for new accounts');
      await addMember(tx, invite.householdId, user, 'member');
      return invite.householdId;
    });
    notifier.notify();
    logEvent('invite_redeemed', { userId });
    return { householdId };
  });

  handle(api.createHelpedAccount, async ({ params, body, userId }) => {
    redemptions.hit(userId);
    const { registration } = await readServerSettings(db, config);
    if (registration === 'closed') {
      throw new ApiError('registration_closed', 'Registration is closed');
    }
    const created = await db.transaction((tx) => createHelpedAccount(tx, userId, params.id, body));
    notifier.notify();
    logEvent('account_set_up', { userId, for: created.userId });
    return created;
  });

  handle(api.helpedAccounts, async ({ params, userId }) => ({
    accounts: (await findHelped(db, userId, params.id)).map((person) => ({
      userId: person.userId,
      display: displaySchema.parse(person.display),
    })),
  }));

  handle(api.renewStartCode, async ({ params, body, userId }) => {
    const link = await db.transaction(async (tx) => {
      const created = await renewStartCode(tx, userId, params.id, params.userId, body.display);
      if (body.endSessions) await sessions.endAll(tx, params.userId);
      return created;
    });
    logEvent('start_code_created', { userId, for: params.userId });
    return link;
  });

  handle(api.createHousehold, async ({ body, userId }) => {
    const owner = await person(userId);
    const householdId = await db.transaction((tx) =>
      createHousehold(tx, owner, body.name, body.locale),
    );
    notifier.notify();
    return { householdId };
  });

  handle(api.updateMember, async ({ params, body, userId }) => {
    await db.transaction(async (tx) => {
      requireOwner(await loadAccess(tx, userId), params.id);
      await setRole(tx, params.id, params.userId, body.role);
    });
    notifier.notify();
    return OK;
  });

  handle(api.removeMember, async ({ params, userId }) => {
    await db.transaction(async (tx) => {
      const access = await loadAccess(tx, userId);
      // Everybody may leave, removing others is up to the owners.
      if (params.userId !== userId) requireOwner(access, params.id);
      await removeMember(tx, params.id, params.userId);
    });
    notifier.notify();
    return OK;
  });
}
