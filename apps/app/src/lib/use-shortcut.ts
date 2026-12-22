import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { listenToKeys } from './keys';

/** A single key for people with a keyboard. Does nothing while they type or a dialog is open. */
export function useGlobalShortcut(key: string, run: () => void, isActive = true) {
  const action = useEffectEvent(run);
  useEffect(() => {
    if (!isActive) return;
    return listenToKeys((pressed) => {
      if (pressed !== key) return false;
      action();
      return true;
    });
  }, [key, isActive]);
}

/** The same, only while the screen it belongs to is in front. */
export function useShortcut(key: string, run: () => void) {
  useGlobalShortcut(key, run, useIsFocused());
}
