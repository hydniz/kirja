import type { StepTimer } from '@kirja/contracts';
import { describe, expect, it } from 'vitest';
import {
  detectDurations,
  detectTemperatures,
  formatDuration,
  showTemperature,
  timersForStep,
} from './detect';
import { detectLanguage } from './detect-language';

const min = (from: number, to: number | null = null) => [from * 60, to === null ? null : to * 60];

describe('durations', () => {
  it.each([
    ['20 Minuten köcheln', '20 Minuten', min(20)],
    ['15–20 Min. backen', '15–20 Min.', min(15, 20)],
    ['15 bis 20 Min. backen', '15 bis 20 Min.', min(15, 20)],
    ['1 Std. ruhen lassen', '1 Std.', min(60)],
    ['1 Std. 30 Min. schmoren', '1 Std. 30 Min.', min(90)],
    ['1½ Stunden schmoren', '1½ Stunden', min(90)],
    ['über Nacht kühlen', 'über Nacht', min(480, 720)],
    ['eine halbe Stunde gehen lassen', 'eine halbe Stunde', min(30)],
    ['eine Stunde ruhen', 'eine Stunde', min(60)],
    ['eine Viertelstunde ziehen', 'eine Viertelstunde', min(15)],
    ['anderthalb Stunden garen', 'anderthalb Stunden', min(90)],
    ['30 Sekunden rösten', '30 Sekunden', [30, null]],
    ['3 Tage marinieren', '3 Tage', min(3 * 1440)],
    ['3-4 Tage marinieren', '3-4 Tage', min(3 * 1440, 4 * 1440)],
    ['simmer for 20 minutes', '20 minutes', min(20)],
    ['bake 25 to 30 mins', '25 to 30 mins', min(25, 30)],
    ['rest for 1 hour and 15 minutes', '1 hour and 15 minutes', min(75)],
    ['chill overnight', 'overnight', min(480, 720)],
    ['half an hour', 'half an hour', min(30)],
    ['an hour and a half', 'an hour and a half', min(90)],
    ['1.5 hours', '1.5 hours', min(90)],
  ])('%s', (text, part, value) => {
    const found = detectDurations(text);
    expect(found).toHaveLength(1);
    expect(text.slice(found[0]!.start, found[0]!.end)).toBe(part);
    expect([found[0]!.value.seconds, found[0]!.value.maxSeconds]).toEqual(value);
  });

  it.each([
    '2 Stangen Lauch',
    '500 g Mehl',
    '3 mittelgroße Zwiebeln',
    'auf Stufe 2 schalten',
    '4 high stacks',
  ])('ignores %s', (text) => expect(detectDurations(text)).toEqual([]));

  it('finds several in one step', () => {
    const text = '5 Minuten anbraten, dann 20 Minuten köcheln.';
    expect(detectDurations(text).map(({ value }) => value.seconds)).toEqual([300, 1200]);
  });
});

describe('temperatures', () => {
  it.each([
    ['bei 180 °C Umluft backen', '180 °C Umluft', 180, 'C', 'fan'],
    [
      'Ofen auf 200 °C Ober-/Unterhitze vorheizen',
      '200 °C Ober-/Unterhitze',
      200,
      'C',
      'top_bottom',
    ],
    ['Ofen auf 200° vorheizen', '200°', 200, 'C', null],
    ['auf 180 Grad vorheizen', '180 Grad', 180, 'C', null],
    ['Umluft 160 °C', '160 °C', 160, 'C', 'fan'],
    ['preheat to 350°F', '350°F', 350, 'F', null],
    ['preheat to 350 degrees', '350 degrees', 350, 'F', null],
    ['350 degrees Fahrenheit', '350 degrees Fahrenheit', 350, 'F', null],
    ['at 160 °C fan', '160 °C fan', 160, 'C', 'fan'],
    ['bei 240 °C Grill', '240 °C Grill', 240, 'C', 'grill'],
    ['Kerntemperatur 74 °C', '74 °C', 74, 'C', null],
  ])('%s', (text, part, value, unit, ovenMode) => {
    const found = detectTemperatures(text);
    expect(found).toHaveLength(1);
    expect(text.slice(found[0]!.start, found[0]!.end)).toBe(part);
    expect(found[0]!.value).toEqual({ value, unit, ovenMode });
  });

  it('converts oven mode and unit', () => {
    const top = { value: 200, unit: 'C', ovenMode: 'top_bottom' } as const;
    expect(showTemperature(top, 'metric', 'fan')).toMatchObject({ value: 180, ovenMode: 'fan' });
    expect(showTemperature(top, 'metric', 'fan').original).toEqual(top);
    expect(showTemperature(top, 'metric', 'top_bottom').original).toBeNull();
    expect(showTemperature(top, 'imperial', 'top_bottom')).toMatchObject({ value: 400, unit: 'F' });
    const us = { value: 350, unit: 'F', ovenMode: 'top_bottom' } as const;
    expect(showTemperature(us, 'metric', 'top_bottom')).toMatchObject({ value: 180, unit: 'C' });
    const core = { value: 74, unit: 'C', ovenMode: null } as const;
    expect(showTemperature(core, 'imperial', 'fan')).toMatchObject({ value: 165, unit: 'F' });
    const grill = { value: 240, unit: 'C', ovenMode: 'grill' } as const;
    expect(showTemperature(grill, 'metric', 'fan').original).toBeNull();
  });
});

describe('timers of a step', () => {
  let counter = 0;
  const newId = () => `t${(counter += 1)}`;
  const build = (text: string, before = '', previous: StepTimer[] = []) =>
    timersForStep(text, 'de', before, previous, newId);

  it('names them by what happens', () => {
    const timers = build('Zwiebeln 5 Minuten anbraten, dann 20 Minuten köcheln lassen.');
    expect(timers.map(({ label, kind }) => [label, kind])).toEqual([
      ['Braten', 'active'],
      ['Köcheln', 'passive'],
    ]);
    expect(build('Auf dem Backblech 30 Minuten gehen lassen.')[0]!.label).toBe('Gehen');
  });

  it('keeps known and manual timers, drops those that left the text', () => {
    const before = '10 Minuten backen, 5 Minuten ruhen lassen.';
    const [bake] = build(before);
    const manual: StepTimer = {
      id: 'manual',
      label: 'Wenden',
      durationSec: 420,
      maxDurationSec: null,
      kind: 'active',
    };
    const after = build('10 Minuten backen.', before, [...build(before), manual]);
    expect(after.map((timer) => timer.durationSec)).toEqual([600, 420]);
    expect(build('12 Minuten backen.', before, [bake!])[0]!.id).not.toBe(bake!.id);
  });

  it('does not bring back a timer that was removed by hand', () => {
    const before = '10 Minuten backen, 5 Minuten ruhen lassen.';
    const [bake] = build(before);
    const after = build(`${before} Servieren.`, before, [bake!]);
    expect(after).toEqual([bake]);
  });
});

it.each([
  [30, 'de', '30 Sek.'],
  [2700, 'de', '45 Min.'],
  [5400, 'de', '1 Std. 30 Min.'],
  [7200, 'en', '2 hr'],
  [259200, 'de', '3 Tage'],
])('formats %s in %s', (seconds, language, text) =>
  expect(formatDuration(seconds, language)).toBe(text),
);

it.each([
  ['Mehl mit Salz mischen und den Teig 10 Minuten kneten.', 'de'],
  ['Mix the flour with salt and knead the dough for 10 minutes.', 'en'],
  ['Sekoita vehnäjauhoja ja sokeria, lisää voita ja paista uunissa.', 'fi'],
  ['Mescolare la farina con il burro e lo zucchero.', 'it'],
  ['Mezclar la harina con el azúcar y dejar la masa en el horno.', 'es'],
  ['Mélanger la farine avec le sucre et les œufs.', 'fr'],
  ['Lasagne', null],
])('detects the language of "%s"', (text, language) => expect(detectLanguage(text)).toBe(language));
