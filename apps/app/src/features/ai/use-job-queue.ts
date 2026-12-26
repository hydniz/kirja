import { api, type AiInput, type AiJob, type AiTask } from '@kirja/contracts';
import { inArray } from 'drizzle-orm';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { RequestError } from '@/data/api-client';
import { localMedia } from '@/data/schema';
import { useApp } from '@/features/session/AppProvider';
import { startErrorCode } from './error-codes';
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

const photoErrors: Record<string, string> = {
  payload_too_large: 'photo_too_large',
  unsupported_image: 'photo_unsupported',
};
const notYet: readonly string[] = ['conflict', 'not_found'];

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
        .select({ state: localMedia.state, code: localMedia.code })
        .from(localMedia)
        .where(inArray(localMedia.mediaId, photos));
      const failed = rows.find((row) => row.state === 'failed');
      if (failed) {
        const error = photoErrors[failed.code ?? ''] ?? 'upload_failed';
        return update(item, { state: 'failed', error });
      }
      // Photos from another device are on the server already and have no local row.
      if (rows.some((row) => row.state === 'pending')) return;
    }
    try {
      const job = await runtime.api.call(api.startAiJob, { body: requestOf(item) });
      update(item, { state: 'reading', jobId: job.id });
    } catch (error) {
      const code = startErrorCode(error);
      // Not possible now: it stays waiting and is tried again.
      if (code === 'offline' || code === 'ai_running' || code === 'session_expired') return;
      // The server has not seen the photo rows yet.
      if (code === 'ai_failed' && error instanceof RequestError && notYet.includes(error.code)) {
        return void runtime.sync.run();
      }
      update(item, { state: 'failed', error: code });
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
