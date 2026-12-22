import type { AiResult } from '@kirja/contracts';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useJobQueue, type QueuedJob } from '@/features/ai/use-job-queue';
import type { Page } from '@/features/imports/store';
import { useUser } from '@/features/session/AppProvider';
import { listStore } from '@/lib/list-store';
import { notify } from '@/lib/notify';
import type { Location } from './store';

/** Photos of the fridge, freezer or cupboard being read. Kept until someone checked them. */
export interface PendingScan extends QueuedJob {
  createdAt: number;
  householdId: string;
  place: Location;
  language: string;
  pages: Page[];
  result: AiResult<'pantry_photo'> | null;
}

export function useScanStore() {
  return listStore<PendingScan>(`pantry-scans:${useUser().id}`);
}

export function useScans() {
  const store = useScanStore();
  return useSyncExternalStore(store.subscribe, store.list, store.list);
}

/** Has the server read the pantry photos of this device. */
export function ScanWatcher() {
  const { t } = useTranslation();
  const store = useScanStore();
  useJobQueue({
    store,
    photosOf: (item) => item.pages.map((page) => page.mediaId),
    requestOf: ({ pages, place, language }) => ({
      task: 'pantry_photo',
      input: { pages, place, language },
    }),
    onAnswer: (item, job) => {
      const result = job.result as AiResult<'pantry_photo'>;
      store.update(item.id, { state: 'ready', result, error: null });
      notify(t('pantry.ready'), t(`pantry.places.${item.place}`), item.id);
    },
  });
  return null;
}
