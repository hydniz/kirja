import { z } from 'zod';
import type { DocText, PublicEndpoint } from './endpoints';

/** One line of the reference: a parameter or a field of an answer. */
export interface DocField {
  /** Nested fields carry their parents, for example `members[].name`. */
  name: string;
  type: string;
  isNullable: boolean;
  isRequired: boolean;
  preset: string | null;
  /** Allowed values, empty for everything else. */
  values: string[];
  text: DocText;
}

interface Json {
  type?: string | string[];
  format?: string;
  description?: string;
  de?: unknown;
  enum?: (string | null)[];
  const?: string;
  default?: unknown;
  anyOf?: Json[];
  oneOf?: Json[];
  items?: Json;
  properties?: Record<string, Json>;
  required?: string[];
}

/** JSON Schema with the texts of both languages, the German one as `de`. */
export const jsonSchema = (schema: z.ZodType, io: 'input' | 'output'): Json => {
  const { $schema: _dialect, ...json } = z.toJSONSchema(schema, {
    io,
    unrepresentable: 'any',
    override: ({ jsonSchema: part }) => {
      // The format says the same and is readable.
      if (part.format) delete part.pattern;
      if (part.maximum === Number.MAX_SAFE_INTEGER) delete part.maximum;
      if (part.minimum === Number.MIN_SAFE_INTEGER) delete part.minimum;
    },
  });
  return json as Json;
};

const formats: Record<string, string> = { uuid: 'uuid', 'date-time': 'datetime', date: 'date' };

function typeOf(part: Json): { type: string; values: string[]; inner: Json; isNullable: boolean } {
  const options = part.anyOf ?? part.oneOf ?? [];
  const isNullable = options.some((option) => option.type === 'null');
  const [only, ...others] = options.filter((option) => option.type !== 'null');
  if (only && others.length === 0) return { ...typeOf(only), isNullable };
  if (only) {
    const types = [only, ...others].map((option) => option.const ?? typeOf(option).type);
    return { type: [...new Set(types)].join(', '), values: [], inner: {}, isNullable };
  }
  if (part.type === 'array') {
    const { type, values, inner } = typeOf(part.items ?? {});
    return { type: `${type}[]`, values, inner, isNullable: false };
  }
  const names = [part.type ?? 'any'].flat();
  const type = (part.format && formats[part.format]) ?? names.find((name) => name !== 'null')!;
  const values = (part.enum ?? []).filter((value): value is string => value !== null);
  return { type, values, inner: part, isNullable: names.includes('null') };
}

function fieldsOf(schema: Json, prefix: string): DocField[] {
  return Object.entries(schema.properties ?? {}).flatMap(([key, part]) => {
    const { type, values, inner, isNullable } = typeOf(part);
    const name = prefix + key;
    const own: DocField = {
      name,
      type,
      isNullable,
      isRequired: schema.required?.includes(key) ?? false,
      preset: part.default === undefined ? null : String(part.default),
      values,
      text: { en: part.description ?? '', de: typeof part.de === 'string' ? part.de : '' },
    };
    return [own, ...fieldsOf(inner, `${name}${type.endsWith('[]') ? '[]' : ''}.`)];
  });
}

export const parameterFields = (schema: z.ZodType): DocField[] =>
  fieldsOf(jsonSchema(schema, 'input'), '');

/** Fields of one entry, without the frame around it that all answers share. */
export function answerFields({ response }: PublicEndpoint): DocField[] {
  const data = response && jsonSchema(response, 'output').properties?.data;
  return data ? fieldsOf(data.items ?? data, '') : [];
}

/** The example call of an endpoint, `{base}` stands for the address of the server. */
export function exampleCall({ path, exampleId, exampleQuery, response }: PublicEndpoint): string {
  const address = `{base}${path.replace(':id', exampleId ?? '')}`;
  const full = exampleQuery ? `"${address}?${exampleQuery}"` : address;
  const file = response ? '' : ' -o photo.jpg';
  return `curl -H "Authorization: Bearer $KIRJA_KEY"${file} ${full}`;
}
