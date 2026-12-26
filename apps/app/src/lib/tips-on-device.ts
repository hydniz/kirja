import { readPreference, writePreference } from './preferences';

const KEY = 'tips';

let keys = (readPreference(KEY) ?? '').split(' ').filter(Boolean);
const listeners = new Set<() => void>();

/** The explanations read on this device. */
export const tipsOnDevice = {
  get: () => keys,
  set(next: string[]) {
    keys = next;
    writePreference(KEY, next.join(' '));
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
