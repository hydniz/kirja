import { pause as pauseTimer, resume as resumeTimer } from '@kirja/core';
import { useMemo, useSyncExternalStore } from 'react';
import { useSettings } from '@/features/settings/use-settings';
import { useApp, useUser } from '@/features/session/AppProvider';
import { changeTimer } from '@/features/timers/store';
import { useTimers } from '@/features/timers/TimerProvider';
import { useNow } from '@/lib/use-now';
import {
  isForgotten,
  markStep,
  mealStore,
  resumed,
  unmarkStep,
  type Meal,
  type StepMark,
} from './store';
import { isCounting, viewMeal, type Kitchen, type MealSlot, type MealView } from './view';

const TICK = 15_000;

/** The meal being planned or cooked on this device. */
export function useMeal(): Meal | null {
  const store = mealStore(useUser().id);
  const [meal] = useSyncExternalStore(store.subscribe, store.list, store.list);
  const now = useNow(60_000);
  return meal && !isForgotten(meal, now) ? meal : null;
}

export function useKitchen(): Kitchen {
  const settings = useSettings();
  const { cooks = 1, burners = 4, ovens = 1 } = settings ?? {};
  return useMemo(() => ({ cooks, burners, ovens }), [cooks, burners, ovens]);
}

export function useMealView(meal: Meal | null): MealView | null {
  const kitchen = useKitchen();
  const { timers } = useTimers();
  const now = useNow(TICK);
  return useMemo(
    () => (meal ? viewMeal(meal, kitchen, timers, now) : null),
    [meal, kitchen, timers, now],
  );
}

/** Everything one can do while cooking. */
export function useMealActions(meal: Meal) {
  const { db } = useApp();
  const store = mealStore(useUser().id);
  const { timers, start: startTimer, dismiss } = useTimers();
  const update = (changes: Partial<Meal>) => store.update(meal.id, changes);
  const mark = (key: string, changes: Partial<StepMark>) => {
    // A timer takes a moment to start, the meal may have changed since.
    const current = store.get(meal.id);
    if (current) update(markStep(current, key, changes, Date.now()));
  };
  const timersOf = (key: string) => {
    const ids = new Set(meal.marks[key]?.timers.map(({ timerId }) => timerId));
    return timers.filter((timer) => ids.has(timer.id));
  };

  async function beginTimer(step: MealSlot) {
    const { key, dish, plan, color, nextTimer } = step;
    if (!nextTimer) return;
    // The one before has done its work.
    for (const timer of timersOf(key)) dismiss(timer);
    const { id } = await startTimer({
      label: nextTimer.label,
      durationSec: nextTimer.durationSec,
      rangeMinSec: nextTimer.rangeMinSec,
      colorKey: color,
      recipeId: dish.recipeId,
      stepId: plan.id,
    });
    const before = store.get(meal.id)?.marks[key]?.timers ?? [];
    mark(key, { timers: [...before, { stepTimerId: nextTimer.id, timerId: id }] });
  }

  return {
    update,
    beginTimer,
    /** Begins a step. Kneading for ten minutes starts its timer at once, waiting comes later. */
    async begin(step: MealSlot) {
      mark(step.key, {});
      if (step.nextTimer?.kind === 'active') await beginTimer(step);
    },
    finish(key: string) {
      for (const timer of timersOf(key)) dismiss(timer);
      mark(key, { doneAt: Date.now() });
    },
    reset(key: string) {
      for (const timer of timersOf(key)) dismiss(timer);
      update(unmarkStep(meal, key));
    },
    pause() {
      const now = Date.now();
      const own = Object.keys(meal.marks).flatMap(timersOf);
      for (const timer of own) {
        if (timer.state === 'running') void changeTimer(db, timer, pauseTimer(timer, now));
      }
      update({ pausedAt: now });
    },
    resume() {
      const now = Date.now();
      const own = Object.keys(meal.marks).flatMap(timersOf);
      for (const timer of own) {
        if (timer.state === 'paused') void changeTimer(db, timer, resumeTimer(timer, now));
      }
      update(resumed(meal, now));
    },
    end() {
      const own = Object.keys(meal.marks).flatMap(timersOf);
      for (const timer of own.filter(isCounting)) dismiss(timer);
      store.remove(meal.id);
    },
  };
}
