import { useSyncExternalStore } from 'react';
import { readPreference, writePreference } from '@/lib/preferences';

/** Permission belongs to a device, so does the choice. Holds the time, or nothing when it is off. */
const kinds = {
  expiry: { key: 'expiryReminder', usual: '08:00' },
  ahead: { key: 'aheadReminder', usual: '18:30' },
} as const;
export type ReminderKind = keyof typeof kinds;

const listeners = new Set<() => void>();

export function useReminderTime(kind: ReminderKind): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => readPreference(kinds[kind].key) || null,
    () => null,
  );
}

export function setReminderTime(kind: ReminderKind, time: string | null) {
  writePreference(kinds[kind].key, time ?? '');
  for (const listener of listeners) listener();
}

/** Turned on without choosing a time. */
export const turnOnReminder = (kind: ReminderKind) => setReminderTime(kind, kinds[kind].usual);
