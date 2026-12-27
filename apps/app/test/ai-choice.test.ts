import { ALL_AI_FEATURES, aiGroupOf, aiGroups, aiTasks, isAiGroupOn } from '@kirja/contracts';
import { expect, test } from 'vitest';
import { withAi, withAiGroup } from '@/features/ai/ai-choice';

const on = (disabled: readonly string[]) =>
  aiGroups.filter((group) => isAiGroupOn(disabled, group));

test('every task belongs to a group', () => {
  for (const task of aiTasks) expect(aiGroups).toContain(aiGroupOf[task]);
});

test('one group goes off without the others', () => {
  const disabled = withAiGroup([], 'photos', false);
  expect(on(disabled)).toEqual(aiGroups.filter((group) => group !== 'photos'));
  expect(on(withAiGroup(disabled, 'photos', true))).toEqual([...aiGroups]);
});

test('turning everything off and on again remembers the groups', () => {
  const some = withAiGroup([], 'photos', false);
  const off = withAi(some, false);
  expect(on(off)).toEqual([]);
  expect(on(withAi(off, true))).toEqual(on(some));
});

test('without the last group everything is off, and comes back as a whole', () => {
  const off = aiGroups.reduce<string[]>((list, group) => withAiGroup(list, group, false), []);
  expect(off).toEqual([ALL_AI_FEATURES]);
  expect(on(withAi(off, true))).toEqual([...aiGroups]);
});
