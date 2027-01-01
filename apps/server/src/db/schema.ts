import type { AiLimits, AiPrices, NightlyBackup } from '@kirja/contracts';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { entityTables } from './entity-tables';

const millis = (name: string) => bigint(name, { mode: 'number' });

/** Accounts. Deleted ones stay as an empty shell, because cook logs of households refer to them. */
export const users = pgTable(
  'users',
  {
    /** UUIDv7 */
    id: text('id').primaryKey(),
    /** Lower case, null for accounts without one and once the account is deleted */
    email: text('email'),
    /** Argon2id with its parameters, null for accounts without one and once the account is deleted */
    passwordHash: text('password_hash'),
    /** Name other members see, empty once the account is deleted */
    displayName: text('display_name').notNull(),
    /** May manage the users of this server */
    isAdmin: boolean('is_admin').notNull().default(false),
    /** Goes up when the user gains access to older rows, the next pull then starts over */
    syncEpoch: integer('sync_epoch').notNull().default(1),
    /** Milliseconds since 1970 */
    createdAt: millis('created_at').notNull(),
    /** Set while an admin has blocked the account */
    disabledAt: millis('disabled_at'),
  },
  (t) => [uniqueIndex('users_email').on(t.email)],
);

/** One row per signed-in device. The refresh token rotates within the row. */
export const authSessions = pgTable(
  'auth_sessions',
  {
    /** UUIDv7, part of the access token */
    id: text('id').primaryKey(),
    /** Who is signed in */
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 of the current refresh token */
    refreshHash: text('refresh_hash').notNull(),
    /** SHA-256 of the one before, to notice stolen tokens */
    previousHash: text('previous_hash'),
    /** When the current token was issued */
    rotatedAt: millis('rotated_at').notNull(),
    /** "native" or "web" */
    client: text('client').notNull(),
    /** Milliseconds since 1970 */
    createdAt: millis('created_at').notNull(),
    /** Last refresh */
    lastUsedAt: millis('last_used_at').notNull(),
    /** Moves forward with every refresh */
    expiresAt: millis('expires_at').notNull(),
    /** Set when it was ended from another device */
    endedAt: millis('ended_at'),
    /** The device has to remove its data when it asks again */
    forget: boolean('forget').notNull().default(false),
  },
  (t) => [
    index('auth_sessions_user').on(t.userId),
    index('auth_sessions_refresh').on(t.refreshHash),
    index('auth_sessions_previous').on(t.previousHash),
  ],
);

/** Invites to the server or to a household. */
export const invites = pgTable(
  'invites',
  {
    /** UUIDv7 */
    id: text('id').primaryKey(),
    /** SHA-256 of the code */
    codeHash: text('code_hash').notNull(),
    /** Household to join, null lets the new user start an own one */
    householdId: text('household_id').references(() => entityTables.households.id),
    /** Who created it */
    createdByUserId: text('created_by_user_id')
      .notNull()
      .references(() => users.id),
    /** How often it can be used */
    maxUses: integer('max_uses').notNull(),
    /** How often it was used */
    uses: integer('uses').notNull().default(0),
    /** Milliseconds since 1970 */
    createdAt: millis('created_at').notNull(),
    /** After this it no longer works */
    expiresAt: millis('expires_at').notNull(),
    /** Set when it was withdrawn */
    revokedAt: millis('revoked_at'),
  },
  (t) => [uniqueIndex('invites_code').on(t.codeHash)],
);

/** Links to choose a new password, one per person. Kirja sends no mail, admins hand them over. */
export const passwordLinks = pgTable(
  'password_links',
  {
    /** Who gets the new password */
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id),
    /** SHA-256 of the code */
    codeHash: text('code_hash').notNull(),
    /** After this it no longer works */
    expiresAt: millis('expires_at').notNull(),
  },
  (t) => [uniqueIndex('password_links_code').on(t.codeHash)],
);

/** Accounts a household owner set up for someone else, who signs in with a code instead of typing. */
export const helpedAccounts = pgTable(
  'helped_accounts',
  {
    /** Whose account it is */
    userId: text('user_id')
      .primaryKey()
      .references(() => users.id),
    /** Who set it up and may make another code */
    helperId: text('helper_id')
      .notNull()
      .references(() => users.id),
    /** How Kirja looks on the device that uses the code */
    display: jsonb('display').notNull(),
    /** SHA-256 of the code, null once it was used */
    codeHash: text('code_hash'),
    /** After this it no longer works */
    expiresAt: millis('expires_at'),
  },
  (t) => [uniqueIndex('helped_accounts_code').on(t.codeHash)],
);

/** Public pages of recipes. Whoever has the address can read one, until the row is gone. */
export const shareLinks = pgTable(
  'share_links',
  {
    /** UUIDv7 */
    id: text('id').primaryKey(),
    /** Random part of the address, readable because the app shows the link again */
    token: text('token').notNull(),
    /** The recipe */
    recipeId: text('recipe_id').notNull(),
    /** The variant that is shown, in its best version */
    variantId: text('variant_id').notNull(),
    /** Who created it, the link ends when this person may no longer edit the recipe */
    createdByUserId: text('created_by_user_id')
      .notNull()
      .references(() => users.id),
    /** Milliseconds since 1970 */
    createdAt: millis('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('share_links_token').on(t.token),
    uniqueIndex('share_links_variant').on(t.variantId),
    index('share_links_recipe').on(t.recipeId),
  ],
);

/** Keys people made for the public API. The keys themselves are not stored, only their hash. */
export const apiKeys = pgTable(
  'api_keys',
  {
    /** UUIDv7 */
    id: text('id').primaryKey(),
    /** Who made it. The key never reads more than this person sees */
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    /** What it is for, in the words of the person */
    name: text('name').notNull(),
    /** SHA-256 of the key */
    keyHash: text('key_hash').notNull(),
    /** Last characters of the key, to tell keys apart */
    hint: text('hint').notNull(),
    /** What it may do, for example `recipes:read` */
    permissions: jsonb('permissions').$type<string[]>().notNull(),
    /** Households it is limited to, null for all */
    householdIds: jsonb('household_ids').$type<string[]>(),
    /** Libraries it is limited to, null for all */
    libraryIds: jsonb('library_ids').$type<string[]>(),
    /** Addresses and ranges requests may come from, null for everywhere */
    allowedAddresses: jsonb('allowed_addresses').$type<string[]>(),
    /** When it stops working, null for never */
    expiresAt: millis('expires_at'),
    /** The person switched it off for now */
    isPaused: boolean('is_paused').notNull().default(false),
    /** Milliseconds since 1970 */
    createdAt: millis('created_at').notNull(),
    /** Last request, accurate to a minute */
    lastUsedAt: millis('last_used_at'),
  },
  (t) => [uniqueIndex('api_keys_hash').on(t.keyHash), index('api_keys_user').on(t.userId)],
);

export const calendarLinks = pgTable(
  'calendar_links',
  {
    /** Random part of the address, readable because the app shows the link again */
    token: text('token').primaryKey(),
    /** Who created it, the link ends when this person leaves the household */
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    /** The household whose plan it shows */
    householdId: text('household_id').notNull(),
    /** Language of the names in the calendar */
    language: text('language').notNull(),
    /** Milliseconds since 1970 */
    createdAt: millis('created_at').notNull(),
  },
  (t) => [uniqueIndex('calendar_links_owner').on(t.userId, t.householdId)],
);

/** Which stored file belongs to a media row. Copied recipes share the file. */
export const mediaFiles = pgTable(
  'media_files',
  {
    /** Id of the media row */
    mediaId: text('media_id').primaryKey(),
    /** Random folder name in the storage */
    fileKey: text('file_key').notNull(),
  },
  (t) => [index('media_files_key').on(t.fileKey)],
);

/** Which recipe each collection file became, so that a changed file adds a version. */
export const collectionFiles = pgTable(
  'collection_files',
  {
    /** Key from collection.yaml */
    collectionKey: text('collection_key').notNull(),
    /** File name without .yaml */
    slug: text('slug').notNull(),
    /** SHA-256 of the file, null once the file is gone and the recipe archived */
    hash: text('hash'),
    /** SHA-256 over the names and bytes of its images */
    imageHash: text('image_hash').notNull(),
    /** The recipe */
    recipeId: text('recipe_id').notNull(),
    /** Variant id in the file to the id of the variant row */
    variantIds: jsonb('variant_ids').$type<Record<string, string>>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.collectionKey, t.slug] })],
);

/** Access a user lost. Devices remove the rows when they pull this. */
export const revocations = pgTable(
  'revocations',
  {
    /** Revision within the same order as all synced rows */
    serverRev: millis('server_rev').primaryKey(),
    /** Who lost access */
    userId: text('user_id').notNull(),
    /** "household", "library" or "recipe" */
    scope: text('scope', { enum: ['household', 'library', 'recipe'] }).notNull(),
    /** Id of that household, library or recipe */
    scopeId: text('scope_id').notNull(),
  },
  (t) => [index('revocations_user').on(t.userId, t.serverRev)],
);

/**
 * The revision counter, a single row. Updating it locks the row until the end of the transaction,
 * so revisions become visible in order and a pull can never skip one.
 */
export const syncState = pgTable(
  'sync_state',
  {
    /** Always 1 */
    id: integer('id').primaryKey(),
    /** Highest revision given out */
    rev: millis('rev').notNull(),
  },
  (t) => [check('sync_state_single_row', sql`${t.id} = 1`)],
);

/** What admins changed about the server in the app, a single row. Empty fields: see the environment. */
export const serverSettings = pgTable(
  'server_settings',
  {
    /** Always 1 */
    id: integer('id').primaryKey(),
    /** Name shown when an app connects, instead of SERVER_NAME */
    name: text('name'),
    /** Who may register, instead of REGISTRATION_MODE */
    registration: text('registration', { enum: ['invite', 'open', 'closed'] }),
    /** Whether GitHub may be asked for new releases */
    checkUpdates: boolean('check_updates').notNull().default(false),
    /** Written by kirja.sh after a backup */
    lastBackupAt: millis('last_backup_at'),
    /** What the last backup of the night reported, written by kirja.sh */
    nightly: jsonb('nightly').$type<Partial<NightlyBackup>>(),
    /** Newest month whose report an admin has read */
    reportSeen: text('report_seen'),
    /** What admins were told and that still holds, so that nothing is told twice */
    told: jsonb('told').$type<{ alarms: string[]; month: string | null }>(),
    /** What a million tokens cost by model, entered by an admin */
    aiPrices: jsonb('ai_prices').$type<AiPrices>(),
    /** How much AI may be used in a month */
    aiLimits: jsonb('ai_limits').$type<AiLimits>(),
  },
  (t) => [check('server_settings_single_row', sql`${t.id} = 1`)],
);

/** Numbers for the report of a month. Rows are removed after 13 months. */
export const serverMonths = pgTable(
  'server_months',
  {
    /** Calendar month in UTC */
    month: text('month').notNull(),
    /** Kind of problem, "backup", "backup_failed" or "free_bytes" */
    kind: text('kind').notNull(),
    /** How often it happened, for "free_bytes" the last value */
    value: bigint('value', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.month, t.kind] })],
);

/**
 * Tokens of the AI model, added up for a day, person, task and model. Holds nothing of what was
 * asked. Rows are removed after 13 months.
 */
export const aiUsage = pgTable(
  'ai_usage',
  {
    /** Date in UTC */
    day: text('day').notNull(),
    /** Who started the tasks, empty for deleted accounts */
    userId: text('user_id').notNull(),
    /** Name of the task, or "test" for the test on the server page */
    task: text('task').notNull(),
    /** Model that was asked */
    model: text('model').notNull(),
    /** Answers of the model, also the ones that could not be used */
    requests: integer('requests').notNull(),
    /** Answers without a number of tokens from the provider, counted by their length */
    estimated: integer('estimated').notNull(),
    /** Tokens the model read */
    inputTokens: bigint('input_tokens', { mode: 'number' }).notNull(),
    /** Tokens the model wrote, thoughts included */
    outputTokens: bigint('output_tokens', { mode: 'number' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.userId, t.task, t.model] })],
);

/**
 * Tasks for the AI model. Rows are claimed with SKIP LOCKED, so several server processes can
 * share the queue. Finished rows are removed after a week.
 */
export const aiJobs = pgTable(
  'ai_jobs',
  {
    /** UUIDv7 */
    id: text('id').primaryKey(),
    /** Who started it, the only one who may read it */
    userId: text('user_id').notNull(),
    /** Name of the task, see aiTasks in the contracts */
    task: text('task').notNull(),
    /** queued, running, done or failed */
    status: text('status', { enum: ['queued', 'running', 'done', 'failed'] }).notNull(),
    /** What the client sent */
    input: jsonb('input').notNull(),
    /** The checked answer */
    result: jsonb('result'),
    /** Error code when it failed */
    error: text('error'),
    /** Same task with the same input, for answers that can be reused */
    cacheKey: text('cache_key'),
    /** Whether it counts against the daily limit of the user */
    counted: boolean('counted').notNull(),
    /** Model that answered, null when no model was needed */
    model: text('model'),
    /** Milliseconds since 1970 */
    createdAt: millis('created_at').notNull(),
    /** When a worker took it, to find jobs of a worker that stopped */
    startedAt: millis('started_at'),
    /** When the answer or the error arrived */
    finishedAt: millis('finished_at'),
  },
  (t) => [
    index('ai_jobs_queue').on(t.status, t.createdAt),
    index('ai_jobs_user').on(t.userId, t.createdAt),
    index('ai_jobs_cache').on(t.cacheKey),
  ],
);

// drizzle-kit only sees tables that are exported by name.
export const {
  households,
  householdMembers,
  libraries,
  userSettings,
  tasters,
  categories,
  recipes,
  recipeVariants,
  recipeVersions,
  recipeTranslations,
  variantTranslations,
  recipeCategories,
  versionNutrition,
  media,
  recipeMedia,
  ingredients,
  cookSessions,
  tasterFeedback,
  sessionMedia,
  timers,
  bookmarks,
  cookDrafts,
  menus,
  mealPlanEntries,
  mealWishes,
  shoppingLists,
  shoppingItems,
  pantryItems,
  stores,
} = entityTables;
