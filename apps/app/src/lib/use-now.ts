import { useCallback, useSyncExternalStore } from 'react';

/** The current time, rounded down to `step` milliseconds. Renders again with every step. */
export function useNow(step: number): number {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const timer = setInterval(onChange, Math.min(step, 60_000));
      return () => clearInterval(timer);
    },
    [step],
  );
  const read = () => Math.floor(Date.now() / step) * step;
  return useSyncExternalStore(subscribe, read, read);
}
