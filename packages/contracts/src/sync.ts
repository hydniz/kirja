import { z } from 'zod';
import { errorCodeSchema } from './errors';
import { entityKeys } from './model';

export const MAX_PUSH_MUTATIONS = 200;

const anyRowSchema = z.record(z.string(), z.unknown());

export const mutationSchema = z.object({
  table: z.enum(entityKeys).describe('Table the row belongs to'),
  row: anyRowSchema.describe('The whole row as the device has it, deletedAt is set for deletes'),
});
export type Mutation = z.infer<typeof mutationSchema>;

export const pushRequestSchema = z.object({
  mutations: z.array(mutationSchema).max(MAX_PUSH_MUTATIONS).describe('In the order they happened'),
});

export const pushResultSchema = z.object({
  id: z.string().describe('Id of the row'),
  status: z.enum(['accepted', 'rejected']),
  code: errorCodeSchema.optional().describe('Why it was rejected'),
  row: anyRowSchema
    .nullable()
    .describe('The row as the server has it now, null if it does not exist or may not be seen'),
});
export type PushResult = z.infer<typeof pushResultSchema>;

export const pushResponseSchema = z.object({
  results: z.array(pushResultSchema).describe('One entry per mutation, in the same order'),
  serverTime: z.number().describe('Clock of the server, to correct devices with a wrong clock'),
});
export type PushResponse = z.infer<typeof pushResponseSchema>;

export const pullQuerySchema = z.object({
  cursor: z.coerce.number().int().nonnegative().default(0).describe('Highest serverRev seen'),
  epoch: z.coerce.number().int().nonnegative().default(0).describe('Epoch of that cursor'),
  wait: z.coerce.number().int().min(0).max(30).default(0).describe('Seconds to wait for news'),
});

export const pullResponseSchema = z.object({
  epoch: z.number().describe('Changes when the user gained access to older rows'),
  restart: z.boolean().describe('The cursor was too old for this epoch, the pull began at 0'),
  cursor: z.number().describe('Cursor for the next pull'),
  more: z.boolean().describe('There are more rows, pull again right away'),
  changes: z.array(z.object({ table: z.enum(entityKeys), row: anyRowSchema })),
  revoked: z
    .array(z.object({ scope: z.enum(['household', 'library', 'recipe']), id: z.string() }))
    .describe('Access the user lost. The device removes everything that belongs to it'),
  serverTime: z.number().describe('Clock of the server'),
});
export type PullResponse = z.infer<typeof pullResponseSchema>;
