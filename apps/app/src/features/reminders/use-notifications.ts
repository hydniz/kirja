import { useEffect, useState } from 'react';
import { askForNotifications, notificationState } from '@/features/timers/notify';

/** Whether this device may show reminders. Null until that is known. */
export function useNotifications() {
  const [state, setState] = useState<'granted' | 'denied' | 'open' | null>(null);
  useEffect(() => {
    let isGone = false;
    void notificationState().then((found) => {
      if (!isGone) setState(found);
    });
    return () => {
      isGone = true;
    };
  }, []);
  return {
    state,
    /** Only after a tap, browsers ignore the question otherwise. */
    ask: async () =>
      setState((await askForNotifications()) ? 'granted' : await notificationState()),
  };
}
