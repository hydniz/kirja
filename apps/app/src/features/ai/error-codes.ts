import { isAiOff } from '@kirja/contracts';
import { RequestError } from '@/data/api-client';
import { detailOf } from '@/lib/failure-text';

/** Error codes of AI tasks that have their own text. */
export const aiErrorCodes = [
  'ai_unavailable',
  'ai_busy',
  'ai_key',
  'ai_off',
  'ai_running',
  'ai_slow',
  'ai_failed',
  'ai_refused',
  'ai_limit',
  'ai_month_person',
  'ai_month_server',
  'page_unreachable',
  'no_recipe_found',
  'upload_failed',
  'photo_too_large',
  'photo_unsupported',
  'offline',
  'session_expired',
] as const;

export const aiErrorKey = (code: string | null) =>
  `import.errors.${aiErrorCodes.find((known) => known === code) ?? 'ai_failed'}` as const;

/** Which of the limits it was. Without one, too many tasks are running. */
function limitCode(details: unknown): string {
  const month = (details as { month?: unknown } | null | undefined)?.month;
  if (month === 'person' || month === 'server') return `ai_month_${month}`;
  return detailOf(details, 'limit') === null ? 'ai_running' : 'ai_limit';
}

/** The code of a refused start, in the same terms as a failed task. */
export function startErrorCode(error: unknown): string {
  if (!(error instanceof RequestError)) return 'ai_failed';
  switch (error.code) {
    case 'rate_limited':
      return limitCode(error.details);
    case 'not_found':
      return isAiOff(error.details) ? 'ai_off' : 'ai_failed';
    case 'offline':
      return 'offline';
    case 'unauthorized':
    case 'session_expired':
      return 'session_expired';
    default:
      return 'ai_failed';
  }
}
