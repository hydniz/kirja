import { apiPermissions } from '@kirja/contracts';
import { permissionTexts } from '@kirja/contracts/public-api';
import { expect, test } from 'vitest';
import de from '@/i18n/de.json';
import en from '@/i18n/en.json';
import { accessGroups, addressesIn, bodyOf, emptyDraft, problemsOf, wrongAddress } from './access';

test('every permission is offered once', () => {
  const offered = accessGroups.flatMap(({ permissions }) => [...permissions]);
  expect(offered.toSorted()).toEqual([...apiPermissions].toSorted());
});

test('the app and the documentation call permissions the same', () => {
  const shown = (texts: typeof de) =>
    Object.fromEntries(
      Object.entries(texts.apiKeys.access).map(([name, { title, detail }]) => [
        `${name}:read`,
        { title, detail },
      ]),
    );
  const documented = (language: 'de' | 'en') =>
    Object.fromEntries(
      Object.entries(permissionTexts).map(([name, { title, text }]) => [
        name,
        { title: title[language], detail: text[language] },
      ]),
    );
  expect(shown(de)).toEqual(documented('de'));
  expect(shown(en)).toEqual(documented('en'));
});

test('addresses can be separated by lines, spaces and commas', () => {
  const text = '192.168.1.20, 10.0.0.0/8\n\n2001:db8::1 192.168.1.20';
  expect(addressesIn(text)).toEqual(['192.168.1.20', '10.0.0.0/8', '2001:db8::1']);
  expect(wrongAddress(text)).toBeUndefined();
  expect(wrongAddress('10.0.0.1 home')).toBe('home');
});

test('a key needs a name and something to read', () => {
  expect(problemsOf(emptyDraft)).toEqual(['name', 'access']);
  const draft = { ...emptyDraft, name: ' Display ', permissions: ['plan:read' as const] };
  expect(problemsOf({ ...draft, householdIds: [] })).toEqual(['households']);
  expect(problemsOf(draft)).toEqual([]);
  expect(bodyOf({ ...draft, lastDay: '2027-03-31' })).toEqual({
    name: 'Display',
    permissions: ['plan:read'],
    householdIds: null,
    libraryIds: null,
    allowedAddresses: null,
    expiresAt: new Date(2027, 2, 31, 23, 59, 59, 999).getTime(),
  });
});
