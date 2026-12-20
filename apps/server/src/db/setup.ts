import { syncState } from './schema';
import type { Db } from './database';

/** Data every installation needs. Safe to run on each start. */
export async function prepareDatabase(db: Db): Promise<void> {
  await db.insert(syncState).values({ id: 1, rev: 0 }).onConflictDoNothing();
}
