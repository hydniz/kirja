import type { AiResult } from '@kirja/contracts';
import { dayOf } from '@kirja/core';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useJobQueue, type QueuedJob } from '@/features/ai/use-job-queue';
import type { Page } from '@/features/imports/store';
import { useUser } from '@/features/session/AppProvider';
import { listStore } from '@/lib/list-store';
import { notify } from '@/lib/notify';
import type { Location } from './store';

/** What is on the photos: a place food is kept in, or what was bought, as food or as a receipt. */
export type ScanSubject = Location | 'bought' | 'receipt';

/** Photos being read. Kept until someone checked what was found. */
export interface PendingScan extends QueuedJob {
  createdAt: number;
  householdId: string;
  place: ScanSubject;
  language: string;
  pages: Page[];
  /** Of the task that belongs to `place`. */
  result: AiResult<'pantry_photo'> | AiResult<'receipt_photo'> | null;
}

export const subjectKey = (subject: ScanSubject) =>
  subject === 'receipt' || subject === 'bought'
    ? (`pantry.${subject}` as const)
    : (`pantry.places.${subject}` as const);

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
    requestOf: ({ pages, place, language, createdAt }) =>
      place === 'receipt'
        ? { task: 'receipt_photo', input: { pages, language } }
        : { task: 'pantry_photo', input: { pages, place, language, today: dayOf(createdAt) } },
    onAnswer: (item, job) => {
      const result = job.result as NonNullable<PendingScan['result']>;
      store.update(item.id, { state: 'ready', result, error: null });
      notify(t('pantry.ready'), t(subjectKey(item.place)), item.id);
    },
  });
  return null;
}
