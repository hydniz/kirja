import { api } from '@kirja/contracts';
import { inArray } from 'drizzle-orm';
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/data/api-client';
import { localMedia } from '@/data/schema';
import { useApp, useUser } from '@/features/session/AppProvider';
import { notify } from '@/lib/notify';
import { importStore, type ImportResult, type PendingImport } from './store';

const EVERY_MS = 3000;

export function useImportStore() {
  return importStore(useUser().id);
}

export function useImports() {
  const store = useImportStore();
  return useSyncExternalStore(store.subscribe, store.list, store.list);
}

/**
 * Hands imports to the server once their photos are uploaded and asks for the answer. Runs on
 * every screen, so an import finishes while the person does something else.
 */
export function ImportWatcher() {
  const { t } = useTranslation();
  const runtime = useApp();
  const store = useImportStore();
  const items = useImports();
  const open = items.some((item) => item.state === 'waiting' || item.state === 'reading');

  async function begin(item: PendingImport) {
    if (item.kind === 'photo') {
      const ids = item.pages.map((page) => page.mediaId);
      const rows = await runtime.db.orm
        .select({ state: localMedia.state })
        .from(localMedia)
        .where(inArray(localMedia.mediaId, ids));
      if (rows.some((row) => row.state === 'failed')) {
        return store.update(item.id, { state: 'failed', error: 'upload_failed' });
      }
      // Photos from another device are on the server already and have no local row.
      if (rows.some((row) => row.state === 'pending')) return;
    }
    const body =
      item.kind === 'photo'
        ? { task: 'import_photo' as const, input: { pages: item.pages, language: item.language } }
        : item.kind === 'url'
          ? { task: 'import_url' as const, input: { url: item.url, language: item.language } }
          : { task: 'import_text' as const, input: { text: item.text, language: item.language } };
    try {
      const job = await runtime.api.call(api.startAiJob, { body });
      store.update(item.id, { state: 'reading', jobId: job.id });
    } catch (error) {
      const code = error instanceof RequestError ? error.code : 'internal';
      // Not reachable now: it stays waiting and is tried again.
      if (code === 'offline') return;
      // The server has not seen the photo rows yet.
      if (code === 'conflict' || code === 'not_found') return void runtime.sync.run();
      store.update(item.id, {
        state: 'failed',
        error: code === 'rate_limited' ? 'ai_limit' : code,
      });
    }
  }

  async function check(item: PendingImport) {
    if (!item.jobId) return store.update(item.id, { state: 'waiting' });
    try {
      const job = await runtime.api.call(api.aiJob, { params: { id: item.jobId } });
      if (job.status === 'done') {
        const result = job.result as ImportResult;
        store.update(item.id, { state: 'ready', result, model: job.model, error: null });
        notify(t('import.ready'), result.title, item.id);
      } else if (job.status === 'failed') {
        store.update(item.id, { state: 'failed', error: job.error ?? 'ai_failed' });
      }
    } catch (error) {
      if (error instanceof RequestError && error.code === 'not_found') {
        store.update(item.id, { state: 'failed', error: 'ai_failed' });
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

  return null;
}
