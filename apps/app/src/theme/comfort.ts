import { displaySchema, type Display } from '@kirja/contracts';
import { readPreference, writePreference } from '@/lib/preferences';

const KEY = 'display';

/** Belongs to the device, not to the person: a phone and a tablet are read differently. */
export function readDisplay(): Display {
  try {
    return displaySchema.parse(JSON.parse(readPreference(KEY) ?? '{}'));
  } catch {
    return displaySchema.parse({});
  }
}

export const writeDisplay = (display: Display) => writePreference(KEY, JSON.stringify(display));
