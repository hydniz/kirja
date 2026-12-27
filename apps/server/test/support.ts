import { randomBytes } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  api,
  type AuthResponse,
  CLIENT_HEADER,
  entityByKey,
  type Endpoint,
  type Entities,
  type EntityKey,
  type NewRow,
  type PullResponse,
  type PushResult,
  type Row,
} from '@kirja/contracts';
import { HybridClock, stampFields, uuidv7, type SyncedRow } from '@kirja/core';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { Hono } from 'hono';
import type { z } from 'zod';
import type { AiProvider } from '../src/ai/provider';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import type { Db } from '../src/db/database';
import { prepareDatabase } from '../src/db/setup';
import { DiskStorage } from '../src/media/storage';

export const id = () => uuidv7(Date.now(), randomBytes(10));
export const PASSWORD = 'correct horse battery';

/** Creating an empty database takes seconds, copying a prepared one does not. */
const template = (async () => {
  const client = new PGlite();
  const database = drizzle(client);
  await migrate(database, { migrationsFolder: path.join(import.meta.dirname, '../migrations') });
  await prepareDatabase(database as unknown as Db);
  return client;
})();

export async function createTestServer(
  env: Record<string, string> = {},
  aiProvider?: AiProvider | null,
) {
  const client = (await (await template).clone()) as PGlite;
  const db = drizzle(client) as unknown as Db;
  const mediaRoot = await mkdtemp(path.join(tmpdir(), 'kirja-media-'));
  const config = loadConfig({
    AUTH_SECRET: 'test-secret-'.repeat(4),
    REGISTRATION_MODE: 'open',
    MEDIA_ROOT: mediaRoot,
    ...env,
  });
  const app = createApp({ config, db, storage: new DiskStorage(mediaRoot), aiProvider });
  let people = 0;
  return {
    app,
    db,
    mediaRoot,
    async signUp(name: string, options: { inviteCode?: string } = {}): Promise<TestDevice> {
      const device = new TestDevice(app, name);
      people += 1;
      await device.register({ email: `${name}${people}@example.com`.toLowerCase(), ...options });
      return device;
    },
  };
}

type Input<E extends Endpoint> = {
  body?: E['body'] extends z.ZodType ? z.input<E['body']> : never;
  params?: Record<string, string>;
  query?: Record<string, string | number>;
};

/** A native app with its own clock and token, without a local database. */
export class TestDevice {
  accessToken = '';
  refreshToken = '';
  userId = '';
  email = '';
  cursor = 0;
  epoch = 0;
  readonly clock: HybridClock;

  constructor(
    private readonly app: Hono,
    readonly name: string,
  ) {
    this.clock = new HybridClock(name.toLowerCase(), Date.now);
  }

  request<E extends Endpoint>(endpoint: E, input: Input<E> = {}): Promise<Response> {
    let url = endpoint.path;
    for (const [key, value] of Object.entries(input.params ?? {})) {
      url = url.replace(`:${key}`, value);
    }
    const query = new URLSearchParams(
      Object.entries(input.query ?? {}).map(([key, value]) => [key, String(value)]),
    );
    return Promise.resolve(
      this.app.request(query.size > 0 ? `${url}?${query}` : url, {
        method: endpoint.method,
        headers: {
          [CLIENT_HEADER]: 'native',
          ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
        },
        ...(input.body === undefined ? {} : { body: JSON.stringify(input.body) }),
      }),
    );
  }

  async call<E extends Endpoint>(
    endpoint: E,
    input: Input<E> = {},
  ): Promise<z.output<E['response']>> {
    const response = await this.request(endpoint, input);
    const body = await response.json();
    if (!response.ok) throw new Error(`${endpoint.path}: ${JSON.stringify(body)}`);
    return endpoint.response.parse(body) as z.output<E['response']>;
  }

  async fails<E extends Endpoint>(endpoint: E, input: Input<E> = {}): Promise<string> {
    const response = await this.request(endpoint, input);
    if (response.ok) throw new Error(`${endpoint.path} succeeded unexpectedly`);
    return ((await response.json()) as { code: string }).code;
  }

  async register(options: { email: string; inviteCode?: string }) {
    this.email = options.email;
    const { user, tokens } = await this.call(api.register, {
      body: { password: PASSWORD, displayName: this.name, locale: 'en', ...options },
    });
    this.enter({ user, tokens });
    return user;
  }

  /** Uses this session from now on. */
  enter({ user, tokens }: AuthResponse) {
    this.accessToken = tokens!.accessToken;
    this.refreshToken = tokens!.refreshToken;
    this.userId = user.id;
  }

  row<K extends EntityKey>(key: K, values: NewRow<Entities[K]>): Row<Entities[K]> {
    const hlc = this.clock.next();
    const now = Date.now();
    const row: SyncedRow = {
      ...values,
      id: values.id ?? id(),
      createdAt: now,
      updatedAt: now,
      hlc,
      fieldHlc: null,
      deletedAt: null,
      serverRev: 0,
    };
    if (entityByKey(key).merge === 'field') row.fieldHlc = stampFields(null, row, [], hlc);
    return row as unknown as Row<Entities[K]>;
  }

  edit<R extends object>(row: R, changes: Partial<R>): R {
    const hlc = this.clock.next();
    const previous = row as unknown as SyncedRow;
    const next = { ...row, ...changes, hlc, updatedAt: Date.now() };
    if (!previous.fieldHlc) return next;
    const fieldHlc = stampFields(previous, next, Object.keys(changes), hlc);
    return { ...next, fieldHlc };
  }

  async push(...mutations: [EntityKey, object][]): Promise<PushResult[]> {
    const { results } = await this.call(api.push, {
      body: {
        mutations: mutations.map(([table, row]) => ({
          table,
          row: row as Record<string, unknown>,
        })),
      },
    });
    return results;
  }

  /** Pushes and expects every row to be accepted. */
  async save(...mutations: [EntityKey, object][]): Promise<void> {
    const rejected = (await this.push(...mutations)).filter((r) => r.status === 'rejected');
    if (rejected.length > 0) throw new Error(JSON.stringify(rejected));
  }

  async pull(): Promise<Pulled> {
    const pulled: Pulled = { changes: [], revoked: [], restarted: false };
    for (;;) {
      const page = await this.call(api.pull, {
        query: { cursor: this.cursor, epoch: this.epoch },
      });
      this.cursor = page.cursor;
      this.epoch = page.epoch;
      pulled.changes.push(...page.changes);
      pulled.revoked.push(...page.revoked);
      pulled.restarted ||= page.restart;
      if (!page.more) return pulled;
    }
  }

  async rows<K extends EntityKey>(key: K): Promise<Row<Entities[K]>[]> {
    const { changes } = await this.call(api.pull, { query: { cursor: 0, epoch: 0 } });
    return changes.filter((c) => c.table === key).map((c) => c.row as unknown as Row<Entities[K]>);
  }

  async library(kind: 'personal' | 'household') {
    return (await this.rows('libraries')).find((library) => library.kind === kind)!;
  }

  async householdId(): Promise<string> {
    return (await this.rows('households'))[0]!.id;
  }
}

interface Pulled extends Pick<PullResponse, 'changes' | 'revoked'> {
  restarted: boolean;
}

/** A small but complete recipe with one variant and one version. */
export function recipeRows(device: TestDevice, libraryId: string, title = 'Korvapuusti') {
  const recipeId = id();
  const variantId = id();
  const recipe = device.row('recipes', {
    id: recipeId,
    libraryId,
    createdByUserId: device.userId,
    titleCache: title,
    originalLanguage: 'en',
    coverMediaId: null,
    tags: [],
    origin: 'user',
    aiModel: null,
    aiTask: null,
    authors: [],
    forkedFromRecipeId: null,
    forkedFromVersionId: null,
    defaultVariantId: variantId,
    collectionSlug: null,
    sourceName: null,
    archivedAt: null,
  });
  const variant = device.row('recipeVariants', {
    id: variantId,
    recipeId,
    name: 'Original',
    description: '',
    dietTags: [],
    excludedIngredients: [],
    forkedFromVersionId: null,
    bestVersionId: null,
    sortOrder: 0,
  });
  const version = device.row('recipeVersions', {
    recipeId,
    variantId,
    parentVersionId: null,
    number: 1,
    isMinor: false,
    language: 'en',
    title,
    description: '',
    servings: 12,
    yieldText: 'pieces',
    difficulty: 'medium',
    times: { prepMin: 30, activeMin: 30, passiveMin: 60, totalMin: 90 },
    pan: null,
    ingredientGroups: [
      {
        name: null,
        items: [
          {
            id: 'milk',
            quantity: 250,
            unit: 'ml',
            ingredientId: null,
            displayName: 'milk',
            preparation: null,
            optional: false,
            note: null,
          },
        ],
      },
    ],
    steps: [],
    notes: '',
    source: { kind: 'manual', url: null, mediaIds: [], attribution: null },
    origin: 'user',
    aiModel: null,
    aiTask: null,
    changeSummary: [],
    changeNote: null,
    createdFromSessionId: null,
    createdByUserId: device.userId,
  });
  const all: [EntityKey, object][] = [
    ['recipes', recipe],
    ['recipeVariants', variant],
    ['recipeVersions', version],
  ];
  return { recipe, variant, version, all };
}

/** Two people in one household and one person outside of it. */
export async function createPeople(server: Awaited<ReturnType<typeof createTestServer>>) {
  const anna = await server.signUp('Anna');
  const householdId = await anna.householdId();
  const { code } = await anna.call(api.createInvite, { body: { householdId } });
  const ben = await server.signUp('Ben', { inviteCode: code });
  const eve = await server.signUp('Eve');
  return { anna, ben, eve, householdId };
}
