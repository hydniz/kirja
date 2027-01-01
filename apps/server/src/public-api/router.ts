import type { PublicEndpoint } from '@kirja/contracts/public-api';
import type { Context, Hono } from 'hono';
import type { z } from 'zod';
import { ApiError } from '../errors';
import { mayUse, type KeyAccess, type KeyCheck } from './keys';

type Out<S> = S extends z.ZodType ? z.output<S> : undefined;
type Promised<T> = T | Promise<T>;

export interface PublicRequest<E extends PublicEndpoint> {
  c: Context;
  access: KeyAccess;
  params: Out<E['params']>;
  query: Out<E['query']>;
}
type Answer<E extends PublicEndpoint> = E['response'] extends z.ZodType
  ? z.input<E['response']>
  : Response;

/** Registers addresses of the public API from their description. All of them only read. */
export function createPublicRouter(app: Hono, keys: KeyCheck) {
  return function handle<E extends PublicEndpoint>(
    endpoint: E,
    handler: (request: PublicRequest<E>) => Promised<Answer<E>>,
  ): void {
    app.get(endpoint.path, async (c) => {
      c.header('Cache-Control', 'no-store');
      const access = await keys.access(c);
      if (endpoint.permission) requirePermission(access, endpoint);
      const answer = await handler({
        c,
        access,
        params: check(endpoint.params, c.req.param()),
        query: check(endpoint.query?.strict(), c.req.query()),
      } as PublicRequest<E>);
      return answer instanceof Response ? answer : c.json(answer as object);
    });
  };
}

function requirePermission({ key }: KeyAccess, { permission }: PublicEndpoint) {
  if (mayUse(key, permission!)) return;
  throw new ApiError('forbidden', `The key may not do this, it lacks ${permission}`, {
    permission,
  });
}

function check(schema: z.ZodType | undefined, value: unknown) {
  const result = schema?.safeParse(value);
  if (!result || result.success) return result?.data;
  // A misspelled filter would otherwise return everything without a word.
  const fields = result.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys' ? issue.keys : [issue.path.join('.')],
  );
  throw invalid(...new Set(fields));
}

export const invalid = (...fields: string[]) =>
  new ApiError('validation_failed', `Unknown or wrong: ${fields.join(', ')}`, { fields });
