import { addressSchema, apiPermissions, type ApiKey, type ApiPermission } from '@kirja/contracts';
import { dayOf } from '@kirja/core';
import type { TFunction } from 'i18next';

/** Permissions by what they are about, in the order they are offered. */
export const accessGroups = [
  { name: 'recipes', permissions: ['recipes:read', 'photos:read', 'cookLog:read'] },
  {
    name: 'kitchen',
    permissions: ['plan:read', 'shopping:read', 'pantry:read', 'ingredients:read'],
  },
  { name: 'people', permissions: ['households:read', 'tasters:read', 'profile:read'] },
] as const satisfies readonly { name: string; permissions: readonly ApiPermission[] }[];

/** Permissions for which it matters which libraries the key may read. */
const ofLibraries: readonly ApiPermission[] = ['recipes:read', 'photos:read', 'cookLog:read'];
export const needsLibraries = (chosen: readonly ApiPermission[]) =>
  chosen.some((permission) => ofLibraries.includes(permission));

/** The part of a permission before its action, which the texts are filed under. */
type Subject = ApiPermission extends `${infer Name}:${string}` ? Name : never;
const subject = (permission: ApiPermission) => permission.replace(/:.*/, '') as Subject;
export const permissionTitle = (t: TFunction, permission: ApiPermission): string =>
  t(`apiKeys.access.${subject(permission)}.title`);
export const permissionDetail = (t: TFunction, permission: ApiPermission): string =>
  t(`apiKeys.access.${subject(permission)}.detail`);

/** Without those of a newer server, which this app has no words for. */
export const knownPermissions = (key: ApiKey): ApiPermission[] =>
  apiPermissions.filter((permission) => key.permissions.includes(permission));

/** What the form for a key holds. */
export interface KeyDraft {
  name: string;
  permissions: ApiPermission[];
  /** Null for all. */
  householdIds: string[] | null;
  libraryIds: string[] | null;
  /** Last day, null for never. */
  lastDay: string | null;
  /** One address per line. */
  addresses: string;
}

export const emptyDraft: KeyDraft = {
  name: '',
  permissions: [],
  householdIds: null,
  libraryIds: null,
  lastDay: null,
  addresses: '',
};

export const draftOf = (key: ApiKey): KeyDraft => ({
  name: key.name,
  permissions: knownPermissions(key),
  householdIds: key.householdIds,
  libraryIds: key.libraryIds,
  lastDay: key.expiresAt === null ? null : dayOf(key.expiresAt),
  addresses: key.allowedAddresses?.join('\n') ?? '',
});

export const addressesIn = (text: string): string[] => [
  ...new Set(text.split(/[\s,;]+/).filter(Boolean)),
];
export const wrongAddress = (text: string): string | undefined =>
  addressesIn(text).find((address) => !addressSchema.safeParse(address).success);

/** The end of a day where the person is. */
export function endOfDay(day: string): number {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, date, 23, 59, 59, 999).getTime();
}

export type KeyProblem = 'name' | 'access' | 'households' | 'libraries' | 'addresses';

/** What is missing before a key can be saved. */
export function problemsOf(draft: KeyDraft): KeyProblem[] {
  const problems: [KeyProblem, boolean][] = [
    ['name', draft.name.trim() === ''],
    ['access', draft.permissions.length === 0],
    ['households', draft.householdIds?.length === 0],
    ['libraries', draft.libraryIds?.length === 0],
    ['addresses', wrongAddress(draft.addresses) !== undefined],
  ];
  return problems.flatMap(([problem, isThere]) => (isThere ? [problem] : []));
}

export function bodyOf(draft: KeyDraft) {
  const addresses = addressesIn(draft.addresses);
  return {
    name: draft.name.trim(),
    permissions: draft.permissions,
    householdIds: draft.householdIds,
    libraryIds: draft.libraryIds,
    allowedAddresses: addresses.length > 0 ? addresses : null,
    expiresAt: draft.lastDay === null ? null : endOfDay(draft.lastDay),
  };
}
