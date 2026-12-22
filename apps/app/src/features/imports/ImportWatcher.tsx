import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useJobQueue } from '@/features/ai/use-job-queue';
import { useApp, useUser } from '@/features/session/AppProvider';
import { notify } from '@/lib/notify';
import { platform } from '@/lib/platform';
import { importStore, type ImportKind, type ImportResult, type PendingImport } from './store';

export function useImportStore() {
  return importStore(useUser().id);
}

export function useImports() {
  const store = useImportStore();
  return useSyncExternalStore(store.subscribe, store.list, store.list);
}

/** Puts a new import on the list. The watcher does the rest. */
export function useStartImport() {
  const { i18n } = useTranslation();
  const { sync } = useApp();
  const store = useImportStore();
  return (kind: ImportKind, fields: Partial<PendingImport>) => {
    const item: PendingImport = {
      id: platform.newId(),
      kind,
      createdAt: Date.now(),
      language: i18n.language,
      pages: [],
      url: '',
      text: '',
      jobId: null,
      state: 'waiting',
      error: null,
      result: null,
      model: null,
      ...fields,
    };
    store.add(item);
    // Photos and their rows go to the server with the next sync.
    if (kind === 'photo') void sync.run();
    return item;
  };
}

function requestOf({ kind, pages, url, text, wishes, language }: PendingImport) {
  if (kind === 'photo') return { task: 'import_photo' as const, input: { pages, language } };
  if (kind === 'url') return { task: 'import_url' as const, input: { url, language } };
  if (kind === 'text') return { task: 'import_text' as const, input: { text, language } };
  const { dietTags = [], without = [], servings = 2 } = wishes ?? {};
  return {
    task: 'leftover_recipe' as const,
    input: { leftovers: text.split('\n'), dietTags, without, servings, language },
  };
}

/** Has the server read the imports of this device. */
export function ImportWatcher() {
  const { t } = useTranslation();
  const store = useImportStore();
  useJobQueue({
    store,
    photosOf: (item) => (item.kind === 'photo' ? item.pages.map((page) => page.mediaId) : []),
    requestOf,
    onAnswer: (item, job) => {
      const result = job.result as ImportResult;
      store.update(item.id, { state: 'ready', result, model: job.model, error: null });
      notify(t('import.ready'), result.title, item.id);
    },
  });
  return null;
}
