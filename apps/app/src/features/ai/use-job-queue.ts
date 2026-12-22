import { api, type AiInput, type AiJob, type AiTask } from '@kirja/contracts';
import { inArray } from 'drizzle-orm';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { RequestError } from '@/data/api-client';
import { localMedia } from '@/data/schema';
import { useApp } from '@/features/session/AppProvider';
import type { ListStore } from '@/lib/list-store';

const EVERY_MS = 3000;

/** Something the server reads or writes in the background. Kept on the device meanwhile. */
export interface QueuedJob {
  id: string;
  jobId: string | null;
  /** waiting: photos are not uploaded yet or the server was not reachable. */
  state: 'waiting' | 'reading' | 'ready' | 'failed';
  error: string | null;
}

type Request = { [T in AiTask]: { task: T; input: AiInput<T> } }[AiTask];

interface QueueOptions<T extends QueuedJob> {
  store: ListStore<T>;
  /** Photos that have to be on the server first. */
  photosOf: (item: T) => string[];
  requestOf: (item: T) => Request;
  /** Keeps the answer with the item. */
  onAnswer: (item: T, job: AiJob) => void;
}

/**
 * Hands jobs to the server once their photos are uploaded and asks for the answer. Runs on every
 * screen, so a job finishes while the person does something else.
 */
export function useJobQueue<T extends QueuedJob>({
  store,
  photosOf,
  requestOf,
  onAnswer,
}: QueueOptions<T>): void {
  const runtime = useApp();
  const items = useSyncExternalStore(store.subscribe, store.list, store.list);
  const open = items.some((item) => item.state === 'waiting' || item.state === 'reading');
  const update = (item: T, changes: Partial<QueuedJob>) =>
    store.update(item.id, changes as Partial<T>);

  async function begin(item: T) {
    const photos = photosOf(item);
    if (photos.length > 0) {
      const rows = await runtime.db.orm
        .select({ state: localMedia.state })
        .from(localMedia)
        .where(inArray(localMedia.mediaId, photos));
      if (rows.some((row) => row.state === 'failed')) {
        return update(item, { state: 'failed', error: 'upload_failed' });
      }
      // Photos from another device are on the server already and have no local row.
      if (rows.some((row) => row.state === 'pending')) return;
    }
    try {
      const job = await runtime.api.call(api.startAiJob, { body: requestOf(item) });
      update(item, { state: 'reading', jobId: job.id });
    } catch (error) {
      const code = error instanceof RequestError ? error.code : 'internal';
      // Not reachable now: it stays waiting and is tried again.
      if (code === 'offline') return;
      // The server has not seen the photo rows yet.
      if (code === 'conflict' || code === 'not_found') return void runtime.sync.run();
      update(item, { state: 'failed', error: code === 'rate_limited' ? 'ai_limit' : code });
    }
  }

  async function check(item: T) {
    if (!item.jobId) return update(item, { state: 'waiting' });
    try {
      const job = await runtime.api.call(api.aiJob, { params: { id: item.jobId } });
      if (job.status === 'done') onAnswer(item, job);
      else if (job.status === 'failed') {
        update(item, { state: 'failed', error: job.error ?? 'ai_failed' });
      }
    } catch (error) {
      if (error instanceof RequestError && error.code === 'not_found') {
        update(item, { state: 'failed', error: 'ai_failed' });
      }
    }
  }

  const step = useEffectEvent(async () => {
    for (const item of store.list()) {
      if (item.state === 'waiting') await begin(item);
      else if (item.state === 'reading') await check(item);
    }
  });

  useEffect(() => {
    if (!open) return;
    let busy = false;
    const run = () => {
      if (busy) return;
      busy = true;
      void step().finally(() => {
        busy = false;
      });
    };
    run();
    const timer = setInterval(run, EVERY_MS);
    return () => clearInterval(timer);
  }, [open]);
}
