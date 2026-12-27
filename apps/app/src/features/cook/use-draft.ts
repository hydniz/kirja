import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useLive } from '@/data/use-live';
import { useApp, useUser } from '@/features/session/AppProvider';
import {
  draftOf,
  isFromElsewhere,
  loadDrafts,
  loadElsewhere,
  progressOf,
  saveDraft,
  type CookDraft,
} from './draft';

const TICK = 5;

/** Drafts of a recipe, undefined until they are known. */
export const useDrafts = (recipeId: string) =>
  useLive(['cookDrafts', recipeId], (orm) => loadDrafts(orm, recipeId));

/** What another device of the same person is cooking. */
export function useCookingElsewhere() {
  const { db } = useApp();
  return useLive(['cookingElsewhere'], (orm) => loadElsewhere(orm, db.clock.node)) ?? null;
}

/**
 * How far cook mode is. Every step goes to the other devices and theirs come here, the last one
 * counts. `onGone` is called when the dish was finished on another device.
 */
export function useCookProgress(
  initial: CookDraft,
  /** Stamp of the stored draft that `initial` was made from. */
  basis: string | null,
  onGone: () => void,
) {
  const { db } = useApp();
  const { id: userId } = useUser();
  const [draft, setDraft] = useState(initial);
  const saved = useRef(progressOf(initial));
  const wasThere = useRef(false);
  const seen = useRef(basis);
  const rows = useDrafts(initial.recipeId);

  const follow = useEffectEvent(() => {
    if (!rows) return;
    const row = rows.find(({ versionId }) => versionId === initial.versionId);
    if (!row) {
      if (wasThere.current) onGone();
      return;
    }
    wasThere.current = true;
    if (row.hlc === seen.current) return;
    seen.current = row.hlc;
    const next = draftOf(row);
    // An own note that comes back is older than what is on the screen.
    if (!isFromElsewhere(row, db.clock.node) || progressOf(next) === saved.current) return;
    saved.current = progressOf(next);
    setDraft((current) => ({
      ...next,
      activeSeconds: Math.max(current.activeSeconds, next.activeSeconds),
    }));
  });
  useEffect(() => follow(), [rows]);

  useEffect(() => {
    const progress = progressOf(draft);
    if (progress === saved.current) return;
    saved.current = progress;
    void saveDraft(db, userId, draft, true);
  }, [db, userId, draft]);

  /** Also notes the time that went by since the last step. */
  const save = useEffectEvent(() => saveDraft(db, userId, draft, false));
  useEffect(() => {
    const state = AppState.addEventListener('change', (next) => {
      if (next !== 'active') void save();
    });
    return () => {
      state.remove();
      void save();
    };
  }, []);

  // Active time counts while the app is in front.
  useEffect(() => {
    const tick = setInterval(() => {
      const visible =
        AppState.currentState === 'active' &&
        (typeof document === 'undefined' || document.visibilityState === 'visible');
      if (visible)
        setDraft((current) => ({ ...current, activeSeconds: current.activeSeconds + TICK }));
    }, TICK * 1000);
    return () => clearInterval(tick);
  }, []);

  return { draft, setDraft, finish: () => saveDraft(db, userId, draft, true) };
}
