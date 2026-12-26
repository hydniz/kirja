import type { TFunction } from 'i18next';
import { expect, test } from 'vitest';
import { RequestError } from '@/data/api-client';
import { startErrorCode } from '@/features/ai/error-codes';
import { failureText, toFailure } from '@/lib/failure-text';

const t = ((key: string, values?: { count: number }) =>
  values ? `${key} ${values.count}` : key) as unknown as TFunction;

test('says how long to wait when the server tells', () => {
  const text = (error: unknown) => failureText(t, toFailure(error));
  expect(text(new RequestError('rate_limited', { retryAfter: 61 }))).toBe('errors.wait 2');
  expect(text(new RequestError('rate_limited', { retryAfter: 1 }))).toBe('errors.wait 1');
  expect(text(new RequestError('rate_limited'))).toBe('errors.rate_limited');
  expect(text(new RequestError('offline'))).toBe('errors.offline');
});

test.each([
  ['rate_limited', { limit: 100 }, 'ai_limit'],
  ['rate_limited', undefined, 'ai_running'],
  ['not_found', { ai: false }, 'ai_off'],
  ['not_found', undefined, 'ai_failed'],
  ['offline', undefined, 'offline'],
  ['unauthorized', undefined, 'session_expired'],
  ['internal', undefined, 'ai_failed'],
] as const)('a refused AI task: %s %o', (code, details, expected) => {
  expect(startErrorCode(new RequestError(code, details))).toBe(expected);
});
