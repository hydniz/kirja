import { z } from 'zod';

/** Stable codes. Clients translate them, so a code is never renamed once released. */
export const errorCodes = [
  'bad_request',
  'validation_failed',
  'unauthorized',
  'session_expired',
  'invalid_credentials',
  'weak_password',
  'email_taken',
  'registration_closed',
  'invite_required',
  'invite_invalid',
  'link_invalid',
  'last_owner',
  'forbidden',
  'not_found',
  'conflict',
  'payload_too_large',
  'unsupported_image',
  'rate_limited',
  'internal',
] as const;
export const errorCodeSchema = z.enum(errorCodes);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  code: errorCodeSchema.describe('Stable code the client translates'),
  message: z.string().describe('English text for logs and developers, never shown to users'),
  details: z.unknown().optional().describe('Structured extra information, depends on the code'),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;

/** Details of `not_found` when a task needs AI and the server has none. */
export const AI_OFF_DETAILS = { ai: false } as const;
export const isAiOff = (details: unknown): boolean =>
  typeof details === 'object' && details !== null && 'ai' in details && details.ai === false;

/** Details of `session_expired` after someone signed out everywhere: remove the data as well. */
export const FORGET_DETAILS = { forget: true } as const;
export const asksToForget = (details: unknown): boolean =>
  typeof details === 'object' && details !== null && 'forget' in details && details.forget === true;
