import type { Entities, Row } from '@kirja/contracts';

export type Timer = Row<Entities['timers']>;
export type TimerChange = Partial<
  Pick<Timer, 'state' | 'startedAt' | 'endsAt' | 'remainingSecWhenPaused' | 'durationSec'>
>;

/** Seconds left, never below zero. Finished timers have none left. */
export function remainingSec(timer: Timer, now: number): number {
  if (timer.state === 'paused') return timer.remainingSecWhenPaused ?? 0;
  if (timer.state !== 'running' || timer.endsAt === null) return 0;
  return Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
}

/** A running timer whose end has passed. It rings until someone dismisses it. */
export const isDue = (timer: Timer, now: number) =>
  timer.state === 'running' && timer.endsAt !== null && timer.endsAt <= now;

export const isRinging = (timer: Timer, now: number) =>
  timer.state === 'finished' || isDue(timer, now);

/** Under a minute left, ringing or done: the dock offers +1, +2 and +5 instead of one +1. */
export const offersQuickExtend = (timer: Timer, now: number) =>
  isRinging(timer, now) || (timer.state === 'running' && remainingSec(timer, now) < 60);

/** For ranges: the lower end has passed while the upper end is still ahead. */
export function isInRange(timer: Timer, now: number) {
  if (timer.state !== 'running' || timer.rangeMinSec === null || timer.endsAt === null)
    return false;
  const elapsed = (now - timer.startedAt) / 1000;
  return elapsed >= timer.rangeMinSec && now < timer.endsAt;
}

/** Share of the time that has passed, 0 to 1. */
export function progress(timer: Timer, now: number) {
  if (timer.durationSec <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remainingSec(timer, now) / timer.durationSec));
}

export function pause(timer: Timer, now: number): TimerChange {
  return { state: 'paused', endsAt: null, remainingSecWhenPaused: remainingSec(timer, now) };
}

export function resume(timer: Timer, now: number): TimerChange {
  const rest = timer.remainingSecWhenPaused ?? 0;
  return { state: 'running', endsAt: now + rest * 1000, remainingSecWhenPaused: null };
}

/** Adds minutes. A ringing or finished timer starts again with just the added time. */
export function extend(timer: Timer, minutes: number, now: number): TimerChange {
  const added = minutes * 60;
  if (isRinging(timer, now)) {
    return {
      state: 'running',
      startedAt: now,
      durationSec: added,
      endsAt: now + added * 1000,
      remainingSecWhenPaused: null,
    };
  }
  if (timer.state === 'paused') {
    return {
      durationSec: timer.durationSec + added,
      remainingSecWhenPaused: (timer.remainingSecWhenPaused ?? 0) + added,
    };
  }
  return { durationSec: timer.durationSec + added, endsAt: (timer.endsAt ?? now) + added * 1000 };
}

export function restart(timer: Timer, now: number, durationSec = timer.durationSec): TimerChange {
  return {
    state: 'running',
    startedAt: now,
    durationSec,
    endsAt: now + durationSec * 1000,
    remainingSecWhenPaused: null,
  };
}

/** Running first by end, then paused, then ringing ones on top. Dismissed timers are left out. */
export function orderTimers(timers: readonly Timer[], now: number): Timer[] {
  const rank = (timer: Timer) => (isRinging(timer, now) ? 0 : timer.state === 'running' ? 1 : 2);
  return timers
    .filter((timer) => timer.state !== 'dismissed')
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        remainingSec(a, now) - remainingSec(b, now) ||
        a.startedAt - b.startedAt,
    );
}

/** "20:00", or "1:05:00" from an hour on. */
export function formatClock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}
