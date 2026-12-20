import { openDatabaseAsync } from 'expo-sqlite';
import type { SqlDriver } from './driver';

/** Only uses asynchronous calls: in browsers the others block the page and are limited in size. */
export async function openExpoDriver(name: string): Promise<SqlDriver> {
  const db = await openDatabaseAsync(name);
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  return {
    async all(sql, params) {
      const statement = await db.prepareAsync(sql);
      try {
        const result = await statement.executeForRawResultAsync(params);
        return (await result.getAllAsync()) as unknown[][];
      } finally {
        await statement.finalizeAsync();
      }
    },
    async run(sql, params) {
      await db.runAsync(sql, params);
    },
    exec: (sql) => db.execAsync(sql),
    close: () => db.closeAsync(),
  };
}
