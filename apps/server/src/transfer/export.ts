import { Readable } from 'node:stream';
import {
  entityByKey,
  entityKeys,
  EXPORT_VERSION,
  mediaVariants,
  type EntityKey,
  type ExportData,
} from '@kirja/contracts';
import { and, eq, isNull } from 'drizzle-orm';
import { ZipFile } from 'yazl';
import type { Db } from '../db/database';
import { tableFor } from '../db/entity-tables';
import { mediaFiles } from '../db/schema';
import type { MediaStorage } from '../media/storage';
import { loadAccess, visibleRows } from '../policy';

type AnyRow = Record<string, unknown>;

/** What every server has of its own or what only matters for the moment. */
const leftOut: readonly EntityKey[] = ['menus', 'timers', 'cookDrafts', 'mealWishes'];

const keyByTable = new Map(entityKeys.map((key) => [entityByKey(key).name, key]));

/** Everything the user may see and somebody wrote here, without the collections of the server. */
export async function collectExport(db: Db, userId: string): Promise<ExportData> {
  return db.transaction(
    async (tx) => {
      const access = await loadAccess(tx, userId);
      const tables: Record<string, AnyRow[]> = {};
      const kept = new Map<EntityKey, Set<string>>();
      for (const key of entityKeys) {
        if (leftOut.includes(key)) continue;
        const table = tableFor(key);
        const rows = (await tx
          .select()
          .from(table)
          .where(and(isNull(table.deletedAt!), visibleRows(key, access)))) as AnyRow[];
        const own = rows.filter((row) => isOwn(key, row)).flatMap((row) => withParents(key, row));
        kept.set(key, new Set(own.map((row) => String(row.id))));
        tables[key] = own;
      }
      return {
        format: 'kirja-export',
        version: EXPORT_VERSION,
        exportedAt: Date.now(),
        userId,
        tables,
      };

      /** Parts of something deleted go with it, optional links to it are dropped. */
      function withParents(key: EntityKey, row: AnyRow): AnyRow[] {
        const next = { ...row };
        for (const [name, { references, nullable }] of Object.entries(entityByKey(key).fields)) {
          const parent = references && keyByTable.get(references);
          const id = row[name];
          if (!parent || id === null || kept.get(parent)?.has(String(id))) continue;
          if (parent === key) continue;
          // Built-in categories have the same ids on every server.
          if (parent === 'categories') continue;
          // Tables that come later, such as the cover of a recipe, are not known yet.
          if (!kept.has(parent)) continue;
          if (!nullable) return [];
          next[name] = null;
        }
        const { recipeId } = row;
        const isLost = key === 'media' && recipeId !== null;
        return isLost && !kept.get('recipes')!.has(String(recipeId)) ? [] : [next];
      }
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

function isOwn(key: EntityKey, row: AnyRow): boolean {
  if (key === 'libraries') return row.kind !== 'collection';
  if (key === 'categories') return row.householdId !== null;
  return true;
}

/** Photos are read one after the other while the file is being sent. */
export async function writeExport(
  { db, storage }: { db: Db; storage: MediaStorage },
  data: ExportData,
): Promise<Readable> {
  const zip = new ZipFile();
  const fail = (error: Error) => (zip.outputStream as Readable).destroy(error);
  zip.on('error', fail);
  zip.addBuffer(Buffer.from(JSON.stringify(data)), 'data.json');
  for (const row of data.tables.media ?? []) {
    const id = String(row.id);
    const [file] = await db.select().from(mediaFiles).where(eq(mediaFiles.mediaId, id));
    const largest = `${mediaVariants.at(-1)}.jpg`;
    const photo = file && (await storage.has(file.fileKey, largest));
    if (!photo) continue;
    zip.addReadStreamLazy(`media/${id}.jpg`, { compress: false }, (done) => {
      storage.get(file.fileKey, largest).then(
        // A photo that was deleted in the meantime must not break the whole file.
        (content) => done(null, Readable.from([Buffer.from(content ?? [])])),
        fail,
      );
    });
  }
  zip.end();
  return zip.outputStream as Readable;
}
