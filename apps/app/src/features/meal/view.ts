import type { StepTimer } from '@kirja/contracts';
import {
  planSteps,
  runningStep,
  schedule,
  slotKey,
  type Running,
  type Schedule,
  type Slot,
  type StepPlan,
  type Timer,
} from '@kirja/core';
import type { Meal, MealDish } from './store';

const MINUTE = 60_000;

export interface Kitchen {
  cooks: number;
  burners: number;
  ovens: number;
}

/** A timer of a step the way this meal starts it. */
export interface MealTimer {
  id: string;
  label: string;
  durationSec: number;
  rangeMinSec: number | null;
  kind: StepTimer['kind'];
}

/** Timers of a step with changed durations. Waiting that was only estimated gets one too. */
export function timersOf(dish: MealDish, plan: StepPlan): MealTimer[] {
  const step = dish.steps.find(({ id }) => id === plan.id)!;
  const passive = step.timers.filter((timer) => timer.kind === 'passive');
  const isChanged = dish.changes[plan.id]?.passiveSec !== undefined;
  const timers = step.timers.map((timer): MealTimer => {
    const changed = isChanged && timer.kind === 'passive' && passive.length === 1;
    return {
      id: timer.id,
      label: timer.label || dish.title,
      durationSec: changed ? plan.passiveSec : (timer.maxDurationSec ?? timer.durationSec),
      rangeMinSec: !changed && timer.maxDurationSec ? timer.durationSec : null,
      kind: timer.kind,
    };
  });
  if (passive.length === 0 && plan.passiveSec > 0) {
    timers.push({
      id: 'wait',
      label: dish.title,
      durationSec: plan.passiveSec,
      rangeMinSec: null,
      kind: 'passive',
    });
  }
  // Timers of one step are told apart by their name.
  return timers
    .filter((timer) => timer.durationSec > 0)
    .map((timer, index, all) => {
      const same = all.slice(0, index).filter((other) => other.label === timer.label).length;
      return same === 0 ? timer : { ...timer, label: `${timer.label} ${same + 1}` };
    });
}

export interface MealStep {
  key: string;
  dish: MealDish;
  /** Position of the dish, decides its color. */
  color: number;
  text: string;
  plan: StepPlan;
}

export interface MealSlot extends MealStep {
  slot: Slot;
  /** Timers that count or ring at the moment. */
  timers: Timer[];
  /** The timer that comes next, null when all were started. */
  nextTimer: MealTimer | null;
}

export interface MealView extends Pick<Schedule, 'readyAt' | 'warnings'> {
  done: (MealStep & { startedAt: number })[];
  running: MealSlot[];
  planned: MealSlot[];
  steps: ReadonlyMap<string, MealStep>;
}

export const isCounting = (timer: Timer) => timer.state === 'running' || timer.state === 'paused';

export const plansOf = (dishes: readonly MealDish[]) =>
  dishes.map((dish) => ({ id: dish.id, steps: planSteps(dish.steps, dish.changes) }));

/** Everything the timeline shows, calculated anew from what happened until `now`. */
export function viewMeal(
  meal: Meal,
  kitchen: Kitchen,
  timers: readonly Timer[],
  now: number,
): MealView {
  const at = Math.floor((meal.pausedAt ?? now) / MINUTE) * MINUTE;
  const plans = plansOf(meal.dishes);
  const steps = new Map<string, MealStep>();
  const done: MealView['done'] = [];
  const running = new Map<string, Running>();
  const live = new Map<string, Pick<MealSlot, 'timers' | 'nextTimer'>>();
  for (const [color, dish] of meal.dishes.entries()) {
    for (const plan of plans[color]!.steps) {
      const key = slotKey(dish.id, plan.id);
      const text = dish.steps.find(({ id }) => id === plan.id)!.text;
      const step: MealStep = { key, dish, color, text, plan };
      steps.set(key, step);
      const mark = meal.marks[key];
      const all = timersOf(dish, plan);
      const started = new Set(mark?.timers.map((entry) => entry.stepTimerId));
      const open = all.filter((timer) => !started.has(timer.id));
      const own = (mark?.timers ?? []).flatMap(
        ({ timerId }) => timers.find((timer) => timer.id === timerId) ?? [],
      );
      live.set(key, { timers: own, nextTimer: open[0] ?? null });
      if (!mark) continue;
      if (mark.doneAt !== null) {
        done.push({ ...step, startedAt: mark.startedAt });
        continue;
      }
      const rest = open
        .filter((timer) => timer.kind === 'passive')
        .reduce((sum, timer) => sum + timer.durationSec, 0);
      // A timer that was dismissed is over, it only tells that the waiting began.
      const known =
        own.length > 0 || started.size === 0
          ? own
          : [{ state: 'finished', startedAt: mark.startedAt } as Timer];
      running.set(key, runningStep(plan, mark.startedAt, known, rest, at));
    }
  }
  const { slots, readyAt, warnings } = schedule(plans, {
    ...kitchen,
    readyAt: meal.readyAt,
    now: at,
    done: new Set(done.map(({ key }) => key)),
    running,
    pins: meal.pins,
  });
  const shown = slots.map((slot): MealSlot => ({
    ...steps.get(slot.key)!,
    ...live.get(slot.key)!,
    slot,
  }));
  return {
    readyAt,
    warnings,
    steps,
    done: done.sort((a, b) => a.startedAt - b.startedAt),
    running: shown.filter(({ slot }) => slot.state === 'running'),
    planned: shown.filter(({ slot }) => slot.state === 'planned'),
  };
}

export type NextAction = { kind: 'start' | 'timer' | 'done'; step: MealSlot };

/** What a begun step needs from the cook, null while a timer counts. */
export function openAction(step: MealSlot): NextAction | null {
  if (step.timers.some(isCounting)) return null;
  return { kind: step.nextTimer ? 'timer' : 'done', step };
}

/** The one thing to do now: finish what is under way, then begin the next step. */
export function nextAction(view: MealView): NextAction | null {
  for (const step of view.running) {
    const action = openAction(step);
    if (action) return action;
  }
  const [next] = view.planned;
  if (next) return { kind: 'start', step: next };
  const [last] = view.running;
  return last ? { kind: 'done', step: last } : null;
}
