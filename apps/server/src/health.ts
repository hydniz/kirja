import type { ServerHealth } from '@kirja/contracts';
import { countDistinct, eq, sql } from 'drizzle-orm';
import { aiWarnings } from './ai/usage';
import type { Db } from './db/database';
import { mediaFiles, serverSettings } from './db/schema';
import type { MediaStorage } from './media/storage';
import { recentProblems } from './problems';

const startedAt = Math.round(Date.now() - process.uptime() * 1000);

const NOT_YET = { problem: null, checkedAt: null, recipes: null, photos: null, copiedAt: null };

/** Null when the database user may not ask for it. */
async function databaseBytes(db: Db): Promise<number | null> {
  try {
    const { rows } = (await db.execute(
      sql`select pg_database_size(current_database()) as size`,
    )) as { rows: { size: string }[] };
    const size = Number(rows[0]?.size);
    return Number.isFinite(size) ? size : null;
  } catch {
    return null;
  }
}

/** What an admin should know to keep the server running. */
export async function describeHealth(db: Db, storage: MediaStorage): Promise<ServerHealth> {
  const [space, size, [photos], [settings], warnings] = await Promise.all([
    storage.space(),
    databaseBytes(db),
    // Copies of a recipe share their files.
    db.select({ count: countDistinct(mediaFiles.fileKey) }).from(mediaFiles),
    db
      .select({ lastBackupAt: serverSettings.lastBackupAt, nightly: serverSettings.nightly })
      .from(serverSettings)
      .where(eq(serverSettings.id, 1)),
    aiWarnings(db),
  ]);
  return {
    startedAt,
    databaseBytes: size,
    photos: photos?.count ?? 0,
    freeBytes: space?.freeBytes ?? null,
    totalBytes: space?.totalBytes ?? null,
    lastBackupAt: settings?.lastBackupAt ?? null,
    problems: recentProblems(),
    nightly: settings?.nightly ? { ...NOT_YET, ...settings.nightly } : null,
    aiWarnings: warnings,
  };
}
