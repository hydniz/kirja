import type { Deviation } from '@kirja/contracts';
import type { LocalDatabase } from '@/data/database';
import type { Author } from '@/features/recipes/store';

export type Verdict = 'loved' | 'liked' | 'neutral' | 'disliked';

export interface CookLog {
  /** Made beforehand, so that a version saved from the log can point to it. */
  id: string;
  resultingVersionId: string | null;
  recipeId: string;
  variantId: string;
  versionId: string;
  servings: number;
  startedAt: number | null;
  finishedAt: number;
  activeSeconds: number | null;
  deviations: Deviation[];
  ratingOverall: number | null;
  ratingTaste: number | null;
  effort: 'easy' | 'ok' | 'hard' | null;
  result: 'failed' | 'ok' | 'great' | null;
  cookAgain: 'yes' | 'maybe' | 'no' | null;
  notes: string;
  photoIds: string[];
  feedback: { tasterId: string; verdict: Verdict; note: string | null }[];
}

/** Writes the log with its verdicts and photos. Logs are never changed afterwards. */
export function saveCookLog(db: LocalDatabase, author: Author, log: CookLog) {
  return db.write(async (tx) => {
    const { recipeId, photoIds, feedback, ...rest } = log;
    const session = await tx.insert('cookSessions', {
      ...rest,
      recipeId,
      userId: author.userId,
      householdId: author.householdId,
    });
    for (const entry of feedback) {
      await tx.insert('tasterFeedback', { recipeId, sessionId: session.id, ...entry });
    }
    for (const [sortOrder, mediaId] of photoIds.entries()) {
      await tx.insert('sessionMedia', {
        recipeId,
        sessionId: session.id,
        mediaId,
        sortOrder,
        caption: null,
      });
    }
    return session.id;
  });
}

/** A guest who ate along, kept as a taster of the household for next time. */
export function addGuest(db: LocalDatabase, householdId: string, name: string) {
  return db.write((tx) =>
    tx.insert('tasters', {
      householdId,
      name,
      linkedUserId: null,
      preferencesText: '',
      dietTags: [],
      avoidIngredients: [],
    }),
  );
}
