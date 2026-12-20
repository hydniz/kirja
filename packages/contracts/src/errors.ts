import { z } from 'zod';

/** Stable codes. Clients translate them, so a code is never renamed once released. */
export const errorCodeSchema = z.enum([
  'bad_request',
  'validation_failed',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'payload_too_large',
  'rate_limited',
  'internal',
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  code: errorCodeSchema.describe('Stable code the client translates'),
  message: z.string().describe('English text for logs and developers, never shown to users'),
  details: z.unknown().optional().describe('Structured extra information, depends on the code'),
});
export type ErrorResponse = z.infer<typeof errorResponseSchema>;
