import type { Deviation, IngredientLine, Step } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import type { RecipeContent } from '../recipe/content';
import { applyDeviations, effortCheck, repeatedDeviations } from './deviations';
import {
  extend,
  formatClock,
  isInRange,
  offersQuickExtend,
  orderTimers,
  pause,
  remainingSec,
  restart,
  resume,
  type Timer,
} from './timers';

const NOW = 1_800_000_000_000;
const timer = (changes: Partial<Timer> = {}) =>
  ({
    id: 't',
    state: 'running',
    startedAt: NOW,
    endsAt: NOW + 600_000,
    durationSec: 600,
    rangeMinSec: null,
    remainingSecWhenPaused: null,
    ...changes,
  }) as Timer;

describe('timers', () => {
  test('a pause keeps the rest, however long it takes', () => {
    const paused = { ...timer(), ...pause(timer(), NOW + 60_000) };
    expect(remainingSec(paused, NOW + 9_000_000)).toBe(540);
    const later = NOW + 3_600_000;
    expect(remainingSec({ ...paused, ...resume(paused, later) }, later + 40_000)).toBe(500);
  });

  test('extending adds to the rest, a ringing timer starts with the added time', () => {
    const running = timer();
    expect(remainingSec({ ...running, ...extend(running, 5, NOW) }, NOW)).toBe(900);
    const paused = { ...running, ...pause(running, NOW) };
    expect(remainingSec({ ...paused, ...extend(paused, 1, NOW) }, NOW)).toBe(660);
    const rang = NOW + 700_000;
    expect(remainingSec({ ...running, ...extend(running, 2, rang) }, rang)).toBe(120);
    expect(remainingSec({ ...running, ...restart(running, rang) }, rang)).toBe(600);
  });

  test('a range speaks up at its lower end, the last minute offers more time', () => {
    const range = timer({ rangeMinSec: 480 });
    expect([470, 480, 599, 600].map((s) => isInRange(range, NOW + s * 1000))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(offersQuickExtend(timer(), NOW + 500_000)).toBe(false);
    expect(offersQuickExtend(timer(), NOW + 545_000)).toBe(true);
  });

  test('ringing first, then by end, then paused, dismissed ones are gone', () => {
    const list = [
      timer({ id: 'paused', state: 'paused', remainingSecWhenPaused: 5 }),
      timer({ id: 'late' }),
      timer({ id: 'soon', endsAt: NOW + 1000 }),
      timer({ id: 'gone', state: 'dismissed' }),
      timer({ id: 'rings', endsAt: NOW - 1 }),
    ];
    expect(orderTimers(list, NOW).map(({ id }) => id)).toEqual(['rings', 'soon', 'late', 'paused']);
  });

  test('the clock shows hours only when there are some', () => {
    expect([0, 65, 3600, 3905].map(formatClock)).toEqual(['0:00', '1:05', '1:00:00', '1:05:05']);
  });
});

const line = (id: string, quantity: number) =>
  ({
    id,
    quantity,
    unit: 'g',
    displayName: id,
    ingredientId: 'x',
    preparation: 'soft',
  }) as unknown as IngredientLine;
const content = {
  notes: 'Old',
  ingredientGroups: [{ name: '', items: [line('butter', 75), line('sugar', 50)] }],
  steps: [
    {
      id: 'bake',
      text: 'Bake',
      timers: [{ id: 'oven', durationSec: 900, maxDurationSec: 1200 }],
      temperature: { value: 225, unit: 'C', mode: 'conventional' },
    } as unknown as Step,
  ],
} as unknown as RecipeContent;
const deviation = (kind: Deviation['kind'], targetId: string | null, to: unknown, more = {}) =>
  ({ id: 'd', kind, targetId, timerId: null, from: null, to, note: null, ...more }) as Deviation;

describe('changes while cooking', () => {
  test('become part of the recipe', () => {
    const next = applyDeviations(
      content,
      [
        deviation('quantity_change', 'butter', { quantity: 100, unit: 'g' }),
        deviation('substitution', 'sugar', { displayName: 'honey', quantity: null, unit: null }),
        deviation('addition', null, { displayName: 'salt', quantity: 1, unit: 'pinch' }),
        deviation('time_change', 'bake', { durationSec: 720 }, { timerId: 'oven' }),
        deviation('temperature_change', 'bake', { value: 200, unit: 'C' }),
        deviation('free_text', null, null, { note: 'Turn once' }),
      ],
      () => 'new',
    );
    expect(next.ingredientGroups[0]!.items).toMatchObject([
      { id: 'butter', quantity: 100, preparation: 'soft' },
      { displayName: 'honey', quantity: 50, unit: 'g', ingredientId: null, preparation: null },
      { id: 'new', displayName: 'salt', quantity: 1 },
    ]);
    expect(next.steps[0]).toMatchObject({
      timers: [{ durationSec: 720, maxDurationSec: null }],
      temperature: { value: 200, mode: 'conventional' },
    });
    expect(next.notes).toBe('Old\n\nTurn once');
    const without = applyDeviations(content, [deviation('omission', 'sugar', null)], () => '');
    expect(without.ingredientGroups[0]!.items).toHaveLength(1);
    expect(content.ingredientGroups[0]!.items[0]!.quantity).toBe(75);
  });

  test('are noticed when they repeat in the same direction', () => {
    const butter = (quantity: number) =>
      deviation(
        'quantity_change',
        'butter',
        { quantity, unit: 'g' },
        { from: { quantity: 75, unit: 'g' } },
      );
    expect(repeatedDeviations([[butter(100)], [], [butter(90)]])).toMatchObject([
      { count: 2, deviation: { to: { quantity: 100 } } },
    ]);
    expect(repeatedDeviations([[butter(100)], [butter(50)]])).toEqual([]);
    expect(repeatedDeviations([[butter(100)]])).toEqual([]);
    expect(repeatedDeviations([[butter(100)], [], [], [], [], [butter(100)]])).toEqual([]);
  });

  test('measured time needs two logs that clearly differ', () => {
    expect(effortCheck(20, [40 * 60, 44 * 60])).toEqual({ statedMin: 20, measuredMin: 40 });
    expect(effortCheck(20, [40 * 60])).toBeNull();
    expect(effortCheck(20, [21 * 60, 23 * 60])).toBeNull();
    expect(effortCheck(null, [40 * 60, 44 * 60])).toBeNull();
  });
});
