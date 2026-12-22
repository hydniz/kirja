import { extend, type Timer, type TimerChange } from '@kirja/core';
import { eq } from 'drizzle-orm';
import type { LocalDatabase } from '@/data/database';
import { tables } from '@/data/tables';

/** Minutes that can be added with one tap when a timer is about to end. */
export const extensions = [1, 2, 5] as const;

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

/** For buttons outside the app, which only know the id. */
export function extendTimer(db: LocalDatabase, id: string, minutes: number) {
  return db.write(async (tx) => {
    const [timer] = await tx.orm.select().from(tables.timers).where(eq(tables.timers.id, id));
    if (!timer || timer.deletedAt !== null || timer.state === 'dismissed') return;
    await tx.update('timers', id, extend(timer, minutes, Date.now()));
  });
}
