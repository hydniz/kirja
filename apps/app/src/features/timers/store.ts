import type { Timer, TimerChange } from '@kirja/core';
import type { LocalDatabase } from '@/data/database';

export interface NewTimer {
  label: string;
  durationSec: number;
  rangeMinSec?: number | null;
  colorKey?: number;
  recipeId?: string | null;
  stepId?: string | null;
  sessionId?: string | null;
}

export function startTimer(db: LocalDatabase, userId: string, input: NewTimer, now: number) {
  return db.write((tx) =>
    tx.insert('timers', {
      userId,
      label: input.label,
      colorKey: input.colorKey ?? 0,
      recipeId: input.recipeId ?? null,
      stepId: input.stepId ?? null,
      sessionId: input.sessionId ?? null,
      durationSec: input.durationSec,
      rangeMinSec: input.rangeMinSec ?? null,
      state: 'running',
      startedAt: now,
      endsAt: now + input.durationSec * 1000,
      remainingSecWhenPaused: null,
    }),
  );
}

export function changeTimer(db: LocalDatabase, timer: Timer, change: TimerChange) {
  return db.write((tx) => tx.update('timers', timer.id, change));
}
