import { useEffect, useEffectEvent } from 'react';
import { isWeb } from './platform';

/** A single key for people with a keyboard. Does nothing while they type or a dialog is open. */
export function useShortcut(key: string, run: () => void) {
  const action = useEffectEvent(run);
  useEffect(() => {
    if (!isWeb) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== key || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, [contenteditable]')) return;
      if (document.querySelector('[role=dialog]')) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [key]);
}
