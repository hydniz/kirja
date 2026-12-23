import { api } from '@kirja/contracts';
import { logEvent } from '../log';
import { changeServerSettings, readServerSettings } from '../server-settings';
import type { UpdateCheck } from '../updates';
import type { RouteDeps } from './deps';

/** What admins see and change about the server itself. */
export function serverRoutes(
  { handle, db, config }: RouteDeps,
  version: string,
  updates: UpdateCheck,
) {
  async function describe() {
    const settings = await readServerSettings(db, config);
    return {
      ...settings,
      version,
      publicUrl: config.PUBLIC_URL,
      ai: config.AI_PROVIDER === 'none' ? null : config.AI_MODEL,
      canCheckUpdates: updates.isPossible,
      update: settings.checkUpdates && updates.isPossible ? await updates.newer() : null,
    };
  }

  handle(api.adminServer, describe);

  handle(api.adminUpdateServer, async ({ body, userId }) => {
    await changeServerSettings(db, body);
    logEvent('server_changed_by_admin', { userId });
    return describe();
  });
}
