import type { RegistrationMode } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import type { Config } from './config';
import type { Db } from './db/database';
import { serverSettings } from './db/schema';

const ONLY_ROW = 1;

export interface ServerSettings {
  name: string;
  registration: RegistrationMode;
  checkUpdates: boolean;
}

/** What an admin chose in the app. The environment holds until then. */
export async function readServerSettings(db: Db, config: Config): Promise<ServerSettings> {
  const [row] = await db.select().from(serverSettings).where(eq(serverSettings.id, ONLY_ROW));
  return {
    name: row?.name ?? config.SERVER_NAME,
    registration: row?.registration ?? config.REGISTRATION_MODE,
    checkUpdates: row?.checkUpdates ?? false,
  };
}

/** What an admin entered about AI, null until then. */
export async function readAiSettings(db: Db) {
  const [row] = await db
    .select({ prices: serverSettings.aiPrices, limits: serverSettings.aiLimits })
    .from(serverSettings)
    .where(eq(serverSettings.id, ONLY_ROW));
  return row ?? { prices: null, limits: null };
}

type Changes = Partial<
  ServerSettings &
    Pick<typeof serverSettings.$inferInsert, 'aiPrices' | 'aiLimits' | 'told' | 'reportSeen'>
>;

export async function changeServerSettings(db: Db, changes: Changes) {
  if (Object.keys(changes).length === 0) return;
  await db
    .insert(serverSettings)
    .values({ id: ONLY_ROW, ...changes })
    .onConflictDoUpdate({ target: serverSettings.id, set: changes });
}
