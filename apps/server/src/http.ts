import { CLIENT_HEADER, type Endpoint } from '@kirja/contracts';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context, Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { eq } from 'drizzle-orm';
import type { z } from 'zod';
import type { SessionService } from './auth/sessions';
import type { Config } from './config';
import type { Db } from './db/database';
import { users } from './db/schema';
import { ApiError } from './errors';

export const ACCESS_COOKIE = 'kirja_access';
export const REFRESH_COOKIE = 'kirja_refresh';

export const OK = { ok: true } as const;

type Out<S> = S extends z.ZodType ? z.output<S> : undefined;
type Promised<T> = T | Promise<T>;

export interface RequestInfo<E extends Endpoint> {
  c: Context;
  params: Out<E['params']>;
  query: Out<E['query']>;
  body: Out<E['body']>;
  /** Empty strings on public routes. */
  userId: string;
  sessionId: string;
}

export interface HttpDeps {
  db: Db;
  config: Config;
  sessions: SessionService;
}

/** Registers a route from the shared description: sign-in, validation and the answer's type. */
export function createRouter(app: Hono, { db, config, sessions }: HttpDeps) {
  return function handle<E extends Endpoint>(
    endpoint: E,
    handler: (request: RequestInfo<E>) => Promised<z.input<E['response']>>,
  ): void {
    app.on(endpoint.method, endpoint.path, async (c) => {
      if (endpoint.method !== 'GET') requireSameOrigin(c, config);
      const identity =
        endpoint.access === 'public'
          ? { userId: '', sessionId: '' }
          : await identify(c, db, sessions);
      if (endpoint.access === 'admin') await requireAdmin(db, identity.userId);

      const body = endpoint.body ? await readJson(c) : undefined;
      const result = await handler({
        c,
        params: validate(endpoint.params, c.req.param()),
        query: validate(endpoint.query, c.req.query()),
        body: validate(endpoint.body, body),
        ...identity,
      } as RequestInfo<E>);
      c.header('Cache-Control', 'no-store');
      return c.json(result as object);
    });
  };
}

export async function identify(c: Context, db: Db, sessions: SessionService) {
  const bearer = /^Bearer (.+)$/.exec(c.req.header('Authorization') ?? '')?.[1];
  const token = bearer ?? getCookie(c, ACCESS_COOKIE);
  if (!token) throw new ApiError('unauthorized', 'Sign in first');
  return sessions.identify(db, token);
}

async function requireAdmin(db: Db, userId: string) {
  const [user] = await db
    .select({ isAdmin: users.isAdmin })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.isAdmin) throw new ApiError('forbidden', 'Only for admins');
}

function validate(schema: z.ZodType | undefined, value: unknown) {
  if (!schema) return undefined;
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields = result.error.issues.map((issue) => issue.path.join('.'));
  throw new ApiError('validation_failed', 'Invalid input', { fields });
}

async function readJson(c: Context): Promise<unknown> {
  const text = await c.req.text();
  if (text === '') return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError('bad_request', 'Body is not valid JSON');
  }
}

export const isNativeClient = (c: Context) => c.req.header(CLIENT_HEADER) === 'native';

/**
 * Protects cookie sessions against requests from other sites. Browsers cannot send the client
 * header across origins without a preflight, which this server never answers, and they always
 * tell the origin on such requests. Requests with a bearer token carry no cookie to abuse.
 */
export function requireSameOrigin(c: Context, config: Config): void {
  if (c.req.header('Authorization')) return;
  if (!c.req.header(CLIENT_HEADER)) throw new ApiError('forbidden', `${CLIENT_HEADER} is missing`);
  const origin = c.req.header('Origin');
  if (!origin) {
    const site = c.req.header('Sec-Fetch-Site');
    if (!site || site === 'same-origin') return;
    throw new ApiError('forbidden', 'Cross-origin request');
  }
  const allowed = URL.parse(config.PUBLIC_URL)?.origin;
  const own = c.req.header('Host');
  if (origin === allowed || URL.parse(origin)?.host === own) return;
  throw new ApiError('forbidden', 'Cross-origin request');
}

/** Address used for rate limits. Forwarded headers only count behind a trusted proxy. */
export function clientAddress(c: Context, config: Config): string {
  if (config.TRUST_PROXY) {
    // The last entry was added by our own proxy, everything before can be made up.
    const forwarded = c.req.header('X-Forwarded-For')?.split(',').at(-1)?.trim();
    if (forwarded) return forwarded;
  }
  try {
    return getConnInfo(c).remote.address ?? 'unknown';
  } catch {
    // Requests made directly against the app object, as in tests.
    return 'local';
  }
}

export function isSecureRequest(c: Context, config: Config): boolean {
  if (config.PUBLIC_URL.startsWith('https:')) return true;
  return config.TRUST_PROXY && c.req.header('X-Forwarded-Proto') === 'https';
}
