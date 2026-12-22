import type { Timer } from '@kirja/core';

/** A countdown outside the app. The browser has none, the tab title counts there. */
export function showOngoing(_timers: readonly Timer[]) {}

/** Calls back when someone adds minutes on the lock screen. Returns how to stop. */
export function listenToOngoing(_run: (timerId: string, minutes: number) => void): () => void {
  return () => undefined;
}
