import { usePreventRemove } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

/** Keeps a page with unsaved changes open until someone decides about them. */
export function useLeaveGuard(isDirty: boolean) {
  const [isAllowed, setAllowed] = useState(false);
  const [attempt, setAttempt] = useState<(() => void) | null>(null);
  const next = useRef<(() => void) | null>(null);
  usePreventRemove(isDirty && !isAllowed, ({ repeat }) => setAttempt(() => repeat));

  // The guard is gone with the next render, only then the page can be left.
  const proceed = useEffectEvent(() => next.current?.());
  useEffect(() => {
    if (isAllowed) proceed();
  }, [isAllowed]);
  const leave = (go: () => void) => {
    next.current = go;
    setAllowed(true);
  };
  return {
    /** Leaves without asking. */
    leave,
    /** Someone tried to leave. */
    isAsking: attempt !== null,
    stay: () => setAttempt(null),
    discard: () => {
      setAttempt(null);
      if (attempt) leave(attempt);
    },
  };
}
