import { useSyncExternalStore } from 'react';
import { useChangeSettings, useSettings } from '@/features/settings/use-settings';
import { tipsOnDevice } from '@/lib/tips-on-device';

/** Stands in the same list when someone wants no explanations at all. */
const OFF = 'off';

/**
 * The explanations someone has read. They follow the person to other devices. A copy stays on the
 * device, because a server older than the app would not keep them.
 */
export function useTips() {
  const settings = useSettings();
  const change = useChangeSettings();
  const local = useSyncExternalStore(tipsOnDevice.subscribe, tipsOnDevice.get, tipsOnDevice.get);
  const all = new Set([...local, ...(settings?.seenTips ?? [])]);
  const save = (keys: Iterable<string>) => {
    const next = [...new Set(keys)];
    tipsOnDevice.set(next);
    void change({ seenTips: next });
  };
  return {
    /** Undefined until the settings are there. */
    seen: settings ? all : undefined,
    isOff: all.has(OFF),
    setOff: (off: boolean) => save(off ? [...all, OFF] : [...all].filter((key) => key !== OFF)),
    markSeen: (keys: readonly string[]) => save([...all, ...keys]),
    /** Shows the explanations of one page again, or of all of them. */
    showAgain: (page?: string) =>
      save(page ? [...all].filter((key) => key !== OFF && !key.startsWith(`${page}.`)) : []),
  };
}
