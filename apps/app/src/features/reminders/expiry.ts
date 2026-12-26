import { useSyncExternalStore } from 'react';
import { readPreference, writePreference } from '@/lib/preferences';

/** Permission belongs to a device, so does the choice. Holds the time, or nothing when it is off. */
const KEY = 'expiryReminder';
export const USUAL_TIME = '08:00';

const listeners = new Set<() => void>();

export function useExpiryTime(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => readPreference(KEY) || null,
    () => null,
  );
}

export function setExpiryTime(time: string | null) {
  writePreference(KEY, time ?? '');
  for (const listener of listeners) listener();
}
