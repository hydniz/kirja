import type { AiInput, AiResult } from '@kirja/contracts';
import type { QueuedJob } from '@/features/ai/use-job-queue';
import { listStore, type ListStore } from '@/lib/list-store';

export type ImportKind = 'photo' | 'url' | 'text' | 'leftovers';
/** Who a recipe from leftovers is for. */
export type Wishes = Pick<AiInput<'leftover_recipe'>, 'dietTags' | 'without' | 'servings'>;
export type ImportResult = AiResult<'import_text'> & { url?: string };
export type Page = AiInput<'import_photo'>['pages'][number];

/** A recipe being read. Kept on the device until it is saved or removed. */
export interface PendingImport extends QueuedJob {
  kind: ImportKind;
  createdAt: number;
  language: string;
  pages: Page[];
  url: string;
  /** The recipe as text, or the leftovers, one per line. */
  text: string;
  wishes?: Wishes;
  result: ImportResult | null;
  model: string | null;
}

export type ImportStore = ListStore<PendingImport>;

export const importStore = (userId: string): ImportStore => listStore(`imports:${userId}`);
