import type { Step, StepStructure } from '@kirja/contracts';
import { remainingSec, type Timer } from './timers';

/**
 * Plans several dishes backward from the moment they go on the table. Work needs a free cook,
 * waiting does not. The same input always gives the same plan. All times are milliseconds.
 */

const MINUTE = 60_000;
/** For steps that do not say how long they take. */
export const ESTIMATE_SEC = 5 * 60;
/** Getting something onto the stove or into the oven before it cooks on its own. */
const LEAD_SEC = 3 * 60;
/** Food that cannot wait this long is planned closest to the meal. */
const FRAGILE_MIN = 5;
/** Two dishes share an oven when their temperatures are this close. */
const SHARED_OVEN_C = 10;

export interface StepPlan {
  id: string;
  activeSec: number;
  passiveSec: number;
  /** Shorter than `passiveSec` for ranges: from here on it is worth a look. */
  passiveMinSec: number;
  /** The recipe does not say how long it takes. */
  isEstimated: boolean;
  dependsOn: string[];
  canHoldMin: number | null;
  equipment: Step['equipment'];
  /** Celsius with top and bottom heat, null when it is not known or needs no oven. */
  ovenC: number | null;
}

/** What someone or AI said about a step in this plan. The recipe itself stays as it is. */
export type StepChanges = Partial<
  Pick<StepPlan, 'activeSec' | 'passiveSec' | 'dependsOn' | 'canHoldMin' | 'equipment'>
>;

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function ovenCelsius({ temperature }: Pick<Step, 'temperature'>): number | null {
  if (!temperature?.ovenMode) return null;
  const celsius = temperature.unit === 'F' ? ((temperature.value - 32) * 5) / 9 : temperature.value;
  return temperature.ovenMode === 'fan' ? celsius + 20 : celsius;
}

/** How long each step of a recipe takes and what it waits for. Ranges count with their end. */
export function planSteps(
  steps: readonly Step[],
  changes: Readonly<Record<string, StepChanges>> = {},
): StepPlan[] {
  return steps.map((step, index) => {
    const passive = step.timers.filter((timer) => timer.kind === 'passive');
    const active = step.timers.filter((timer) => timer.kind === 'active');
    const change = changes[step.id] ?? {};
    const passiveSec = sum(passive.map((timer) => timer.maxDurationSec ?? timer.durationSec));
    const known = sum(active.map((timer) => timer.maxDurationSec ?? timer.durationSec));
    const ovenC = ovenCelsius(step);
    const equipment = change.equipment ?? step.equipment;
    const wanted =
      change.dependsOn ?? step.dependsOnStepIds ?? (index > 0 ? [steps[index - 1]!.id] : []);
    const earlier = new Set(steps.slice(0, index).map(({ id }) => id));
    const passiveNow = change.passiveSec ?? passiveSec;
    return {
      id: step.id,
      activeSec: change.activeSec ?? (known || (passiveSec > 0 ? LEAD_SEC : ESTIMATE_SEC)),
      passiveSec: passiveNow,
      passiveMinSec:
        passiveNow === passiveSec ? sum(passive.map((timer) => timer.durationSec)) : passiveNow,
      isEstimated:
        step.timers.length === 0 &&
        change.activeSec === undefined &&
        change.passiveSec === undefined,
      // Only earlier steps count, so the steps can never wait for each other in a circle.
      dependsOn: [...new Set(wanted)].filter((id) => earlier.has(id)),
      canHoldMin: change.canHoldMin === undefined ? step.canHoldMin : change.canHoldMin,
      equipment: ovenC !== null && !equipment.includes('oven') ? [...equipment, 'oven'] : equipment,
      ovenC,
    };
  });
}

/** A step someone has begun. */
export interface Running {
  startedAt: number;
  /** When the cook is free again. */
  activeEnd: number;
  end: number;
}

/**
 * Where a begun step stands. `timers` are the ones started for it, `restSec` is waiting whose
 * timer has not been started yet. It lasts at least until now.
 */
export function runningStep(
  step: Pick<StepPlan, 'activeSec' | 'passiveSec'>,
  startedAt: number,
  timers: readonly Timer[],
  restSec: number,
  now: number,
): Running {
  if (timers.length === 0) {
    const activeEnd = Math.max(startedAt + step.activeSec * 1000, now);
    return { startedAt, activeEnd, end: activeEnd + restSec * 1000 };
  }
  const end = now + (sum(timers.map((timer) => remainingSec(timer, now))) + restSec) * 1000;
  // Kneading for ten minutes keeps the cook busy, only waiting sets them free.
  if (step.passiveSec === 0) return { startedAt, activeEnd: end, end };
  const begun = Math.min(...timers.map((timer) => timer.startedAt));
  return { startedAt, activeEnd: Math.max(startedAt, begun), end };
}

/** What AI found out about the steps of a recipe. What the recipe says itself counts more. */
export function changesFromStructure(
  steps: readonly Step[],
  found: StepStructure['steps'],
): Record<string, StepChanges> {
  const changes: Record<string, StepChanges> = {};
  for (const step of steps) {
    const entry = found.find((item) => item.id === step.id);
    if (!entry) continue;
    const seconds = entry.minutes === null ? 0 : Math.round(Math.max(0, entry.minutes) * 60);
    changes[step.id] = {
      ...(step.timers.length === 0 && seconds > 0
        ? entry.kind === 'active'
          ? { activeSec: seconds }
          : { activeSec: LEAD_SEC, passiveSec: seconds }
        : {}),
      ...(step.dependsOnStepIds === null ? { dependsOn: entry.dependsOn } : {}),
      ...(step.canHoldMin === null && entry.canHoldMin !== null
        ? { canHoldMin: Math.max(0, Math.round(entry.canHoldMin)) }
        : {}),
      ...(step.equipment.length === 0 ? { equipment: entry.equipment } : {}),
    };
  }
  return changes;
}

export interface PlannedDishSteps {
  id: string;
  steps: readonly StepPlan[];
}

export interface ScheduleOptions {
  readyAt: number;
  now: number;
  cooks: number;
  burners: number;
  ovens: number;
  /** By `slotKey`. */
  done?: ReadonlySet<string>;
  running?: ReadonlyMap<string, Running>;
  /** Starts a person chose. */
  pins?: Readonly<Record<string, number>>;
}

export interface Slot {
  key: string;
  dishId: string;
  step: StepPlan;
  state: 'running' | 'planned';
  start: number;
  activeEnd: number;
  end: number;
}

export type ScheduleWarning =
  | { kind: 'late'; readyAt: number }
  | { kind: 'burners' | 'ovens'; from: number; to: number; keys: string[] }
  | { kind: 'hold'; key: string; minutes: number; allowed: number };

export interface Schedule {
  /** Steps that are not done, by start. */
  slots: Slot[];
  /** When everything is ready, later than wished when there is not enough time. */
  readyAt: number;
  warnings: ScheduleWarning[];
}

export const slotKey = (dishId: string, stepId: string) => `${dishId}/${stepId}`;

interface Span {
  from: number;
  to: number;
}

/** Whether one more cook is free all the time from `from` to `to`. */
function isFree(busy: readonly Span[], from: number, to: number, cooks: number): boolean {
  const overlapping = busy.filter((span) => span.from < to && span.to > from);
  const moments = [from, ...overlapping.map((span) => span.from).filter((at) => at > from)];
  return moments.every(
    (at) => overlapping.filter((span) => span.from <= at && span.to > at).length < cooks,
  );
}

/** Latest start of `length` of work that ends by `bound`. */
function latestStart(busy: readonly Span[], bound: number, length: number, cooks: number): number {
  if (length === 0) return bound;
  const ends = [bound, ...busy.map((span) => span.from).filter((at) => at < bound)];
  ends.sort((a, b) => b - a);
  return ends.find((end) => isFree(busy, end - length, end, cooks))! - length;
}

function earliestStart(busy: readonly Span[], bound: number, length: number, cooks: number) {
  if (length === 0) return bound;
  const starts = [bound, ...busy.map((span) => span.to).filter((at) => at > bound)];
  starts.sort((a, b) => a - b);
  return starts.find((start) => isFree(busy, start, start + length, cooks))!;
}

interface Task {
  key: string;
  dishId: string;
  step: StepPlan;
  order: number;
  active: number;
  length: number;
  /** Tasks before and after it that are still planned. */
  before: string[];
  after: string[];
  /** End of begun steps it waits for. */
  notBefore: number;
  /** Longest chain of steps up to and including this one. */
  head: number;
}

function tasksOf(dishes: readonly PlannedDishSteps[], options: ScheduleOptions): Map<string, Task> {
  const { done = new Set(), running = new Map<string, Running>(), now } = options;
  const tasks = new Map<string, Task>();
  let order = 0;
  for (const dish of dishes) {
    for (const step of dish.steps) {
      const key = slotKey(dish.id, step.id);
      order += 1;
      if (done.has(key) || running.has(key)) continue;
      const needs = step.dependsOn.map((id) => slotKey(dish.id, id));
      const before = needs.filter((id) => tasks.has(id));
      const active = step.activeSec * 1000;
      const length = active + step.passiveSec * 1000;
      tasks.set(key, {
        key,
        dishId: dish.id,
        step,
        order,
        active,
        length,
        before,
        after: [],
        notBefore: Math.max(now, ...needs.map((id) => running.get(id)?.end ?? now)),
        head: length + Math.max(0, ...before.map((id) => tasks.get(id)!.head)),
      });
      for (const id of before) tasks.get(id)!.after.push(key);
    }
  }
  return tasks;
}

/** Every task as late as possible before `readyAt`, whether or not that is still ahead. */
function planBackward(
  tasks: ReadonlyMap<string, Task>,
  readyAt: number,
  busy: readonly Span[],
  options: ScheduleOptions,
): Map<string, number> {
  const { pins = {}, cooks } = options;
  const starts = new Map<string, number>();
  const taken = [...busy];
  const place = (task: Task, start: number) => {
    starts.set(task.key, start);
    if (task.active > 0) taken.push({ from: start, to: start + task.active });
  };
  for (const task of tasks.values()) {
    const pin = pins[task.key];
    if (pin !== undefined) place(task, pin);
  }
  const isFragile = ({ step }: Task) => step.canHoldMin !== null && step.canHoldMin <= FRAGILE_MIN;
  while (starts.size < tasks.size) {
    const [next] = [...tasks.values()]
      .filter((task) => !starts.has(task.key) && task.after.every((key) => starts.has(key)))
      .sort(
        (a, b) =>
          Number(isFragile(b)) - Number(isFragile(a)) || b.head - a.head || a.order - b.order,
      );
    // A pinned step in between leaves its predecessors plannable, so there is always one.
    const task = next!;
    const bound = Math.min(readyAt, ...task.after.map((key) => starts.get(key)!));
    const waiting = task.length - task.active;
    place(task, latestStart(taken, bound - waiting, task.active, cooks));
  }
  return starts;
}

/** Moves what cannot start in time to the first moment it can. Nothing gets earlier. */
function pushForward(
  tasks: ReadonlyMap<string, Task>,
  wished: ReadonlyMap<string, number>,
  busy: readonly Span[],
  cooks: number,
): Map<string, number> {
  const starts = new Map<string, number>();
  const taken = [...busy];
  while (starts.size < tasks.size) {
    const [task] = [...tasks.values()]
      .filter(({ key, before }) => !starts.has(key) && before.every((id) => starts.has(id)))
      .sort((a, b) => wished.get(a.key)! - wished.get(b.key)! || a.order - b.order);
    const { key, before, notBefore, active } = task!;
    const ends = before.map((id) => starts.get(id)! + tasks.get(id)!.length);
    const bound = Math.max(wished.get(key)!, notBefore, ...ends);
    const start = earliestStart(taken, bound, active, cooks);
    starts.set(key, start);
    if (active > 0) taken.push({ from: start, to: start + active });
  }
  return starts;
}

export function schedule(dishes: readonly PlannedDishSteps[], options: ScheduleOptions): Schedule {
  const { running = new Map<string, Running>(), cooks } = options;
  const tasks = tasksOf(dishes, options);
  const busy = [...running.values()]
    .map(({ startedAt, activeEnd }) => ({ from: startedAt, to: activeEnd }))
    .filter((span) => span.to > span.from);
  const endOf = (starts: ReadonlyMap<string, number>) =>
    Math.max(
      ...[...starts].map(([key, start]) => start + tasks.get(key)!.length),
      ...[...running.values()].map(({ end }) => end),
      Number.NEGATIVE_INFINITY,
    );
  const planFor = (readyAt: number) =>
    pushForward(tasks, planBackward(tasks, readyAt, busy, options), busy, cooks);

  let starts = planFor(options.readyAt);
  let finish = endOf(starts);
  // With a later meal the rest moves later too, instead of getting cold.
  if (finish > options.readyAt && tasks.size > 0) {
    const later = planFor(finish);
    if (endOf(later) <= finish) starts = later;
    finish = endOf(starts);
  }
  const readyAt = Math.max(options.readyAt, finish);

  const slots: Slot[] = [];
  for (const dish of dishes) {
    for (const step of dish.steps) {
      const key = slotKey(dish.id, step.id);
      const begun = running.get(key);
      const start = starts.get(key);
      const base = { key, dishId: dish.id, step };
      if (begun) {
        const { startedAt, activeEnd, end } = begun;
        slots.push({ ...base, state: 'running', start: startedAt, activeEnd, end });
      } else if (start !== undefined) {
        const { active, length } = tasks.get(key)!;
        slots.push({
          ...base,
          state: 'planned',
          start,
          activeEnd: start + active,
          end: start + length,
        });
      }
    }
  }
  // The sort is stable: steps that start together keep the order of the recipes.
  slots.sort((a, b) => a.start - b.start);
  const warnings: ScheduleWarning[] = [
    ...(readyAt - options.readyAt >= MINUTE ? [{ kind: 'late' as const, readyAt }] : []),
    ...collisions(slots, 'burners', options.burners),
    ...collisions(slots, 'ovens', options.ovens),
    ...holds(slots, readyAt),
  ];
  return { slots, readyAt, warnings };
}

/** When the dishes can be ready if someone begins now. */
export const earliestReady = (
  dishes: readonly PlannedDishSteps[],
  options: Omit<ScheduleOptions, 'readyAt'>,
): number => schedule(dishes, { ...options, readyAt: options.now }).readyAt;

/** How many ovens are needed at once: one per temperature that is too far from the others. */
function ovensFor(slots: readonly Slot[]): number {
  const known = slots.flatMap(({ step }) => step.ovenC ?? []).sort((a, b) => a - b);
  let count = 0;
  let lowest = Number.NEGATIVE_INFINITY;
  for (const value of known) {
    if (value - lowest <= SHARED_OVEN_C) continue;
    lowest = value;
    count += 1;
  }
  return Math.max(count, slots.length > 0 ? 1 : 0);
}

/** Times in which more burners or ovens are needed than there are. */
function collisions(
  slots: readonly Slot[],
  kind: 'burners' | 'ovens',
  available: number,
): ScheduleWarning[] {
  const using = slots.filter(({ step }) =>
    step.equipment.includes(kind === 'burners' ? 'burner' : 'oven'),
  );
  const moments = [...new Set(using.flatMap(({ start, end }) => [start, end]))].sort(
    (a, b) => a - b,
  );
  const found: { kind: typeof kind; from: number; to: number; keys: string[] }[] = [];
  for (const [index, from] of moments.slice(0, -1).entries()) {
    const to = moments[index + 1]!;
    const now = using.filter((slot) => slot.start < to && slot.end > from);
    if ((kind === 'burners' ? now.length : ovensFor(now)) <= available) continue;
    const keys = now.map(({ key }) => key);
    const last = found.at(-1);
    if (last?.to === from) {
      last.to = to;
      last.keys = [...new Set([...last.keys, ...keys])];
    } else found.push({ kind, from, to, keys });
  }
  return found;
}

/** Steps whose result waits longer than it can. */
function holds(slots: readonly Slot[], readyAt: number): ScheduleWarning[] {
  return slots.flatMap(({ key, dishId, step, end }): ScheduleWarning[] => {
    if (step.canHoldMin === null) return [];
    const next = slots.filter(
      (other) => other.dishId === dishId && other.step.dependsOn.includes(step.id),
    );
    const until = next.length > 0 ? Math.min(...next.map((slot) => slot.start)) : readyAt;
    const minutes = Math.round((until - end) / MINUTE);
    return minutes > step.canHoldMin
      ? [{ kind: 'hold', key, minutes, allowed: step.canHoldMin }]
      : [];
  });
}

/** The start that puts a planned step at another place in the list, on a full minute. */
export function pinFor(planned: readonly Slot[], from: number, to: number): number | null {
  const slot = planned[from];
  const other = planned[to];
  if (!slot || !other || from === to) return null;
  const start = to < from ? other.start - (slot.activeEnd - slot.start) : other.activeEnd;
  return Math.round(start / MINUTE) * MINUTE;
}
