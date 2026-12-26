import { expect, test } from 'vitest';
import { repair } from '../src/ai/repair';

// All of these answers came from real models.
test('ids lose the brackets of the prompt, other texts keep theirs', () => {
  const change = { target: 'step', targetId: '[s2]', action: 'change', text: '[fein] hacken' };
  expect(repair('tidy_recipe', {} as never, { changes: [change], fields: [] })).toEqual({
    changes: [{ ...change, targetId: 's2' }],
    fields: [],
  });
});

test('a whole sentence is not looked for as the name of a dish', () => {
  const text = 'Etwas Schnelles ohne Fleisch';
  const search = (value: string) =>
    repair('search_words', { text, categories: [], language: 'de' }, { search: value });
  expect(search('etwas schnelles ohne fleisch')).toEqual({ search: '' });
  expect(search('Lasagne')).toEqual({ search: 'Lasagne' });
  expect(
    repair('search_words', { text: 'Pasta', categories: [], language: 'de' }, { search: 'pasta' }),
  ).toEqual({ search: 'pasta' });
});

test('a receipt has no deposit', () => {
  const item = (printed: string) => ({ printed, text: printed });
  const answer = { items: [item('BIO MILCH 1L'), item('PFAND 0,25 EUR')] };
  expect(repair('receipt_photo', {} as never, answer)).toEqual({ items: [item('BIO MILCH 1L')] });
});

test('a step that was split into work and waiting becomes one again', () => {
  const step = { kind: 'active', dependsOn: [], canHoldMin: null };
  const answer = {
    steps: [
      { ...step, id: 's1', minutes: null, equipment: ['mixer'] },
      { ...step, id: 's1', minutes: 20, equipment: [], kind: 'passive', dependsOn: ['s1'] },
      { ...step, id: 's2', minutes: 4, equipment: ['burner'], dependsOn: ['[s1]'] },
    ],
  };
  expect(repair('infer_step_structure', {} as never, answer)).toEqual({
    steps: [
      { ...step, id: 's1', minutes: 20, equipment: ['mixer'], kind: 'passive' },
      { ...step, id: 's2', minutes: 4, equipment: ['burner'], dependsOn: ['s1'] },
    ],
  });
});

test('a date on a package has to be possible', () => {
  const year = new Date().getFullYear() + 1;
  const dates = [`${year}-06-14`, `${year}-02-31`, `${year}-06`, `${year + 40}-01-01`, null];
  const answer = { items: dates.map((expiresOn) => ({ text: 'Milk', expiresOn })) };
  expect(repair('pantry_photo', {} as never, answer)).toEqual({
    items: [`${year}-06-14`, null, null, null, null].map((expiresOn) => ({
      text: 'Milk',
      expiresOn,
    })),
  });
});
