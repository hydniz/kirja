export function readPreference(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Storage can be blocked by the browser; defaults are fine then.
    return null;
  }
}

export function writePreference(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // See above: the choice then lasts for this visit only.
  }
}

export function clearPreferences(keep: readonly string[]): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (!keep.includes(key)) window.localStorage.removeItem(key);
    }
  } catch {
    // Nothing was stored then.
  }
}
