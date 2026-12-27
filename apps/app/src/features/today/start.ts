import { useSyncExternalStore } from 'react';
import { useSimpleView } from '@/theme/theme';

let hasStarted = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * With the simple view the app opens on today, once. After that the recipes are the recipes, also
 * for the page that is still there behind today.
 */
export function useStartsToday(): boolean {
  const isDone = useSyncExternalStore(
    subscribe,
    () => hasStarted,
    () => hasStarted,
  );
  return useSimpleView() && !isDone;
}

export function markStarted() {
  hasStarted = true;
  for (const listener of listeners) listener();
}
