import { expect, test } from 'vitest';
import { newDraft, followTotal, type Draft } from '@/features/recipes/editor/draft';

let next = 0;
const empty = newDraft('de', () => String(next++));
const type = (draft: Draft, times: Partial<Draft['times']>) =>
  followTotal(draft, { ...draft, times: { ...draft.times, ...times } });

test('the total time follows its parts', () => {
  const one = type(empty, { prepMin: '15' });
  expect(one.times.totalMin).toBe('15');
  const two = type(one, { passiveMin: '60' });
  expect(two.times.totalMin).toBe('75');
  expect(type(type(two, { prepMin: '' }), { passiveMin: '' }).times.totalMin).toBe('');
});

test('a total someone typed in stays until it is cleared', () => {
  const own = type(type(empty, { prepMin: '15' }), { totalMin: '40' });
  expect(type(own, { activeMin: '30' }).times.totalMin).toBe('40');
  const cleared = type(own, { totalMin: '' });
  expect(cleared.times.totalMin).toBe('');
  expect(type(cleared, { activeMin: '30' }).times.totalMin).toBe('45');
});
