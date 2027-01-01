import { expect, test } from 'vitest';
import { apiPermissions } from '../api-keys';
import {
  answerFields,
  parameterFields,
  permissionTexts,
  publicApi,
  publicSections,
  type PublicEndpoint,
} from './index';

const endpoints = Object.entries(publicApi) as [string, PublicEndpoint][];

test.each(endpoints)('%s has an example that is exactly what it describes', (_, endpoint) => {
  if (!endpoint.response) return;
  expect(endpoint.response.parse(endpoint.example)).toEqual(endpoint.example);
});

test.each(endpoints)('%s is explained in both languages', (_, endpoint) => {
  const fields = [endpoint.params, endpoint.query]
    .flatMap((schema) => (schema ? parameterFields(schema) : []))
    .concat(answerFields(endpoint));
  for (const { name, text } of fields) {
    expect([name, text.en !== '', text.de !== '']).toEqual([name, true, true]);
  }
});

test('every permission opens something and every section has an address', () => {
  const used = new Set(endpoints.map(([, { permission }]) => permission));
  for (const permission of apiPermissions) expect(used).toContain(permission);
  expect(Object.keys(permissionTexts)).toEqual([...apiPermissions]);
  const sections = new Set(endpoints.map(([, { section }]) => section));
  expect(publicSections.every((section) => sections.has(section))).toBe(true);
});
