import { API_KEY_PREFIX, type ApiPermission } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import type { Context } from 'hono';
import { BlockList, isIP } from 'node:net';
import { FailureLimiter, RequestLimiter } from '../auth/rate-limit';
import type { Db } from '../db/database';
import { apiKeys, users } from '../db/schema';
import { ApiError } from '../errors';
import { clientAddress, type HttpDeps } from '../http';
import { randomToken, sha256 } from '../ids';
import { loadAccess, type Access } from '../policy';

export type ApiKeyRow = typeof apiKeys.$inferSelect;

const MINUTE = 60_000;
const HINT_LENGTH = 4;

/** A new secret and what is stored of it. */
export function newSecret() {
  const secret = API_KEY_PREFIX + randomToken();
  return { secret, stored: { keyHash: sha256(secret), hint: secret.slice(-HINT_LENGTH) } };
}

/** An address as it is compared. IPv4 inside of IPv6 is how Node names clients of a dual socket. */
export const plainAddress = (address: string) =>
  address.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');

export function isAddressAllowed(allowed: readonly string[] | null, address: string): boolean {
  if (!allowed) return true;
  const plain = plainAddress(address);
  const version = isIP(plain);
  if (version === 0) return false;
  const list = new BlockList();
  for (const entry of allowed) {
    const [network, bits] = entry.split('/');
    const family = isIP(network!) === 6 ? 'ipv6' : 'ipv4';
    if (bits === undefined) list.addAddress(network!, family);
    else list.addSubnet(network!, Number(bits), family);
  }
  return list.check(plain, version === 6 ? 'ipv6' : 'ipv4');
}

/** What a key may read at this moment. */
export interface KeyAccess {
  key: ApiKeyRow;
  /** For everything that belongs to a household. */
  households: Access;
  /** For libraries, recipes and what belongs to them. */
  libraries: Access;
}

export const mayUse = (key: Pick<ApiKeyRow, 'permissions'>, permission: ApiPermission) =>
  key.permissions.includes(permission);

/** Checks the keys of requests to the public API. */
export class KeyCheck {
  private readonly requests: RequestLimiter;
  private readonly failures = new FailureLimiter(20);

  constructor(
    private readonly deps: Pick<HttpDeps, 'db' | 'config'>,
    requestsPerMinute: number,
  ) {
    this.requests = new RequestLimiter(requestsPerMinute, MINUTE);
  }

  async access(c: Context): Promise<KeyAccess> {
    const { db, config } = this.deps;
    const address = clientAddress(c, config);
    const key = await this.find(c, address);
    this.requests.hit(key.id);
    if (!isAddressAllowed(key.allowedAddresses, address)) {
      throw new ApiError('forbidden', 'The key may not be used from this address');
    }
    await noteUse(db, key);
    return accessOf(db, key);
  }

  private async find(c: Context, address: string): Promise<ApiKeyRow> {
    const secret = /^Bearer +(\S+)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
    if (!secret) {
      throw new ApiError('unauthorized', 'Send an API key as "Authorization: Bearer kirja_..."');
    }
    const [found] = await this.deps.db
      .select({ key: apiKeys, disabledAt: users.disabledAt })
      .from(apiKeys)
      .innerJoin(users, eq(users.id, apiKeys.userId))
      .where(eq(apiKeys.keyHash, sha256(secret)));
    if (!found) {
      // Only wrong keys have to wait. Others behind the same address go on.
      this.failures.check(address);
      this.failures.fail(address);
      throw new ApiError('unauthorized', 'The API key is not valid');
    }
    const { key, disabledAt } = found;
    if (disabledAt !== null) throw new ApiError('unauthorized', 'The API key is not valid');
    if (key.isPaused) throw new ApiError('unauthorized', 'The API key is paused');
    if (key.expiresAt !== null && key.expiresAt <= Date.now()) {
      throw new ApiError('unauthorized', 'The API key has expired');
    }
    return key;
  }
}

async function noteUse(db: Db, { id, lastUsedAt }: ApiKeyRow): Promise<void> {
  const now = Date.now();
  if (lastUsedAt !== null && now - lastUsedAt < MINUTE) return;
  await db.update(apiKeys).set({ lastUsedAt: now }).where(eq(apiKeys.id, id));
}

/** Never more than the person sees right now, narrowed down to what the key was made for. */
async function accessOf(db: Db, key: ApiKeyRow): Promise<KeyAccess> {
  const person = await loadAccess(db, key.userId);
  const households: Access = {
    userId: person.userId,
    roles: key.householdIds
      ? new Map([...person.roles].filter(([id]) => key.householdIds!.includes(id)))
      : person.roles,
  };
  return {
    key,
    households,
    // Chosen libraries count even when their household was not chosen.
    libraries: key.libraryIds ? { ...person, libraryIds: key.libraryIds } : households,
  };
}
