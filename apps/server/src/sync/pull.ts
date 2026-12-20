import { entityKeys, type EntityKey, type PullResponse } from '@kirja/contracts';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { Db } from '../db/database';
import { tableFor } from '../db/entity-tables';
import { revocations, syncState, users } from '../db/schema';
import { canSee, loadAccess, visibleRows } from '../policy';

const PAGE_SIZE = 500;
const scopeEntity = { household: 'households', library: 'libraries', recipe: 'recipes' } as const;

export async function pull(
  db: Db,
  userId: string,
  request: { cursor: number; epoch: number },
  pageSize = PAGE_SIZE,
): Promise<PullResponse> {
  // One snapshot for all tables, so that a page never shows a child without its parent.
  return db.transaction(
    async (tx) => {
      const [user] = await tx
        .select({ epoch: users.syncEpoch })
        .from(users)
        .where(eq(users.id, userId));
      const [state] = await tx.select({ rev: syncState.rev }).from(syncState);
      const epoch = user!.epoch;
      const latest = state!.rev;
      // A cursor from the future belongs to a database that was restored from a backup.
      const restart = request.epoch !== epoch || request.cursor > latest;
      const cursor = restart ? 0 : request.cursor;
      const base = { epoch, restart, serverTime: Date.now() };
      if (cursor === latest) return { ...base, cursor, more: false, changes: [], revoked: [] };

      const access = await loadAccess(tx, userId);
      const found: { table: EntityKey; rev: number; row: Record<string, unknown> }[] = [];
      for (const key of entityKeys) {
        const table = tableFor(key);
        const rows = await tx
          .select()
          .from(table)
          .where(and(gt(table.serverRev!, cursor), visibleRows(key, access)))
          .orderBy(asc(table.serverRev!))
          .limit(pageSize + 1);
        for (const row of rows as Record<string, unknown>[]) {
          found.push({ table: key, rev: row.serverRev as number, row });
        }
      }
      found.sort((a, b) => a.rev - b.rev);
      const more = found.length > pageSize;
      const page = found.slice(0, pageSize);
      const until = more ? page.at(-1)!.rev : latest;

      const lost = await tx
        .select({ scope: revocations.scope, id: revocations.scopeId, rev: revocations.serverRev })
        .from(revocations)
        .where(and(eq(revocations.userId, userId), gt(revocations.serverRev, cursor)));
      const revoked: PullResponse['revoked'] = [];
      for (const { scope, id, rev } of lost) {
        // Someone who came back must not lose the rows again because of an old entry.
        const regained = await canSee(tx, access, scopeEntity[scope], id);
        if (rev <= until && !regained) revoked.push({ scope, id });
      }
      return {
        ...base,
        cursor: until,
        more,
        changes: page.map(({ table, row }) => ({ table, row })),
        revoked,
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
