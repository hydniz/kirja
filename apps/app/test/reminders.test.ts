import { describe, expect, test } from 'vitest';
import { aheadAlarms } from '@/features/reminders/ahead-alarms';
import { expiryAlarms } from '@/features/reminders/expiry-alarms';
import { listText } from '@/features/send/send-list';

const words = {
  title: 'Use up soon',
  today: (names: string) => `Today: ${names}.`,
  soon: (names: string) => `Two days: ${names}.`,
};

describe('reminders before something expires', () => {
  const items = [
    { id: 'milk', text: 'Milk', expiresOn: '2026-12-28' },
    { id: 'cream', text: 'Cream', expiresOn: '2026-12-30' },
    { id: 'rice', text: 'Rice', expiresOn: null },
    { id: 'old', text: 'Old cheese', expiresOn: '2026-12-01' },
    { id: 'jam', text: 'Jam', expiresOn: '2027-06-01' },
  ];

  test('come two days before and on the last day, at the chosen time', () => {
    const alarms = expiryAlarms(items, '2026-12-26', '07:30', words);
    expect(alarms.map(({ body }) => body)).toEqual([
      'Two days: Milk.',
      'Today: Milk. Two days: Cream.',
      'Today: Cream.',
    ]);
    const first = new Date(alarms[0]!.at);
    expect([first.getDate(), first.getHours(), first.getMinutes()]).toEqual([26, 7, 30]);
  });

  test('change their name when something is used up, so that the text is renewed', () => {
    const id = (list: typeof items) => expiryAlarms(list, '2026-12-28', '08:00', words)[0]!.id;
    expect(id(items)).not.toBe(id(items.filter((item) => item.id !== 'cream')));
  });
});

test('a shopping list as text', () => {
  const text = listText({
    title: 'Einkaufsliste',
    isChecklist: true,
    groups: [
      { name: 'Obst und Gemüse', items: [{ text: 'Zwiebeln', amount: '3' }] },
      { name: 'Kühlregal', items: [{ text: 'Milch', amount: '' }] },
    ],
  });
  expect(text).toBe('Einkaufsliste\n\nObst und Gemüse\n- 3 Zwiebeln\n\nKühlregal\n- Milch');
});

test('the plan of a week as text, without days nobody planned for', () => {
  const text = listText({
    title: 'Essensplan',
    isChecklist: false,
    groups: [
      { name: 'Montag', items: [] },
      { name: 'Dienstag', items: [{ label: 'Abend', text: 'Lasagne', amount: '4 Portionen' }] },
    ],
  });
  expect(text).toBe('Essensplan\n\nDienstag\n- Abend: Lasagne, 4 Portionen');
});

test('one reminder on the evening before, also about several dishes', () => {
  const dish = { recipeId: 'r', step: null, thaw: [] as string[] };
  const list = [
    { ...dish, id: 'a', title: 'Hummus', date: '2026-12-28', step: 'Soak the chickpeas.' },
    { ...dish, id: 'b', title: 'Ragù', date: '2026-12-28', thaw: ['Minced beef'] },
    { ...dish, id: 'c', title: 'Toast', date: '2026-12-30', thaw: ['Bread'] },
  ];
  const words = { title: 'For tomorrow', thaw: (names: string) => `Thaw: ${names}.` };
  const alarms = aheadAlarms(list, '18:30', words);
  expect(alarms.map(({ body }) => body)).toEqual([
    'Hummus: Soak the chickpeas.\nRagù: Thaw: Minced beef.',
    'Toast: Thaw: Bread.',
  ]);
  const at = new Date(alarms[0]!.at);
  expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([27, 18, 30]);
});
