import { useEffect, useEffectEvent, useState } from 'react';
import { useApp } from '@/features/session/AppProvider';
import type { Orm } from './database';

/**
 * Result of a local query, kept up to date. Undefined until the first result for `key` is there.
 * `key` has to contain every value the query depends on.
 */
export function useLive<T>(
  key: readonly (string | number | boolean | null | undefined)[],
  query: (orm: Orm) => Promise<T>,
): T | undefined {
  const { db } = useApp();
  const id = JSON.stringify(key);
  const [state, setState] = useState<{ id: string; value: T } | null>(null);
  const run = useEffectEvent((orm: Orm) => query(orm));
  useEffect(
    () =>
      db.watch(
        (orm) => run(orm),
        (value) => setState({ id, value }),
      ),
    [db, id],
  );
  return state?.id === id ? state.value : undefined;
}
