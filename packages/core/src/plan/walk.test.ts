import { describe, expect, test } from 'vitest';
import { learnOrder, tripsOf, type CheckedOff } from './walk';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** One aisle every two minutes. */
const walk = (day: number, aisles: string[], by = 'mia'): CheckedOff[] =>
  aisles.map((aisle, index) => ({ aisle, at: day * DAY + index * 2 * MINUTE, by }));

describe('trips through a store', () => {
  test('are told apart by time and person', () => {
    const checked = [
      ...walk(1, ['produce', 'bakery', 'dairy']),
      ...walk(1, ['dairy', 'frozen', 'produce'], 'ben'),
      ...walk(2, ['bakery', 'produce', 'frozen']),
    ];
    expect(tripsOf(checked, 3 * DAY)).toEqual([
      ['produce', 'bakery', 'dairy'],
      ['bakery', 'produce', 'frozen'],
      ['dairy', 'frozen', 'produce'],
    ]);
  });

  test('count once they are over, and not when all was checked off at home', () => {
    const now = walk(1, ['produce', 'bakery', 'dairy']);
    expect(tripsOf(now, now.at(-1)!.at + 5 * MINUTE)).toEqual([]);
    const atOnce = now.map((item, index) => ({ ...item, at: DAY + index * 1000 }));
    expect(tripsOf(atOnce, 3 * DAY)).toEqual([]);
    expect(tripsOf(walk(1, ['produce', 'dairy']), 3 * DAY)).toEqual([]);
  });

  test('a forgotten thing does not move its aisle to the end', () => {
    const trip = walk(1, ['produce', 'produce', 'bakery', 'dairy', 'produce']);
    expect(tripsOf(trip, 3 * DAY)).toEqual([['produce', 'bakery', 'dairy']]);
  });
});

describe('the order of a store', () => {
  const order = ['produce', 'bakery', 'dairy', 'spices', 'frozen'];

  test('follows what was done the other way twice', () => {
    const trip = ['bakery', 'dairy', 'produce'];
    expect(learnOrder(order, [trip])).toBeNull();
    expect(learnOrder(order, [trip, trip])).toEqual([
      'bakery',
      'dairy',
      'produce',
      'spices',
      'frozen',
    ]);
  });

  test('stays when trips agree with it or with nothing', () => {
    expect(learnOrder(order, [order, order])).toBeNull();
    const there = ['bakery', 'produce', 'dairy'];
    const back = ['dairy', 'produce', 'bakery'];
    expect(learnOrder(order, [there, back, there, back])).toBeNull();
  });
});
