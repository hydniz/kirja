import type { Timer } from '@kirja/core';
import Constants from 'expo-constants';

/** Set by KIRJA_IOS_LIVE_ACTIVITIES when the app was built. Without it the module is not there. */
const isBuiltIn = Constants.expoConfig?.extra?.liveActivities === true;
const load = () => import('./live-activity');

/** One Live Activity per running timer, on the lock screen and in the Dynamic Island. */
export function showOngoing(timers: readonly Timer[]) {
  if (isBuiltIn) void load().then((activities) => activities.show(timers));
}

/** Calls back when someone adds minutes on the lock screen. Returns how to stop. */
export function listenToOngoing(run: (timerId: string, minutes: number) => void): () => void {
  if (!isBuiltIn) return () => undefined;
  const listening = load().then((activities) => activities.listen(run));
  return () => void listening.then((stop) => stop());
}
