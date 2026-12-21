import type { Deviation } from '@kirja/contracts';
import { readPreference, writePreference } from '@/lib/preferences';

/** What cook mode collects for the log, kept on the device until the log is saved. */
export interface CookDraft {
  recipeId: string;
  variantId: string;
  versionId: string;
  language: string;
  servings: number;
  startedAt: number;
  activeSeconds: number;
  deviations: Deviation[];
  /** Ingredients checked off in the mise en place. */
  checked: string[];
  step: number;
}

const keyOf = (recipeId: string) => `cook:${recipeId}`;

export function readDraft(recipeId: string): CookDraft | null {
  const text = readPreference(keyOf(recipeId));
  if (!text) return null;
  try {
    return JSON.parse(text) as CookDraft;
  } catch {
    return null;
  }
}

export function writeDraft(draft: CookDraft) {
  writePreference(keyOf(draft.recipeId), JSON.stringify(draft));
}

export function clearDraft(recipeId: string) {
  writePreference(keyOf(recipeId), '');
}
