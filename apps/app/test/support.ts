import { randomBytes } from 'node:crypto';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { api } from '@kirja/contracts';
import { uuidv7 } from '@kirja/core';
import { ApiClient, RequestError, type StoredTokens } from '@/data/api-client';
import { LocalDatabase } from '@/data/database';
import type { SqlDriver } from '@/data/driver';
import { MediaQueue, type MediaFiles } from '@/data/media-queue';
import { SyncEngine } from '@/data/sync-engine';
import { createTestServer } from '../../server/test/support';

export type Server = Awaited<ReturnType<typeof createTestServer>>;
export { createTestServer };

export function nodeDriver(database = new DatabaseSync(':memory:')): SqlDriver {
  return {
    async all(sql, params) {
      const statement = database.prepare(sql);
      statement.setReturnArrays(true);
      return statement.all(...(params as SQLInputValue[])) as unknown as unknown[][];
    },
    async run(sql, params) {
      database.prepare(sql).run(...(params as SQLInputValue[]));
    },
    async exec(sql) {
      database.exec(sql);
    },
    async close() {
      database.close();
    },
  };
}

/** Photos in memory. The address is the id. */
export class MemoryFiles implements MediaFiles {
  readonly files = new Map<string, Uint8Array<ArrayBuffer>>();
  readonly sources = new Map<string, Uint8Array<ArrayBuffer>>();
  async keep(mediaId: string, source: string) {
    this.files.set(mediaId, this.sources.get(source)!);
    return mediaId;
  }
  async append(form: FormData, mediaId: string, uri: string) {
    const data = this.files.get(uri);
    if (data) form.append(mediaId, new Blob([data]));
    return data !== undefined;
  }
  async remove(uri: string) {
    this.files.delete(uri);
  }
  async clear() {
    this.files.clear();
  }
}

/** The real app without its screens: local database, client, sync and photo queue. */
export class Device {
  online = true;
  /** Called after the server handled a request and before the device gets the answer. */
  onAnswer: ((path: string) => Promise<void> | void) | null = null;
  clockOffset = 0;
  tokens: StoredTokens | null = null;
  userId = '';

  private constructor(
    readonly db: LocalDatabase,
    readonly api: ApiClient,
    readonly sync: SyncEngine,
    readonly media: MediaQueue,
    readonly files: MemoryFiles,
  ) {}

  static async create(server: Server, name: string, options: { inviteCode?: string } = {}) {
    const device = await Device.empty(server);
    const { user, tokens } = await device.api.call(api.register, {
      body: {
        email: `${name}-${randomBytes(4).toString('hex')}@example.com`,
        password: 'correct horse battery',
        displayName: name,
        locale: 'en',
        ...options,
      },
    });
    await device.signIn(user, tokens!);
    return device;
  }

  /** A second device of the same person. */
  static async sharing(server: Server, other: Device) {
    const device = await Device.empty(server);
    const user = (await other.db.readMeta('user'))!;
    const { tokens } = await device.api.call(api.login, {
      body: { email: user.email, password: 'correct horse battery' },
    });
    await device.signIn(user, tokens!);
    return device;
  }

  private static async empty(server: Server) {
    let device: Device | null = null;
    const now = () => Date.now() + (device?.clockOffset ?? 0);
    const db = await LocalDatabase.open(nodeDriver(), {
      now,
      newId: () => uuidv7(now(), randomBytes(10)),
      newNodeId: () => randomBytes(6).toString('hex'),
    });
    const client = new ApiClient({
      baseUrl: '',
      tokens: {
        load: async () => device?.tokens ?? null,
        save: async (tokens) => {
          if (device) device.tokens = tokens;
        },
      },
      fetch: async (url, init) => {
        if (device && !device.online) throw new TypeError('Network request failed');
        const response = await server.app.request(url as string, init);
        await device?.onAnswer?.(url as string);
        if (device && !device.online) throw new TypeError('Connection lost');
        return response;
      },
    });
    const files = new MemoryFiles();
    const media = new MediaQueue(db, client, files);
    device = new Device(db, client, new SyncEngine(db, client, media), media, files);
    return device;
  }

  private async signIn(
    user: { id: string; email: string; displayName: string; isAdmin: boolean },
    tokens: StoredTokens,
  ) {
    this.userId = user.id;
    await this.api.setTokens(tokens);
    await this.db.write((tx) => tx.setMeta('user', user));
    await this.settle();
  }

  /** Syncs and fails the test when that did not work. */
  async settle(): Promise<void> {
    await this.sync.run();
    const { failure } = this.sync.status();
    if (failure) throw new RequestError(failure);
  }
}
