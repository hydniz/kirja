import {
  entities,
  entityByKey,
  type Entities,
  type EntityKey,
  type Field,
  type Row,
} from '@kirja/contracts';
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  type AnySQLiteColumn,
  type SQLiteColumn,
  type SQLiteTable,
} from 'drizzle-orm/sqlite-core';

/** Local copies of the synced tables, derived from the same model as the tables of the server. */

type EntityTable<K extends EntityKey> = SQLiteTable & {
  [F in keyof Row<Entities[K]>]: SQLiteColumn & { _: { data: Row<Entities[K]>[F] } };
};
export type EntityTables = { [K in EntityKey]: EntityTable<K> };
export type AnyEntityTable = SQLiteTable & Record<string, AnySQLiteColumn>;

const snakeCase = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

function column({ storage }: Field, name: string) {
  switch (storage) {
    case 'text':
      return text(name);
    case 'integer':
    case 'timestamp':
      return integer(name);
    case 'real':
      return real(name);
    case 'boolean':
      return integer(name, { mode: 'boolean' });
    case 'json':
      return text(name, { mode: 'json' });
  }
}

const built = Object.fromEntries(
  (Object.keys(entities) as EntityKey[]).map((key) => {
    const entity = entityByKey(key);
    const columns = Object.fromEntries(
      Object.entries(entity.fields).map(([name, field]) => {
        if (name === 'id') return [name, text('id').primaryKey()];
        const base = column(field, snakeCase(name));
        return [name, field.nullable ? base : base.notNull()];
      }),
    );
    const table = sqliteTable(entity.name, columns, (self) => {
      const own = self as unknown as Record<string, AnySQLiteColumn>;
      // Links are not enforced here, because rows can arrive before the ones they point to.
      return entity.indexes.map((fields) =>
        index(`${entity.name}_${fields.map(snakeCase).join('_')}`).on(
          ...(fields.map((name) => own[name]!) as [AnySQLiteColumn, ...AnySQLiteColumn[]]),
        ),
      );
    });
    return [key, table as unknown as AnyEntityTable];
  }),
) as Record<EntityKey, AnyEntityTable>;

export const tables = built as unknown as EntityTables;
export const tableFor = (key: EntityKey): AnyEntityTable => built[key];
