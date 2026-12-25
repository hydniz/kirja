import type { AiResult } from '@kirja/contracts';
import { useEffect, useSyncExternalStore } from 'react';
import { useJobQueue, type QueuedJob } from '@/features/ai/use-job-queue';
import type { Page } from '@/features/imports/store';
import { removeScanPhotos } from '@/features/pantry/store';
import { useApp, useUser } from '@/features/session/AppProvider';
import { listStore } from '@/lib/list-store';
import { platform } from '@/lib/platform';

const FORGET_AFTER_MS = 24 * 60 * 60 * 1000;

/** Photos of one food being read. Kept until the answer was saved, also when the sheet closes. */
interface PendingFood extends QueuedJob {
  createdAt: number;
  name: string;
  pages: Page[];
  result: AiResult<'food_photo'> | null;
}

/** Reads what the package of a food says. */
export function useFoodPhotos(name: string) {
  const { db, sync } = useApp();
  const store = listStore<PendingFood>(`food-photos:${useUser().id}`);
  const items = useSyncExternalStore(store.subscribe, store.list, store.list);
  const pending = items.find((item) => item.name === name) ?? null;

  function forget({ id, pages }: PendingFood) {
    store.remove(id);
    // The photos were only taken to be read.
    void removeScanPhotos(
      db,
      pages.map((page) => page.mediaId),
    );
  }

  useEffect(() => {
    for (const item of store.list()) {
      if (Date.now() - item.createdAt > FORGET_AFTER_MS) forget(item);
    }
    // Once per opened sheet is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useJobQueue({
    store,
    photosOf: (item) => item.pages.map((page) => page.mediaId),
    requestOf: (item) => ({
      task: 'food_photo',
      input: { pages: item.pages, name: item.name.slice(0, 200) },
    }),
    onAnswer: (item, job) =>
      store.update(item.id, { state: 'ready', result: job.result as PendingFood['result'] }),
  });

  return {
    pending,
    start(pages: Page[]) {
      if (pending) forget(pending);
      store.add({
        id: platform.newId(),
        createdAt: Date.now(),
        name,
        pages,
        jobId: null,
        state: 'waiting',
        error: null,
        result: null,
      });
      void sync.run();
    },
    retry: () =>
      pending && store.update(pending.id, { state: 'waiting', error: null, jobId: null }),
    done: () => pending && forget(pending),
  };
}
