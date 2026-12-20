import { z } from 'zod';

/** How a value is stored. Both databases map these to their own column types. */
export type Storage = 'text' | 'integer' | 'real' | 'boolean' | 'timestamp' | 'json';

export interface Field<T = unknown, N extends boolean = boolean> {
  readonly storage: Storage;
  readonly schema: z.ZodType<T>;
  readonly nullable: N;
  readonly description: string;
  /** Table the value points to. */
  readonly references?: string;
  /** Allowed values, for the documentation. */
  readonly values?: readonly string[];
}

export type FieldValue<F> =
  F extends Field<infer T, infer N> ? (N extends true ? T | null : T) : never;

const field = <T>(
  storage: Storage,
  schema: z.ZodType<T>,
  description: string,
  extra: { references?: string; values?: readonly string[] } = {},
): Field<T, false> => ({ storage, schema, description, nullable: false, ...extra });

/** Upper limit for free text, so that a single row cannot grow without bounds. */
const LONG_TEXT = 20_000;

export const f = {
  id: (description: string, references?: string) =>
    field('text', z.uuid(), description, references ? { references } : {}),
  text: (description: string, max = 300) => field('text', z.string().max(max), description),
  name: (description: string) => field('text', z.string().trim().min(1).max(200), description),
  longText: (description: string) => field('text', z.string().max(LONG_TEXT), description),
  integer: (description: string) => field('integer', z.number().int(), description),
  real: (description: string) => field('real', z.number(), description),
  boolean: (description: string) => field('boolean', z.boolean(), description),
  timestamp: (description: string) =>
    field('timestamp', z.number().int().nonnegative(), description),
  date: (description: string) => field('text', z.iso.date(), description),
  oneOf: <const V extends readonly [string, ...string[]]>(values: V, description: string) =>
    field<V[number]>('text', z.enum(values) as unknown as z.ZodType<V[number]>, description, {
      values,
    }),
  json: <T>(schema: z.ZodType<T>, description: string) => field<T>('json', schema, description),
  nullable: <T>(inner: Field<T, false>): Field<T, true> => ({ ...inner, nullable: true }),
};
