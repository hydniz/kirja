import type { AiInput, AiResult } from '@kirja/contracts';
import { listStore, type ListStore } from '@/lib/list-store';

export type ImportKind = 'photo' | 'url' | 'text';
export type ImportResult = AiResult<'import_text'> & { url?: string };
export type Page = AiInput<'import_photo'>['pages'][number];

/** A recipe being read. Kept on the device until it is saved or removed. */
export interface PendingImport {
  id: string;
  kind: ImportKind;
  createdAt: number;
  language: string;
  pages: Page[];
  url: string;
  text: string;
  jobId: string | null;
  /** waiting: photos are not uploaded yet or the server was not reachable. */
  state: 'waiting' | 'reading' | 'ready' | 'failed';
  error: string | null;
  result: ImportResult | null;
  model: string | null;
}

export type ImportStore = ListStore<PendingImport>;

export const importStore = (userId: string): ImportStore => listStore(`imports:${userId}`);
