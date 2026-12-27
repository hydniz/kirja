import type { CookDraft as DraftRow } from '@kirja/contracts';
import { parseHlc } from '@kirja/core';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import type { LocalDatabase, Orm } from '@/data/database';
import { tables } from '@/data/tables';

const HOUR = 60 * 60 * 1000;
/** Whoever left cook mode a day ago starts anew. */
const LASTS = 24 * HOUR;
/** Without a step for this long nobody stands in the kitchen any more. */
const COOKING_NOW = 3 * HOUR;

/** What cook mode collects for the log. Goes along to the other devices of the same person. */
export type CookDraft = Pick<
  DraftRow,
  | 'recipeId'
  | 'variantId'
  | 'versionId'
  | 'language'
  | 'servings'
  | 'startedAt'
  | 'activeSeconds'
  | 'deviations'
  /** Ingredients and tasks checked off while preparing. */
  | 'checked'
  | 'step'
>;

const { cookDrafts } = tables;

/** The newest first. */
export const loadDrafts = async (
  orm: Orm,
  recipeId: string,
  now = Date.now(),
): Promise<DraftRow[]> =>
  (await orm
    .select()
    .from(cookDrafts)
    .where(
      and(
        eq(cookDrafts.recipeId, recipeId),
        gt(cookDrafts.updatedAt, now - LASTS),
        isNull(cookDrafts.deletedAt),
      ),
    )
    .orderBy(desc(cookDrafts.updatedAt))) as DraftRow[];

/** What is being cooked on another device right now, null when nothing is. */
export async function loadElsewhere(
  orm: Orm,
  nodeId: string,
  now = Date.now(),
): Promise<{ recipeId: string; versionId: string; title: string } | null> {
  const { recipeVersions, recipes } = tables;
  const rows = await orm
    .select({
      recipeId: cookDrafts.recipeId,
      versionId: cookDrafts.versionId,
      title: recipeVersions.title,
      hlc: cookDrafts.hlc,
    })
    .from(cookDrafts)
    .innerJoin(recipeVersions, eq(recipeVersions.id, cookDrafts.versionId))
    .innerJoin(recipes, eq(recipes.id, cookDrafts.recipeId))
    .where(
      and(
        gt(cookDrafts.updatedAt, now - COOKING_NOW),
        isNull(cookDrafts.deletedAt),
        isNull(recipes.deletedAt),
      ),
    )
    .orderBy(desc(cookDrafts.updatedAt));
  return rows.find((row) => isFromElsewhere(row, nodeId)) ?? null;
}

export const isFromElsewhere = ({ hlc }: { hlc: string }, nodeId: string): boolean =>
  parseHlc(hlc)?.node !== nodeId;

/**
 * Notes how far the dish is. Without `begin` only what is there already goes on, so that a look at
 * a recipe leaves nothing behind and a finished dish does not come back.
 */
export function saveDraft(
  db: LocalDatabase,
  userId: string,
  draft: CookDraft,
  begin: boolean,
): Promise<void> {
  return db.write(async (tx) => {
    const rows = await loadDrafts(tx.orm, draft.recipeId);
    const current = rows.find((row) => row.versionId === draft.versionId);
    if (current) {
      const activeSeconds = Math.max(current.activeSeconds, draft.activeSeconds);
      await tx.update('cookDrafts', current.id, { ...draft, activeSeconds });
    } else if (begin) {
      await removeDrafts(tx, draft.recipeId);
      await tx.insert('cookDrafts', { ...draft, userId });
    }
  });
}

export const clearDraft = (db: LocalDatabase, recipeId: string): Promise<void> =>
  db.write((tx) => removeDrafts(tx, recipeId));

type Tx = Parameters<Parameters<LocalDatabase['write']>[0]>[0];

async function removeDrafts(tx: Tx, recipeId: string) {
  const rows = await tx.orm
    .select({ id: cookDrafts.id })
    .from(cookDrafts)
    .where(and(eq(cookDrafts.recipeId, recipeId), isNull(cookDrafts.deletedAt)));
  for (const { id } of rows) await tx.remove('cookDrafts', id);
}

/** Everything but the time, which changes all the time and is only worth a note along the way. */
export const progressOf = (draft: CookDraft): string =>
  JSON.stringify([draft.servings, draft.step, draft.checked, draft.deviations]);

export const draftOf = (row: DraftRow): CookDraft => ({
  recipeId: row.recipeId,
  variantId: row.variantId,
  versionId: row.versionId,
  language: row.language,
  servings: row.servings,
  startedAt: row.startedAt,
  activeSeconds: row.activeSeconds,
  deviations: row.deviations,
  checked: row.checked,
  step: row.step,
});
