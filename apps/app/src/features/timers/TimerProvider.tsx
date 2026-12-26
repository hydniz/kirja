import { tables } from '@/data/tables';
import {
  formatClock,
  isDue,
  isInRange,
  isRinging,
  orderTimers,
  remainingSec,
  type Timer,
  type TimerChange,
} from '@kirja/core';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { useAudioPlayer } from 'expo-audio';
import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Vibration } from 'react-native';
import { useLive } from '@/data/use-live';
import { useApp, useUser } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { readPreference, writePreference } from '@/lib/preferences';
import { askForNotifications, listenToAlarms, showInTitle, syncAlarms } from './notify';
import { listenToOngoing, showOngoing } from './ongoing';
import { soundOf, timerSounds } from './sounds';
import { changeTimer, extendTimer, startTimer, type NewTimer } from './store';

interface TimerState {
  /** Ringing first, then running by end, then paused. */
  timers: Timer[];
  now: number;
  start: (input: NewTimer) => Promise<Timer>;
  change: (timer: Timer, change: (timer: Timer, now: number) => TimerChange) => void;
  dismiss: (timer: Timer) => void;
  /** Durations of manual timers, the latest first. */
  recent: number[];
  /** The timer shown large in the dock, the next to end when none was chosen. */
  focusedId: string | null;
  focus: (id: string) => void;
}

/** The timer a step already started, so that a second tap does not start another. */
export const stepTimerOf = (
  timers: readonly Timer[],
  input: Pick<NewTimer, 'recipeId' | 'stepId' | 'label'>,
) =>
  input.recipeId && input.stepId
    ? timers.find(
        (timer) =>
          timer.recipeId === input.recipeId &&
          timer.stepId === input.stepId &&
          timer.label === input.label,
      )
    : undefined;

const TimerContext = createContext<TimerState | null>(null);
const RECENT = 'recentTimers';

/** All timers of the person, on every screen. Rings, vibrates and notifies when one ends. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const user = useUser();
  const settings = useSettings();
  const rows = useLive(['timers', user.id], (orm) =>
    orm
      .select()
      .from(tables.timers)
      .where(
        and(
          eq(tables.timers.userId, user.id),
          isNull(tables.timers.deletedAt),
          ne(tables.timers.state, 'dismissed'),
        ),
      ),
  );
  const [now, setNow] = useState(() => Date.now());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [recent, setRecent] = useState<number[]>(() => JSON.parse(readPreference(RECENT) ?? '[]'));
  const timers = useMemo(() => orderTimers(rows ?? [], now), [rows, now]);
  const counting = timers.some((timer) => timer.state === 'running');

  useEffect(() => {
    if (!counting) return;
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [counting]);

  // A due timer becomes finished once, the device that sees it first writes it.
  const due = timers.filter((timer) => isDue(timer, now));
  const dueKey = due.map((timer) => timer.id).join();
  useEffect(() => {
    for (const timer of due) void changeTimer(db, timer, { state: 'finished' });
    // Only a new set of due timers matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueKey]);

  const sound = soundOf(settings?.timerSound);
  const player = useAudioPlayer(timerSounds[sound]);
  const ringing = timers.some((timer) => isRinging(timer, now));
  useEffect(() => {
    if (!ringing) return;
    play(player, true);
    return () => stop(player);
  }, [ringing, player]);

  // Ranges give a soft alert at their lower end.
  const [softAlerted] = useState(() => new Set<string>());
  const rangeKey = timers
    .filter((timer) => isInRange(timer, now))
    .map((timer) => timer.id)
    .join();
  useEffect(() => {
    const fresh = rangeKey.split(',').filter((id) => id !== '' && !softAlerted.has(id));
    if (fresh.length === 0) return;
    for (const id of fresh) softAlerted.add(id);
    play(player, false);
  }, [rangeKey, softAlerted, player]);

  const running = rows?.filter((timer) => timer.state === 'running') ?? [];
  const runningKey = running.map((timer) => `${timer.id}:${timer.endsAt}`).join();
  useEffect(() => {
    if (!rows) return;
    const body = t('timers.done');
    syncAlarms(
      'timer',
      running.map(({ id, label, endsAt }) => ({ id, title: label, body, at: endsAt ?? 0, sound })),
    );
    showOngoing(running);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runningKey, sound, rows === undefined]);

  // Gone with the person who signed out, also from the lock screen.
  useEffect(
    () => () => {
      syncAlarms('timer', []);
      showOngoing([]);
    },
    [],
  );

  useEffect(() => {
    const add = (id: string, minutes: number) => void extendTimer(db, id, minutes);
    const stops = [listenToAlarms(add), listenToOngoing(add)];
    return () => stops.forEach((stop) => stop());
  }, [db]);

  const next = timers.find((timer) => timer.state === 'running' && !isDue(timer, now));
  useEffect(() => {
    showInTitle(next ? formatClock(remainingSec(next, now)) : null);
  }, [next, now]);

  const value = useMemo(
    (): TimerState => ({
      timers,
      now,
      recent,
      focusedId,
      focus: setFocusedId,
      start: async (input) => {
        const running = stepTimerOf(timers, input);
        if (running) {
          setFocusedId(running.id);
          return running;
        }
        void askForNotifications();
        if (!input.recipeId) {
          const list = [
            input.durationSec,
            ...recent.filter((value) => value !== input.durationSec),
          ];
          const kept = list.slice(0, 4);
          setRecent(kept);
          writePreference(RECENT, JSON.stringify(kept));
        }
        const timer = await startTimer(db, user.id, input, Date.now());
        setFocusedId(timer.id);
        setNow(Date.now());
        return timer;
      },
      change: (timer, make) => {
        const at = Date.now();
        void changeTimer(db, timer, make(timer, at));
        setNow(at);
      },
      dismiss: (timer) => void changeTimer(db, timer, { state: 'dismissed', endsAt: null }),
    }),
    [timers, now, recent, focusedId, db, user.id],
  );
  return <TimerContext value={value}>{children}</TimerContext>;
}

export function useTimers(): TimerState {
  const state = use(TimerContext);
  if (!state) throw new Error('useTimers needs a TimerProvider');
  return state;
}

type Player = ReturnType<typeof useAudioPlayer>;

/** Rings in a loop for a finished timer, once for the start of a range. */
function play(player: Player, loop: boolean) {
  player.loop = loop;
  void player.seekTo(0);
  player.play();
  if (loop) Vibration.vibrate([0, 500, 700], true);
  else Vibration.vibrate(300);
}

function stop(player: Player) {
  player.pause();
  Vibration.cancel();
}
