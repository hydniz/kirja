import type { ErrorCode, ErrorResponse } from '@kirja/contracts';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { routePath } from 'hono/route';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

const STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  bad_request: 400,
  validation_failed: 422,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  rate_limited: 429,
  internal: 500,
};

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export function errorJson(c: Context, code: ErrorCode, message: string, details?: unknown) {
  const body: ErrorResponse = { code, message, ...(details === undefined ? {} : { details }) };
  return c.json(body, STATUS[code]);
}

export function handleError(error: Error, c: Context) {
  if (error instanceof ApiError) return errorJson(c, error.code, error.message, error.details);
  if (error instanceof HTTPException && error.status < 500) {
    return errorJson(c, 'bad_request', error.message);
  }
  // Only the name and stack: messages of database errors can contain row data.
  console.error(`unhandled ${error.name} on ${c.req.method} ${routePath(c)}`);
  console.error(error.stack?.split('\n').slice(1).join('\n'));
  return errorJson(c, 'internal', 'Internal error');
}
