import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { tables } from './tables';

/** Rows with changes the server has not confirmed yet. One entry per row. */
export const outbox = sqliteTable(
  'outbox',
  {
    /** Order of the first unconfirmed change */
    seq: integer('seq').primaryKey({ autoIncrement: true }),
    /** Key of the entity */
    entity: text('entity').notNull(),
    /** Id of the row */
    rowId: text('row_id').notNull(),
    /** Clock of the last change, the entry is only removed if nothing newer was written since */
    hlc: text('hlc').notNull(),
  },
  (t) => [uniqueIndex('outbox_row').on(t.entity, t.rowId)],
);

/** Changes the server refused. Kept so that nothing is lost without a trace. */
export const rejectedChanges = sqliteTable('rejected_changes', {
  /** Order of arrival */
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** Key of the entity */
  entity: text('entity').notNull(),
  /** The row as this device had it */
  row: text('row', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
  /** Error code of the server */
  code: text('code').notNull(),
  /** Milliseconds since 1970 */
  rejectedAt: integer('rejected_at').notNull(),
});

/** Photos that were taken or chosen on this device. */
export const localMedia = sqliteTable(
  'local_media',
  {
    /** Id of the media row */
    mediaId: text('media_id').primaryKey(),
    /** Where this device keeps the file */
    uri: text('uri').notNull(),
    /** "pending", "done" or "failed" */
    state: text('state', { enum: ['pending', 'done', 'failed'] }).notNull(),
    /** Why it failed for good */
    code: text('code'),
  },
  (t) => [index('local_media_state').on(t.state)],
);

/** Single values such as the sync cursor. */
export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value', { mode: 'json' }).$type<unknown>(),
});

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
} = tables;
