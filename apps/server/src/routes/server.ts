import { AI_OFF_DETAILS, AI_TEST, api } from '@kirja/contracts';
import type { AiProvider } from '../ai/provider';
import { testProvider } from '../ai/test-provider';
import { describeUsage, recordUsage } from '../ai/usage';
import { RequestLimiter } from '../auth/rate-limit';
import { ApiError } from '../errors';
import { describeHealth } from '../health';
import { serverSettings } from '../db/schema';
import { logEvent } from '../log';
import type { Messenger } from '../messenger';
import { noteAi } from '../problems';
import { describeMonth, lastFullMonth } from '../report';
import { testText } from '../watch';
import { changeServerSettings, readServerSettings } from '../server-settings';
import type { UpdateCheck } from '../updates';
import type { RouteDeps } from './deps';

/** What admins see and change about the server itself. */
export function serverRoutes(
  { handle, db, config, storage }: RouteDeps,
  version: string,
  updates: UpdateCheck,
  provider: AiProvider | null,
  messenger: Messenger | null,
) {
  const tests = new RequestLimiter(10, 10 * 60 * 1000);
  let testing: ReturnType<typeof testProvider> | null = null;

  async function unreadReport() {
    const last = await lastFullMonth(db);
    if (last === null) return null;
    const [row] = await db.select({ seen: serverSettings.reportSeen }).from(serverSettings);
    return last > (row?.seen ?? '') ? last : null;
  }

  async function describe() {
    const settings = await readServerSettings(db, config);
    return {
      ...settings,
      version,
      publicUrl: config.PUBLIC_URL,
      ai: config.AI_PROVIDER === 'none' ? null : config.AI_MODEL,
      canCheckUpdates: updates.isPossible,
      update: settings.checkUpdates && updates.isPossible ? await updates.newer() : null,
      health: await describeHealth(db, storage),
      messagesTo: messenger?.host ?? null,
      newReport: await unreadReport(),
    };
  }

  handle(api.adminServer, describe);

  handle(api.adminUpdateServer, async ({ body, userId }) => {
    await changeServerSettings(db, body);
    logEvent('server_changed_by_admin', { userId });
    return describe();
  });

  handle(api.adminReport, ({ query }) => describeMonth(db, config, query.month));

  handle(api.adminTestMessage, async () => {
    if (!messenger) throw new ApiError('not_found', 'No service for messages is configured');
    tests.hit('message');
    const sent = await messenger.send(testText[messenger.language]).then(
      () => true,
      () => false,
    );
    logEvent('message_tested', { sent });
    return { sent };
  });

  handle(api.adminAiUsage, ({ query }) => describeUsage(db, config, query.month));

  handle(api.adminChangeAiUsage, async ({ body, userId }) => {
    await changeServerSettings(db, {
      ...(body.prices ? { aiPrices: body.prices } : {}),
      ...(body.limits ? { aiLimits: body.limits } : {}),
    });
    logEvent('server_changed_by_admin', { userId });
    return describeUsage(db, config);
  });

  handle(api.adminTestAi, async ({ userId }) => {
    if (!provider) throw new ApiError('not_found', 'No AI on this server', AI_OFF_DETAILS);
    // Two admins at the same time share one test.
    if (!testing) {
      tests.hit('ai');
      testing = testProvider(
        provider,
        (use) => void recordUsage(db, { userId, task: AI_TEST }, use),
      ).finally(() => {
        testing = null;
      });
    }
    const result = await testing;
    noteAi(result.error);
    logEvent('ai_tested', { result: result.error ?? 'ok' });
    return result;
  });
}
