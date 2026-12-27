import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useApp } from './AppProvider';

const EVERY_MS = 5000;

/** Syncs every few seconds, for pages where two people or devices work at the same time. */
export function useCloseSync(): void {
  const { sync } = useApp();
  useFocusEffect(
    useCallback(() => {
      sync.request(0);
      const timer = setInterval(() => sync.request(0), EVERY_MS);
      return () => clearInterval(timer);
    }, [sync]),
  );
}
