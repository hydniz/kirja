import { z } from 'zod';

/**
 * What a key for the public API may do, as resource and action. There is only reading so far.
 * Released names stay, because keys in the database and programs of other people use them.
 */
export const apiPermissions = [
  'recipes:read',
  'photos:read',
  'cookLog:read',
  'plan:read',
  'shopping:read',
  'pantry:read',
  'ingredients:read',
  'households:read',
  'tasters:read',
  'profile:read',
] as const;
export const apiPermissionSchema = z.enum(apiPermissions);
export type ApiPermission = z.infer<typeof apiPermissionSchema>;

/** How every key starts, so that people and programs that look for leaked keys recognize it. */
export const API_KEY_PREFIX = 'kirja_';
export const MAX_API_KEYS = 50;

export const addressSchema = z
  .union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()])
  .describe('An IP address, or a range such as 192.168.1.0/24');

const ids = (what: string) =>
  z.array(z.uuid()).min(1).max(200).nullable().describe(`${what}, null for all, also later ones`);

const choices = z.object({
  name: z.string().trim().min(1).max(80).describe('What it is for'),
  permissions: z.array(apiPermissionSchema).min(1).max(50),
  householdIds: ids('Households it may read'),
  libraryIds: ids('Libraries it may read'),
  allowedAddresses: z
    .array(addressSchema)
    .min(1)
    .max(50)
    .nullable()
    .describe('Where requests may come from, null for everywhere'),
  expiresAt: z.number().int().nullable().describe('Milliseconds since 1970, null for never'),
});
export const newApiKeySchema = choices.extend({
  householdIds: choices.shape.householdIds.default(null),
  libraryIds: choices.shape.libraryIds.default(null),
  allowedAddresses: choices.shape.allowedAddresses.default(null),
  expiresAt: choices.shape.expiresAt.default(null),
});
export const apiKeyChangeSchema = choices.partial().extend({ isPaused: z.boolean().optional() });
export type ApiKeyChange = z.infer<typeof apiKeyChangeSchema>;

export const apiKeySchema = choices.extend({
  id: z.uuid(),
  // A newer server may know more than this app.
  permissions: z.array(z.string()),
  hint: z.string().describe('The last characters, to tell keys apart'),
  isPaused: z.boolean(),
  createdAt: z.number(),
  lastUsedAt: z.number().nullable().describe('Accurate to a minute'),
});
export type ApiKey = z.infer<typeof apiKeySchema>;
