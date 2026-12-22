import type { Step, StepTimer } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import { parseClock, shiftClock } from './clock';
import {
  changesFromStructure,
  earliestReady,
  pinFor,
  planSteps,
  runningStep,
  schedule,
  slotKey,
  type ScheduleOptions,
} from './schedule';
import type { Timer } from './timers';

const MINUTE = 60_000;
const at = (minutes: number) => minutes * MINUTE;
const timer = (kind: StepTimer['kind'], min: number, max: number | null = null): StepTimer => ({
  id: `${kind}${min}`,
  label: '',
  durationSec: min * 60,
  maxDurationSec: max === null ? null : max * 60,
  kind,
});
const step = (id: string, over: Partial<Step> = {}): Step => ({
  id,
  text: id,
  ingredientLineIds: [],
  mediaIds: [],
  timers: [],
  temperature: null,
  dependsOnStepIds: null,
  canHoldMin: null,
  equipment: [],
  ...over,
});
const work = (id: string, minutes: number, over: Partial<Step> = {}) =>
  step(id, { timers: [timer('active', minutes)], ...over });
/** Three minutes of work, then waiting. */
const wait = (id: string, minutes: number, over: Partial<Step> = {}) =>
  step(id, { timers: [timer('passive', minutes)], ...over });
const dish = (id: string, ...steps: Step[]) => ({ id, steps: planSteps(steps) });
const options = (over: Partial<ScheduleOptions> = {}): ScheduleOptions => ({
  readyAt: at(120),
  now: 0,
  cooks: 1,
  burners: 4,
  ovens: 1,
  ...over,
});
const times = (result: ReturnType<typeof schedule>) =>
  Object.fromEntries(
    result.slots.map(({ key, start, end }) => [key, [start / MINUTE, end / MINUTE]]),
  );

describe('planSteps', () => {
  test('uses the end of a range and keeps its start', () => {
    const [plan] = planSteps([wait('a', 15, { timers: [timer('passive', 15, 20)] })]);
    expect(plan).toMatchObject({ activeSec: 180, passiveSec: 1200, passiveMinSec: 900 });
  });
  test('estimates steps without a time and says so', () => {
    expect(planSteps([step('a')])[0]).toMatchObject({ activeSec: 300, isEstimated: true });
    expect(planSteps([step('a')], { a: { activeSec: 60 } })[0]).toMatchObject({
      activeSec: 60,
      isEstimated: false,
    });
  });
  test('waits for the step before unless the recipe says otherwise', () => {
    const plans = planSteps([
      step('a'),
      step('b'),
      step('c', { dependsOnStepIds: [] }),
      step('d', { dependsOnStepIds: ['a', 'later', 'e'] }),
      step('e'),
    ]);
    expect(plans.map((plan) => plan.dependsOn)).toEqual([[], ['a'], [], ['a'], ['d']]);
  });
  test('reads the oven from its temperature', () => {
    const temperature = { value: 180, unit: 'C', ovenMode: 'fan' } as const;
    expect(planSteps([step('a', { temperature })])[0]).toMatchObject({
      equipment: ['oven'],
      ovenC: 200,
    });
  });
});

describe('schedule', () => {
  test('ends one dish at the wished time', () => {
    const result = schedule([dish('a', work('cut', 10), wait('boil', 20))], options());
    expect(times(result)).toEqual({ 'a/cut': [87, 97], 'a/boil': [97, 120] });
    expect(result).toMatchObject({ readyAt: at(120), warnings: [] });
  });

  test('lets one cook work on one thing at a time', () => {
    const dishes = [dish('a', work('x', 10)), dish('b', work('y', 10))];
    expect(times(schedule(dishes, options()))).toEqual({ 'b/y': [100, 110], 'a/x': [110, 120] });
    expect(times(schedule(dishes, options({ cooks: 2 })))).toEqual({
      'a/x': [110, 120],
      'b/y': [110, 120],
    });
  });

  test('works on another dish while one cooks', () => {
    const dishes = [dish('a', wait('rice', 30)), dish('b', work('salad', 10))];
    expect(times(schedule(dishes, options()))).toEqual({
      'a/rice': [87, 120],
      'b/salad': [110, 120],
    });
  });

  test('plans steps at the same time that do not need each other', () => {
    const recipe = dish(
      'a',
      wait('oven', 30),
      wait('sauce', 10, { dependsOnStepIds: [] }),
      work('serve', 2, { dependsOnStepIds: ['oven', 'sauce'] }),
    );
    expect(times(schedule([recipe], options()))).toEqual({
      'a/oven': [85, 118],
      'a/sauce': [105, 118],
      'a/serve': [118, 120],
    });
  });

  test('puts what cannot wait closest to the meal', () => {
    const dishes = [
      dish('a', wait('roast', 60), work('carve', 10, { canHoldMin: 20 })),
      dish('b', work('steak', 10, { canHoldMin: 2 })),
    ];
    const result = schedule(dishes, options());
    expect(times(result)).toMatchObject({ 'b/steak': [110, 120], 'a/carve': [100, 110] });
    expect(result.warnings).toEqual([]);
  });

  test('says when food waits too long', () => {
    const dishes = [
      dish('a', work('steak', 10, { canHoldMin: 2 })),
      dish('b', work('fish', 10, { canHoldMin: 2 })),
    ];
    expect(schedule(dishes, options()).warnings).toEqual([
      { kind: 'hold', key: 'b/fish', minutes: 10, allowed: 2 },
    ]);
  });

  test('tells when there is not enough time and begins now', () => {
    const dishes = [dish('a', work('cut', 10), wait('boil', 57)), dish('b', work('salad', 5))];
    const result = schedule(dishes, options({ readyAt: at(30) }));
    expect(result.readyAt).toBe(at(70));
    expect(result.warnings).toEqual([{ kind: 'late', readyAt: at(70) }]);
    // The salad moves with the meal.
    expect(times(result)).toMatchObject({ 'a/cut': [0, 10], 'b/salad': [65, 70] });
    expect(earliestReady(dishes, options())).toBe(at(70));
  });

  test('warns about too few burners only while they are missing', () => {
    const burner = { equipment: ['burner'] as Step['equipment'] };
    const dishes = [dish('a', wait('rice', 17, burner)), dish('b', wait('dal', 27, burner))];
    const result = schedule(dishes, options({ burners: 1 }));
    expect(result.warnings).toEqual([
      { kind: 'burners', from: at(100), to: at(120), keys: ['b/dal', 'a/rice'] },
    ]);
    expect(schedule(dishes, options({ burners: 2 })).warnings).toEqual([]);
  });

  test('shares an oven only at about the same temperature', () => {
    const baked = (id: string, value: number, ovenMode: 'fan' | 'top_bottom') =>
      dish(id, wait('bake', 20, { temperature: { value, unit: 'C', ovenMode } }));
    const kinds = (dishes: Parameters<typeof schedule>[0], ovens = 1) =>
      schedule(dishes, options({ ovens })).warnings.map((warning) => warning.kind);
    expect(kinds([baked('a', 200, 'top_bottom'), baked('b', 180, 'fan')])).toEqual([]);
    expect(kinds([baked('a', 200, 'top_bottom'), baked('b', 160, 'top_bottom')])).toEqual([
      'ovens',
    ]);
    expect(kinds([baked('a', 200, 'top_bottom'), baked('b', 160, 'top_bottom')], 2)).toEqual([]);
  });

  test('follows what already happened', () => {
    const dishes = [dish('a', work('cut', 10), wait('boil', 20), work('serve', 5))];
    const running = new Map([
      [slotKey('a', 'boil'), { startedAt: at(100), activeEnd: at(103), end: at(130) }],
    ]);
    const done = new Set([slotKey('a', 'cut')]);
    const result = schedule(dishes, options({ now: at(110), running, done }));
    expect(result.slots.map(({ key, state }) => [key, state])).toEqual([
      ['a/boil', 'running'],
      ['a/serve', 'planned'],
    ]);
    expect(result.readyAt).toBe(at(135));
  });

  test('keeps a start someone chose and moves the rest around it', () => {
    const dishes = [dish('a', work('x', 10)), dish('b', work('y', 10))];
    const pins = { [slotKey('a', 'x')]: at(50) };
    expect(times(schedule(dishes, options({ pins })))).toEqual({
      'a/x': [50, 60],
      'b/y': [110, 120],
    });
  });

  test('a chosen start never comes before what it needs', () => {
    const dishes = [dish('a', work('x', 10), work('y', 10))];
    const pins = { [slotKey('a', 'y')]: at(5) };
    const result = times(schedule(dishes, options({ pins, now: 0 })));
    expect(result['a/y']![0]).toBe(result['a/x']![1]);
  });

  test('an empty plan is ready as wished', () => {
    expect(schedule([], options())).toEqual({ slots: [], readyAt: at(120), warnings: [] });
  });
});

describe('runningStep', () => {
  const plan = { activeSec: 180, passiveSec: 1200 };
  const running = {
    state: 'running',
    startedAt: at(2),
    endsAt: at(22),
    remainingSecWhenPaused: null,
    durationSec: 1200,
  } as Timer;
  test('counts work and waiting before a timer runs', () => {
    expect(runningStep(plan, 0, [], 1200, at(1))).toEqual({
      startedAt: 0,
      activeEnd: at(3),
      end: at(23),
    });
    expect(runningStep(plan, 0, [], 1200, at(10)).end).toBe(at(30));
  });
  test('follows its timer and what is still to come', () => {
    expect(runningStep(plan, 0, [running], 300, at(12))).toEqual({
      startedAt: 0,
      activeEnd: at(2),
      end: at(27),
    });
  });
  test('keeps the cook busy during active timers', () => {
    const kneading = { ...running, durationSec: 600, endsAt: at(12) } as Timer;
    const result = runningStep({ activeSec: 600, passiveSec: 0 }, 0, [kneading], 0, at(5));
    expect(result).toMatchObject({ activeEnd: at(12), end: at(12) });
  });
});

test('changesFromStructure fills only what the recipe leaves open', () => {
  const steps = [wait('a', 20), step('b'), step('c', { dependsOnStepIds: [], canHoldMin: 5 })];
  const entry = { dependsOn: ['a'], canHoldMin: 10, equipment: ['burner' as const] };
  const changes = changesFromStructure(steps, [
    { id: 'a', kind: 'passive', minutes: 99, ...entry, dependsOn: [] },
    { id: 'b', kind: 'passive', minutes: 30, ...entry },
    { id: 'c', kind: 'active', minutes: null, ...entry },
  ]);
  expect(changes.a).toEqual({ dependsOn: [], canHoldMin: 10, equipment: ['burner'] });
  expect(changes.b).toMatchObject({ activeSec: 180, passiveSec: 1800, dependsOn: ['a'] });
  expect(changes.c).toEqual({ equipment: ['burner'] });
});

test.each([
  ['19:30', '19:30'],
  ['1930', '19:30'],
  ['7.5', '07:05'],
  ['19', '19:00'],
  ['24:00', null],
  ['12:60', null],
  ['abend', null],
])('parseClock reads %s', (text, expected) => {
  expect(parseClock(text)).toBe(expected);
});

test('shiftClock goes around midnight', () => {
  expect(shiftClock('23:50', 15)).toBe('00:05');
  expect(shiftClock('00:05', -15)).toBe('23:50');
});

test('pinFor places a step before or after another one', () => {
  const dishes = [dish('a', work('x', 10)), dish('b', work('y', 5)), dish('c', work('z', 5))];
  const { slots } = schedule(dishes, options());
  const [first, , last] = slots;
  expect(pinFor(slots, 2, 0)).toBe(first!.start - (last!.activeEnd - last!.start));
  expect(pinFor(slots, 0, 2)).toBe(last!.activeEnd);
  expect(pinFor(slots, 1, 1)).toBeNull();
});
