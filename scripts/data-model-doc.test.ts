import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { entities, rowSchema, syncFieldNames, type EntityKey } from '@kirja/contracts';

const doc = readFileSync(new URL('../docs/DATA_MODEL.md', import.meta.url), 'utf8');
const example = /## 5\. [^\n]*\n[\s\S]*?```json\n([\s\S]*?)\n```/.exec(doc);

/** The example in the documentation would quietly go stale otherwise. */
describe('the JSON example in docs/DATA_MODEL.md', () => {
  const rows = JSON.parse(example?.[1] ?? '{}') as Record<string, unknown[]>;

  test('is there', () => expect(Object.keys(rows).length).toBeGreaterThan(5));

  for (const [key, list] of Object.entries(rows)) {
    test(`${key} match the model`, () => {
      expect(key in entities).toBe(true);
      const omitted: Record<string, true> = {};
      for (const name of syncFieldNames) if (name !== 'id') omitted[name] = true;
      const schema = rowSchema(entities[key as EntityKey])
        .omit(omitted as Record<string, true> & Record<number, never>)
        .strict();
      for (const row of list) expect(() => schema.parse(row)).not.toThrow();
    });
  }
});
