import {
  entities,
  entityByKey,
  type Entities,
  type EntityKey,
  type Field,
  type Row,
} from '@kirja/contracts';
import { getTableColumns, type SQL } from 'drizzle-orm';
import {
  bigint,
  boolean,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  type AnyPgColumn,
  type PgColumn,
  type PgTable,
} from 'drizzle-orm/pg-core';

/** The synced tables, derived from the model in packages/contracts so that both always match. */

type EntityTable<K extends EntityKey> = PgTable & {
  [F in keyof Row<Entities[K]>]: PgColumn & { _: { data: Row<Entities[K]>[F] } };
};
export type EntityTables = { [K in EntityKey]: EntityTable<K> };
export type AnyEntityTable = PgTable & Record<string, AnyPgColumn>;

export const snakeCase = (name: string) =>
  name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

function column({ storage }: Field, name: string) {
  switch (storage) {
    case 'text':
      return text(name);
    case 'integer':
      return integer(name);
    case 'real':
      return doublePrecision(name);
    case 'boolean':
      return boolean(name);
    case 'timestamp':
      return bigint(name, { mode: 'number' });
    case 'json':
      return jsonb(name);
  }
}

const built: Record<string, AnyEntityTable> = {};
const byTableName: Record<string, AnyEntityTable> = {};

for (const key of Object.keys(entities) as EntityKey[]) {
  const entity = entityByKey(key);
  const columns = Object.fromEntries(
    Object.entries(entity.fields).map(([name, field]) => {
      if (name === 'id') return [name, text('id').primaryKey()];
      if (name === 'serverRev') return [name, bigint('server_rev', { mode: 'number' }).notNull()];
      const base = column(field, snakeCase(name));
      return [name, field.nullable ? base : base.notNull()];
    }),
  );
  const table = pgTable(entity.name, columns, (self) => {
    const own = self as unknown as Record<string, AnyPgColumn>;
    const constraints = [
      index(`${entity.name}_server_rev`).on(own.serverRev!),
      ...entity.indexes.map((fields) =>
        index(`${entity.name}_${fields.map(snakeCase).join('_')}`).on(
          ...(fields.map((name) => own[name]!) as [AnyPgColumn, ...AnyPgColumn[]]),
        ),
      ),
    ];
    // Only required links are enforced. Optional ones may point to rows that arrive later.
    const links = Object.entries(entity.fields).filter(
      ([, field]) => field.references && !field.nullable && byTableName[field.references],
    );
    return [
      ...constraints,
      ...links.map(([name, field]) =>
        foreignKey({
          name: `${entity.name}_${snakeCase(name)}_fk`,
          columns: [own[name]!],
          foreignColumns: [byTableName[field.references!]!.id!],
        }),
      ),
    ];
  }) as unknown as AnyEntityTable;
  built[key] = table;
  byTableName[entity.name] = table;
}

export const entityTables = built as unknown as EntityTables;
export const tableFor = (key: EntityKey): AnyEntityTable => built[key]!;
export const columnsOf = (table: PgTable) => getTableColumns(table) as Record<string, AnyPgColumn>;
export type Condition = SQL | undefined;
