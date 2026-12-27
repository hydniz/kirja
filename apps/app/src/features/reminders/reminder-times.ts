import { useSyncExternalStore } from 'react';
import { readPreference, writePreference } from '@/lib/preferences';

/** Permission belongs to a device, so does the choice. Holds the time, or an empty text when off. */
const kinds = {
  expiry: { key: 'expiryReminder', usual: '08:00', isOnAtFirst: false },
  ahead: { key: 'aheadReminder', usual: '18:30', isOnAtFirst: true },
} as const;
export type ReminderKind = keyof typeof kinds;

function timeOf(kind: ReminderKind): string | null {
  const { key, usual, isOnAtFirst } = kinds[kind];
  const stored = readPreference(key);
  if (stored === null) return isOnAtFirst ? usual : null;
  return stored || null;
}

const listeners = new Set<() => void>();

export function useReminderTime(kind: ReminderKind): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => timeOf(kind),
    () => null,
  );
}

export function setReminderTime(kind: ReminderKind, time: string | null) {
  writePreference(kinds[kind].key, time ?? '');
  for (const listener of listeners) listener();
}

/** Turned on without choosing a time. */
export const turnOnReminder = (kind: ReminderKind) => setReminderTime(kind, kinds[kind].usual);
