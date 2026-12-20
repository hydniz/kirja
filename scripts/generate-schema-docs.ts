import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { entities, syncFieldNames, type Entity, type Field } from '@kirja/contracts';
import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import prettier from 'prettier';
import ts from 'typescript';
import * as schema from '../apps/server/src/db/schema';
import { root } from './lib';

/**
 * Writes docs/DATA_MODEL.generated.md. Synced tables are described by the model in
 * packages/contracts, tables that only the server has by the comments in its schema.
 */
const target = path.join(root, 'docs/DATA_MODEL.generated.md');
const schemaFile = path.join(root, 'apps/server/src/db/schema.ts');

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const row = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;
const table = (head: string[], rows: string[][]) =>
  [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
const anchor = (name: string) => `[${name}](#${name})`;

const merges = {
  append: 'written once, can only be deleted afterwards',
  row: 'the newest write replaces the row',
  field: 'the newest write wins for every field',
};

function columnsOf(drizzleTable: PgTable) {
  const config = getTableConfig(drizzleTable);
  const links = new Map(
    config.foreignKeys.flatMap((key) => {
      const { columns, foreignTable } = key.reference();
      const name = getTableConfig(foreignTable).name;
      return columns.map((column) => [column.name, name] as const);
    }),
  );
  return { ...config, links };
}

function describeEntity(key: string, entity: Entity): string {
  const { columns, indexes } = columnsOf(schema[key as keyof typeof schema] as unknown as PgTable);
  const names = Object.keys(entity.fields);
  const rows = names
    .filter((name) => !(syncFieldNames as string[]).includes(name))
    .map((name) => {
      const field = entity.fields[name] as Field;
      const column = columns[names.indexOf(name)]!;
      const values = field.values
        ? ` One of ${field.values.map((v) => `\`${v}\``).join(', ')}.`
        : '';
      const link = field.references ? ` Links to ${anchor(field.references)}.` : '';
      return [
        `\`${column.name}\``,
        column.getSQLType(),
        field.nullable ? 'yes' : '',
        `${field.description}.${values}${link}`,
      ];
    });
  return [
    `## ${entity.name}`,
    entity.description,
    [
      `- Access: ${entity.scope}${entity.serverManaged ? ', written by the server only' : ''}`,
      `- Merge: ${entity.merge}, ${merges[entity.merge]}`,
      `- Indexes: ${indexes.map((index) => `\`${index.config.name}\``).join(', ')}`,
    ].join('\n'),
    table(['Column', 'Type', 'Null', 'Description'], rows),
  ].join('\n\n');
}

/** Doc comments of a table and its columns, read from the source. */
function readComments(): Map<string, { text: string; columns: Map<string, string> }> {
  const source = ts.createSourceFile(
    schemaFile,
    readFileSync(schemaFile, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const textOf = (node: ts.Node) =>
    ts
      .getJSDocCommentsAndTags(node)
      .map((doc) => ts.getTextOfJSDocComment(doc.comment) ?? '')
      .join(' ');
  const result = new Map<string, { text: string; columns: Map<string, string> }>();
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const [declaration] = statement.declarationList.declarations;
    const call = declaration?.initializer;
    if (!call || !ts.isCallExpression(call) || call.expression.getText() !== 'pgTable') continue;
    const fields = call.arguments[1] as ts.ObjectLiteralExpression;
    result.set(declaration.name.getText(), {
      text: textOf(statement),
      columns: new Map(
        fields.properties.map((property) => [property.name!.getText(), textOf(property)]),
      ),
    });
  }
  return result;
}

function describeServerTable(
  drizzleTable: PgTable,
  comments: { text: string; columns: Map<string, string> },
): string {
  const { name, columns, links } = columnsOf(drizzleTable);
  const descriptions = [...comments.columns];
  return [
    `## ${name}`,
    comments.text,
    table(
      ['Column', 'Type', 'Null', 'Description'],
      columns.map((column, i) => {
        const link = links.get(column.name);
        const [key, text] = descriptions[i]!;
        if (!text) throw new Error(`${name}.${key} has no description`);
        return [
          `\`${column.name}\``,
          column.getSQLType(),
          column.notNull ? '' : 'yes',
          `${text}.${link ? ` Links to ${anchor(link)}.` : ''}`,
        ];
      }),
    ),
  ].join('\n\n');
}

const synced = Object.entries(entities) as unknown as [string, Entity][];
const comments = readComments();
const serverTables = [...comments].map(([key, comment]) => {
  const value = schema[key as keyof typeof schema];
  if (!is(value, PgTable)) throw new Error(`${key} is not a table`);
  return { table: value, comment };
});

const shared = Object.entries(synced[0]![1].fields).filter(([name]) =>
  (syncFieldNames as string[]).includes(name),
);
const content = [
  '# Data model reference',
  'Generated by `pnpm docs:schema` from `packages/contracts/src/model` and `apps/server/src/db/schema.ts`. Do not edit. Explanations are in [DATA_MODEL.md](DATA_MODEL.md).',
  '# Synced tables',
  'These tables exist on the server and on every device. The types are those of Postgres. SQLite stores numbers and booleans as `integer` or `real` and everything else as `text`.',
  'All of them have these columns:',
  table(
    ['Field', 'Null', 'Description'],
    shared.map(([name, field]) => [
      `\`${name}\``,
      field.nullable ? 'yes' : '',
      `${field.description}.`,
    ]),
  ),
  ...synced.map(([key, entity]) => describeEntity(key, entity)),
  '# Tables of the server',
  ...serverTables.map((entry) => describeServerTable(entry.table, entry.comment)),
].join('\n\n');

const formatted = await prettier.format(content, {
  ...(await prettier.resolveConfig(target)),
  filepath: target,
});
if (process.argv.includes('--check')) {
  const current = readFileSync(target, 'utf8');
  if (current !== formatted) {
    console.error('docs/DATA_MODEL.generated.md is out of date, run pnpm docs:schema');
    process.exit(1);
  }
  console.log('schema docs ok');
} else {
  writeFileSync(target, formatted);
}
