import { builtInCategories } from '@kirja/core';
import { isNull } from 'drizzle-orm';
import { createRow, updateRow } from '../sync/store';
import type { Db } from './database';
import { categories, syncState } from './schema';

/** Data every installation needs. Safe to run on each start. */
export async function prepareDatabase(db: Db): Promise<void> {
  await db.insert(syncState).values({ id: 1, rev: 0 }).onConflictDoNothing();
  await seedCategories(db);
}

/** Built-in categories have fixed ids. New or renamed ones reach the devices with the next sync. */
async function seedCategories(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        id: categories.id,
        facet: categories.facet,
        names: categories.names,
        sortOrder: categories.sortOrder,
      })
      .from(categories)
      .where(isNull(categories.householdId));
    const existing = new Map(rows.map((row) => [row.id, row]));
    for (const { id, key, facet, names, sortOrder } of builtInCategories) {
      const row = existing.get(id);
      if (!row) {
        await createRow(tx, 'categories', {
          id,
          key,
          facet,
          names,
          sortOrder,
          householdId: null,
          archivedAt: null,
        });
      } else if (
        row.facet !== facet ||
        row.sortOrder !== sortOrder ||
        row.names?.de !== names.de ||
        row.names?.en !== names.en
      ) {
        await updateRow(tx, 'categories', id, { facet, names, sortOrder });
      }
    }
  });
}
