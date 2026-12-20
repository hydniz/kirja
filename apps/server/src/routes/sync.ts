import { api } from '@kirja/contracts';
import { pull } from '../sync/pull';
import { push } from '../sync/push';
import type { RouteDeps } from './deps';

export function syncRoutes({ handle, db, notifier }: RouteDeps) {
  handle(api.push, async ({ body, userId }) => {
    const results = await push(db, userId, body.mutations);
    if (results.some((result) => result.status === 'accepted')) notifier.notify();
    return { results, serverTime: Date.now() };
  });

  handle(api.pull, async ({ c, query, userId }) => {
    const deadline = Date.now() + query.wait * 1000;
    for (;;) {
      // Registered before looking, so that a write in between is not missed.
      const remaining = deadline - Date.now();
      const stop = new AbortController();
      const signal = AbortSignal.any([stop.signal, c.req.raw.signal]);
      const change = remaining > 0 ? notifier.wait(remaining, signal) : null;
      const result = await pull(db, userId, query);
      const isNews = result.changes.length > 0 || result.revoked.length > 0 || result.restart;
      if (isNews || !change || c.req.raw.signal.aborted) {
        stop.abort();
        return result;
      }
      await change;
    }
  });
}
