import { api, MAX_API_KEYS, type ApiKey, type ApiKeyChange } from '@kirja/contracts';
import { and, desc, eq } from 'drizzle-orm';
import { isIP } from 'node:net';
import { apiKeys } from '../db/schema';
import { ApiError } from '../errors';
import { clientAddress, OK } from '../http';
import { newId } from '../ids';
import { logEvent } from '../log';
import { canSee, loadAccess } from '../policy';
import { newSecret, plainAddress, type ApiKeyRow } from '../public-api/keys';
import type { RouteDeps } from './deps';

const shown = ({ userId: _, keyHash: _hash, ...key }: ApiKeyRow): ApiKey => key;

/** Everyone manages the keys they made. Keys themselves cannot, they only work for the public API. */
export function apiKeyRoutes({ handle, db, config }: RouteDeps) {
  const own = (userId: string, id: string) => and(eq(apiKeys.id, id), eq(apiKeys.userId, userId));

  async function load(userId: string, id: string): Promise<ApiKeyRow> {
    const [key] = await db.select().from(apiKeys).where(own(userId, id));
    if (!key) throw new ApiError('not_found', 'No such key');
    return key;
  }

  /** Only what the person sees can be chosen, or stays when it was chosen before. */
  async function requireVisible(userId: string, change: ApiKeyChange, before?: ApiKeyRow) {
    const access = await loadAccess(db, userId);
    for (const [table, ids, known] of [
      ['households', change.householdIds, before?.householdIds],
      ['libraries', change.libraryIds, before?.libraryIds],
    ] as const) {
      for (const id of ids ?? []) {
        if (known?.includes(id) || (await canSee(db, access, table, id))) continue;
        throw new ApiError('not_found', `Not among your ${table}`);
      }
    }
  }

  handle(api.apiKeys, async ({ c, userId }) => {
    const keys = await db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.userId, userId))
      .orderBy(desc(apiKeys.createdAt));
    const address = plainAddress(clientAddress(c, config));
    return { keys: keys.map(shown), address: isIP(address) ? address : null };
  });

  handle(api.createApiKey, async ({ body, userId }) => {
    await requireVisible(userId, body);
    if ((await db.$count(apiKeys, eq(apiKeys.userId, userId))) >= MAX_API_KEYS) {
      throw new ApiError('conflict', `At most ${MAX_API_KEYS} keys`);
    }
    const { secret, stored } = newSecret();
    const [key] = await db
      .insert(apiKeys)
      .values({ ...body, ...stored, id: newId(), userId, createdAt: Date.now() })
      .returning();
    logEvent('api_key_created', { userId });
    return { key: shown(key!), secret };
  });

  handle(api.updateApiKey, async ({ params, body, userId }) => {
    const before = await load(userId, params.id);
    await requireVisible(userId, body, before);
    const changes = Object.fromEntries(
      Object.entries(body).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(changes).length === 0) return shown(before);
    const [key] = await db.update(apiKeys).set(changes).where(own(userId, params.id)).returning();
    logEvent('api_key_changed', { userId });
    return shown(key!);
  });

  handle(api.replaceApiKey, async ({ params, userId }) => {
    await load(userId, params.id);
    const { secret, stored } = newSecret();
    const [key] = await db
      .update(apiKeys)
      .set({ ...stored, lastUsedAt: null })
      .where(own(userId, params.id))
      .returning();
    logEvent('api_key_replaced', { userId });
    return { key: shown(key!), secret };
  });

  handle(api.removeApiKey, async ({ params, userId }) => {
    await load(userId, params.id);
    await db.delete(apiKeys).where(own(userId, params.id));
    logEvent('api_key_removed', { userId });
    return OK;
  });
}
