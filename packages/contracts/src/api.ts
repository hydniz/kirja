import { z } from 'zod';
import {
  aiWarningsSchema,
  nightlyBackupSchema,
  reportMonthSchema,
  serverProblemKindSchema,
  serverReportQuerySchema,
  serverReportSchema,
} from './server-report';
import { apiKeyChangeSchema, apiKeySchema, newApiKeySchema } from './api-keys';
import { aiJobSchema, pageCropSchema, startAiJobSchema } from './ai';
import { aiUsageChangeSchema, aiUsageOverviewSchema, aiUsageQuerySchema } from './ai-usage';
import { displaySchema } from './display';
import { exchangeRatesSchema } from './money';
import { productAnswerSchema } from './product';
import { healthResponseSchema, metaResponseSchema, registrationModeSchema } from './meta';
import { pullQuerySchema, pullResponseSchema, pushRequestSchema, pushResponseSchema } from './sync';

export const MIN_PASSWORD_LENGTH = 10;
/** `native` gets tokens in the response body, `web` gets httpOnly cookies. */
export const CLIENT_HEADER = 'X-Kirja-Client';

const email = z.email().max(254).describe('E-mail address, only used to sign in');
const newPassword = z.string().min(MIN_PASSWORD_LENGTH).max(200).describe('New password');
const displayName = z.string().trim().min(1).max(80).describe('Name other members see');
const locale = z.enum(['de', 'en']).describe('Language for names the server creates');
const inviteCode = z.string().trim().min(8).max(80).describe('Invite code');

export const userSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  displayName: z.string(),
  isAdmin: z.boolean().describe('May manage users of this server'),
});
export type User = z.infer<typeof userSchema>;

export const tokensSchema = z.object({
  accessToken: z.string().describe('Sent as bearer token, valid for a few minutes'),
  refreshToken: z.string().describe('Exchanged once for a new pair'),
  expiresIn: z.number().describe('Seconds until the access token expires'),
});
export type Tokens = z.infer<typeof tokensSchema>;

export const authResponseSchema = z.object({
  user: userSchema,
  tokens: tokensSchema.nullable().describe('Only for native apps, browsers get cookies'),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

const ok = z.object({ ok: z.literal(true) });
const byId = z.object({ id: z.uuid() });

export const inviteSchema = z.object({
  id: z.uuid(),
  householdId: z.uuid().nullable().describe('Household to join, null for an own one'),
  maxUses: z.number().int(),
  uses: z.number().int(),
  expiresAt: z.number().describe('Milliseconds since 1970'),
});
export type Invite = z.infer<typeof inviteSchema>;

const startCodeSchema = z.object({
  code: z.string().describe('The address is /start/ followed by this'),
  expiresAt: z.number().describe('Milliseconds since 1970'),
});

export const calendarLinkSchema = z.object({
  token: z.string().describe('The calendar is at /calendar/ followed by this and .ics'),
});
export type CalendarLink = z.infer<typeof calendarLinkSchema>;

export const shareLinkSchema = z.object({
  id: z.uuid(),
  variantId: z.uuid(),
  token: z.string().describe('The page is at /share/ followed by this'),
  createdAt: z.number().describe('Milliseconds since 1970'),
});
export type ShareLink = z.infer<typeof shareLinkSchema>;

export const adminUserSchema = userSchema.extend({
  createdAt: z.number(),
  disabledAt: z.number().nullable(),
});

export const releaseSchema = z.object({
  version: z.string(),
  url: z.url().describe('Page of the release on GitHub'),
  notes: z.string().describe('What changed, as Markdown'),
  publishedAt: z.number().describe('Milliseconds since 1970'),
});
export type Release = z.infer<typeof releaseSchema>;

const serverName = z.string().trim().min(1).max(60).describe('Shown when an app connects');
const checkUpdates = z.boolean().describe('Whether GitHub may be asked for new releases');

export const serverProblemSchema = z.object({
  kind: serverProblemKindSchema,
  count: z.number().int().describe('How often it happened since the server started'),
  lastAt: z.number().int(),
});
export type ServerProblem = z.infer<typeof serverProblemSchema>;
export type ServerProblemKind = ServerProblem['kind'];

export const serverHealthSchema = z.object({
  startedAt: z.number().int(),
  databaseBytes: z.number().int().nullable(),
  photos: z.number().int().describe('Number of stored photos'),
  freeBytes: z.number().int().nullable().describe('Free space where photos are stored'),
  totalBytes: z.number().int().nullable(),
  lastBackupAt: z.number().int().nullable().describe('Last backup made with kirja.sh'),
  problems: z.array(serverProblemSchema).describe('The newest first'),
  nightly: nightlyBackupSchema
    .nullish()
    .describe('Null before the first backup of the night, missing on older servers'),
  aiWarnings: aiWarningsSchema.optional().describe('Missing on older servers'),
});
export type ServerHealth = z.infer<typeof serverHealthSchema>;

export const serverInfoSchema = z.object({
  name: serverName,
  registration: registrationModeSchema,
  checkUpdates,
  version: z.string(),
  publicUrl: z.string().describe('Address from the configuration, for apps on other devices'),
  ai: z.string().nullable().describe('Model for recipes, null without AI'),
  canCheckUpdates: z.boolean().describe('False for own builds, their releases are unknown'),
  update: releaseSchema.nullable().describe('A release newer than this server'),
  health: serverHealthSchema.optional().describe('Missing on older servers'),
  messagesTo: z
    .string()
    .nullish()
    .describe('Host that gets messages about problems, missing on older servers'),
  newReport: reportMonthSchema.nullish().describe('Month whose report no admin has seen'),
});
export type ServerInfo = z.infer<typeof serverInfoSchema>;

export interface Endpoint {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  summary: string;
  /** Who may call it. Finer rules are checked by the policy module of the server. */
  access: 'public' | 'user' | 'admin';
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: z.ZodType;
  response: z.ZodType;
}

const define = <const T extends Record<string, Endpoint>>(endpoints: T) => endpoints;

/** Every JSON route of the server. The OpenAPI document and both sides are derived from this. */
export const api = define({
  health: {
    method: 'GET',
    path: '/api/health',
    summary: 'Whether the server can handle requests',
    access: 'public',
    response: healthResponseSchema,
  },
  meta: {
    method: 'GET',
    path: '/api/meta',
    summary: 'Name, version and features of this server',
    access: 'public',
    response: metaResponseSchema,
  },
  register: {
    method: 'POST',
    path: '/api/auth/register',
    summary: 'Create an account, with its own household or by joining one through an invite',
    access: 'public',
    body: z.object({
      email,
      password: newPassword,
      displayName,
      locale,
      householdName: z.string().trim().min(1).max(200).optional(),
      inviteCode: inviteCode.optional(),
    }),
    response: authResponseSchema,
  },
  login: {
    method: 'POST',
    path: '/api/auth/login',
    summary: 'Sign in',
    access: 'public',
    body: z.object({ email, password: z.string().max(200) }),
    response: authResponseSchema,
  },
  refresh: {
    method: 'POST',
    path: '/api/auth/refresh',
    summary: 'Exchange the refresh token for a new pair',
    access: 'public',
    body: z.object({ refreshToken: z.string().max(200).optional() }),
    response: authResponseSchema,
  },
  logout: {
    method: 'POST',
    path: '/api/auth/logout',
    summary: 'End this session',
    access: 'user',
    response: ok,
  },
  logoutAll: {
    method: 'POST',
    path: '/api/auth/logout-all',
    summary: 'End all sessions of the user',
    access: 'user',
    response: ok,
  },
  sessions: {
    method: 'GET',
    path: '/api/auth/sessions',
    summary: 'Devices the user is signed in on',
    access: 'user',
    response: z.object({
      sessions: z.array(
        z.object({
          id: z.uuid(),
          client: z.string(),
          createdAt: z.number(),
          lastUsedAt: z.number(),
          current: z.boolean(),
        }),
      ),
    }),
  },
  changePassword: {
    method: 'POST',
    path: '/api/auth/password',
    summary: 'Change the password and end all other sessions',
    access: 'user',
    body: z.object({ currentPassword: z.string().max(200), newPassword }),
    response: ok,
  },
  redeemPasswordLink: {
    method: 'POST',
    path: '/api/auth/password-link',
    summary: 'Choose a new password with a link from an admin, and end all sessions',
    access: 'public',
    body: z.object({ code: inviteCode, newPassword }),
    response: z.object({ email: z.string() }),
  },
  start: {
    method: 'POST',
    path: '/api/auth/start',
    summary: 'Sign in with the code of an account that someone else set up',
    access: 'public',
    body: z.object({ code: inviteCode }),
    response: authResponseSchema.extend({ display: displaySchema }),
  },
  addPassword: {
    method: 'POST',
    path: '/api/auth/add-password',
    summary: 'Choose an e-mail address and a password for an account that has none',
    access: 'user',
    body: z.object({ email, newPassword }),
    response: userSchema,
  },
  deleteAccount: {
    method: 'POST',
    path: '/api/auth/delete-account',
    summary: 'Delete the account with all private data',
    access: 'user',
    body: z.object({
      password: z.string().max(200).describe('Empty for an account without a password'),
    }),
    response: ok,
  },
  createInvite: {
    method: 'POST',
    path: '/api/invites',
    summary: 'Create an invite. The code is returned once and cannot be read again',
    access: 'user',
    body: z.object({
      householdId: z.uuid().nullable(),
      maxUses: z.number().int().min(1).max(50).default(1),
      expiresInDays: z.number().int().min(1).max(90).default(7),
    }),
    response: inviteSchema.extend({ code: z.string() }),
  },
  invites: {
    method: 'GET',
    path: '/api/invites',
    summary: 'Open invites the user may manage',
    access: 'user',
    response: z.object({ invites: z.array(inviteSchema) }),
  },
  revokeInvite: {
    method: 'DELETE',
    path: '/api/invites/:id',
    summary: 'Withdraw an invite',
    access: 'user',
    params: byId,
    response: ok,
  },
  redeemInvite: {
    method: 'POST',
    path: '/api/invites/redeem',
    summary: 'Join a household with an existing account',
    access: 'user',
    body: z.object({ code: inviteCode }),
    response: z.object({ householdId: z.uuid() }),
  },
  createHelpedAccount: {
    method: 'POST',
    path: '/api/households/:id/accounts',
    summary: 'Set up an account in the household for someone. Its code signs in once, for a day',
    access: 'user',
    params: byId,
    body: z.object({ displayName, locale, display: displaySchema }),
    response: startCodeSchema.extend({ userId: z.uuid() }),
  },
  helpedAccounts: {
    method: 'GET',
    path: '/api/households/:id/accounts',
    summary: 'Members whose accounts the user set up and can make another code for',
    access: 'user',
    params: byId,
    response: z.object({
      accounts: z.array(z.object({ userId: z.uuid(), display: displaySchema })),
    }),
  },
  renewStartCode: {
    method: 'POST',
    path: '/api/households/:id/accounts/:userId/code',
    summary: 'Another code for such an account. The one before stops working',
    access: 'user',
    params: z.object({ id: z.uuid(), userId: z.uuid() }),
    body: z.object({
      display: displaySchema,
      endSessions: z.boolean().describe('Signs out all devices, for one that was lost'),
    }),
    response: startCodeSchema,
  },
  shareLinks: {
    method: 'GET',
    path: '/api/recipes/:id/links',
    summary: 'Public pages of a recipe the user may edit, at most one per variant',
    access: 'user',
    params: byId,
    response: z.object({ links: z.array(shareLinkSchema) }),
  },
  createShareLink: {
    method: 'POST',
    path: '/api/recipes/:id/links',
    summary: 'Make a variant readable for everyone with the link. Returns the existing one',
    access: 'user',
    params: byId,
    body: z.object({ variantId: z.uuid() }),
    response: shareLinkSchema,
  },
  removeShareLink: {
    method: 'DELETE',
    path: '/api/links/:id',
    summary: 'End a public page',
    access: 'user',
    params: byId,
    response: ok,
  },
  calendarLink: {
    method: 'GET',
    path: '/api/households/:id/calendar',
    summary: 'Private address of the plan for a calendar app, null when the user has none',
    access: 'user',
    params: byId,
    response: z.object({ link: calendarLinkSchema.nullable() }),
  },
  createCalendarLink: {
    method: 'POST',
    path: '/api/households/:id/calendar',
    summary: 'Make the plan readable for calendar apps. Returns the existing address',
    access: 'user',
    params: byId,
    body: z.object({ language: locale }),
    response: calendarLinkSchema,
  },
  removeCalendarLink: {
    method: 'DELETE',
    path: '/api/households/:id/calendar',
    summary: 'End the address, calendars that use it stop getting the plan',
    access: 'user',
    params: byId,
    response: ok,
  },
  apiKeys: {
    method: 'GET',
    path: '/api/keys',
    summary: 'Keys the user made for the public API, without the keys themselves',
    access: 'user',
    response: z.object({
      keys: z.array(apiKeySchema),
      address: z.string().nullable().describe('Where this request came from, as a suggestion'),
    }),
  },
  createApiKey: {
    method: 'POST',
    path: '/api/keys',
    summary: 'Make a key for the public API. It is returned once and cannot be read again',
    access: 'user',
    body: newApiKeySchema,
    response: z.object({ key: apiKeySchema, secret: z.string() }),
  },
  updateApiKey: {
    method: 'PATCH',
    path: '/api/keys/:id',
    summary: 'Change what a key may read, or pause it',
    access: 'user',
    params: byId,
    body: apiKeyChangeSchema,
    response: apiKeySchema,
  },
  replaceApiKey: {
    method: 'POST',
    path: '/api/keys/:id/replace',
    summary: 'Give a key a new secret. The one before stops working at once',
    access: 'user',
    params: byId,
    response: z.object({ key: apiKeySchema, secret: z.string() }),
  },
  removeApiKey: {
    method: 'DELETE',
    path: '/api/keys/:id',
    summary: 'Delete a key, it stops working at once',
    access: 'user',
    params: byId,
    response: ok,
  },
  createHousehold: {
    method: 'POST',
    path: '/api/households',
    summary: 'Create another household',
    access: 'user',
    body: z.object({ name: z.string().trim().min(1).max(200), locale }),
    response: z.object({ householdId: z.uuid() }),
  },
  updateMember: {
    method: 'PATCH',
    path: '/api/households/:id/members/:userId',
    summary: 'Change the role of a member',
    access: 'user',
    params: z.object({ id: z.uuid(), userId: z.uuid() }),
    body: z.object({ role: z.enum(['owner', 'member']) }),
    response: ok,
  },
  removeMember: {
    method: 'DELETE',
    path: '/api/households/:id/members/:userId',
    summary: 'Remove a member, or leave the household',
    access: 'user',
    params: z.object({ id: z.uuid(), userId: z.uuid() }),
    response: ok,
  },
  pull: {
    method: 'GET',
    path: '/api/sync/pull',
    summary: 'Rows that changed since the cursor',
    access: 'user',
    query: pullQuerySchema,
    response: pullResponseSchema,
  },
  push: {
    method: 'POST',
    path: '/api/sync/push',
    summary: 'Send local changes',
    access: 'user',
    body: pushRequestSchema,
    response: pushResponseSchema,
  },
  adminUsers: {
    method: 'GET',
    path: '/api/admin/users',
    summary: 'All accounts on this server',
    access: 'admin',
    response: z.object({ users: z.array(adminUserSchema) }),
  },
  adminUpdateUser: {
    method: 'PATCH',
    path: '/api/admin/users/:id',
    summary: 'Block or unblock an account, or change its admin role',
    access: 'admin',
    params: byId,
    body: z.object({ disabled: z.boolean().optional(), isAdmin: z.boolean().optional() }),
    response: ok,
  },
  adminPasswordLink: {
    method: 'POST',
    path: '/api/admin/users/:id/password-link',
    summary: 'A link with which someone chooses a new password, valid once and for a day',
    access: 'admin',
    params: byId,
    response: z.object({ code: z.string(), expiresAt: z.number() }),
  },
  adminServer: {
    method: 'GET',
    path: '/api/admin/server',
    summary: 'Settings of this server and a newer release, if the check is turned on',
    access: 'admin',
    response: serverInfoSchema,
  },
  adminUpdateServer: {
    method: 'PATCH',
    path: '/api/admin/server',
    summary: 'Change the settings of this server',
    access: 'admin',
    body: z.object({
      name: serverName.optional(),
      registration: registrationModeSchema.optional(),
      checkUpdates: checkUpdates.optional(),
      reportSeen: reportMonthSchema.optional().describe('Month whose report was read'),
    }),
    response: serverInfoSchema,
  },
  adminTestAi: {
    method: 'POST',
    path: '/api/admin/ai-test',
    summary: 'Send the AI model one short question to see whether key and model work',
    access: 'admin',
    response: z.object({
      error: z.string().nullable().describe('Code of the error, null when the model answered'),
      durationMs: z.number().int(),
    }),
  },
  adminTestMessage: {
    method: 'POST',
    path: '/api/admin/message-test',
    summary: 'Send a message to the service that tells admins about problems',
    access: 'admin',
    response: z.object({ sent: z.boolean() }),
  },
  adminReport: {
    method: 'GET',
    path: '/api/admin/report',
    summary: 'Backups, problems, space and cost of AI in a month',
    access: 'admin',
    query: serverReportQuerySchema,
    response: serverReportSchema,
  },
  adminAiUsage: {
    method: 'GET',
    path: '/api/admin/ai-usage',
    summary: 'Tokens and estimated cost of AI in a month, by task, person and model',
    access: 'admin',
    query: aiUsageQuerySchema,
    response: aiUsageOverviewSchema,
  },
  adminChangeAiUsage: {
    method: 'PATCH',
    path: '/api/admin/ai-usage',
    summary: 'Change the prices of the models and the monthly limits',
    access: 'admin',
    body: aiUsageChangeSchema,
    response: aiUsageOverviewSchema,
  },
  startAiJob: {
    method: 'POST',
    path: '/api/ai/jobs',
    summary: 'Hand a task to the AI model of the server, the answer arrives as a draft',
    access: 'user',
    body: startAiJobSchema,
    response: aiJobSchema,
  },
  photoPage: {
    method: 'GET',
    path: '/api/media/:id/page',
    summary: 'Where the page of a book or a card is in a photo, null when it cannot be told',
    access: 'user',
    params: byId,
    response: z.object({ crop: pageCropSchema.nullable() }),
  },
  product: {
    method: 'GET',
    path: '/api/products/:code',
    summary: 'What a barcode stands for, asked from Open Food Facts',
    access: 'user',
    params: z.object({ code: z.string().regex(/^(\d{8}|\d{13})$/) }),
    query: z.object({ language: locale }),
    response: productAnswerSchema,
  },
  readBarcode: {
    method: 'POST',
    path: '/api/barcode',
    summary: 'Read the barcode in a photo, which is not stored',
    access: 'user',
    body: z.object({ photo: z.base64().max(7_000_000) }),
    response: z.object({ code: z.string().nullable() }),
  },
  exchangeRates: {
    method: 'GET',
    path: '/api/exchange-rates',
    summary: 'Daily rates of the European Central Bank, for prices in several currencies',
    access: 'user',
    response: exchangeRatesSchema,
  },
  aiUsage: {
    method: 'GET',
    path: '/api/ai/usage',
    summary: 'AI tasks the user started in the last 24 hours and the daily limit',
    access: 'user',
    response: z.object({ used: z.number().int(), limit: z.number().int() }),
  },
  aiJob: {
    method: 'GET',
    path: '/api/ai/jobs/:id',
    summary: 'State and answer of an AI task',
    access: 'user',
    params: byId,
    response: aiJobSchema,
  },
});
export type Api = typeof api;

/** Widths the server keeps of every photo. */
export const mediaVariants = ['320', '960', '1920'] as const;
export const mediaVariantSchema = z.enum(mediaVariants);
export type MediaVariant = z.infer<typeof mediaVariantSchema>;

/** Result of `POST /api/media`, a multipart request with one part per photo, named by media id. */
export const uploadResponseSchema = z.object({
  results: z.array(z.object({ id: z.string(), ok: z.boolean(), code: z.string().nullable() })),
});
export type UploadResponse = z.infer<typeof uploadResponseSchema>;
