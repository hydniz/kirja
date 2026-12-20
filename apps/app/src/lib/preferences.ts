import Storage from 'expo-sqlite/kv-store';

/** Small device-local settings that must be readable before the first render. */
export function readPreference(key: string): string | null {
  return Storage.getItemSync(key);
}

export function writePreference(key: string, value: string): void {
  Storage.setItemSync(key, value);
}
