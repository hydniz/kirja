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

export async function changeServerSettings(db: Db, changes: Partial<ServerSettings>) {
  if (Object.keys(changes).length === 0) return;
  await db
    .insert(serverSettings)
    .values({ id: ONLY_ROW, ...changes })
    .onConflictDoUpdate({ target: serverSettings.id, set: changes });
}
