import type { TFunction } from 'i18next';
import { RequestError, type FailureCode } from '@/data/api-client';

export interface Failure {
  code: FailureCode;
  details?: unknown;
}

/** What went wrong, for a request or anything else that threw. */
export function toFailure(error: unknown): Failure {
  if (error instanceof RequestError) return { code: error.code, details: error.details };
  console.error(error);
  return { code: 'internal' };
}

/** A number from the details of an error, for example `retryAfter`. */
export function detailOf(details: unknown, name: string): number | null {
  const value = (details as Record<string, unknown> | null | undefined)?.[name];
  return typeof value === 'number' ? value : null;
}

/** The sentence for a failure. It says how long to wait when the server tells. */
export function failureText(t: TFunction, { code, details }: Failure): string {
  const seconds = code === 'rate_limited' ? detailOf(details, 'retryAfter') : null;
  if (seconds !== null) return t('errors.wait', { count: Math.max(1, Math.ceil(seconds / 60)) });
  return t(`errors.${code}`);
}
