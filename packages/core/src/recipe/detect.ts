import type { OvenMode, StepTimer, Temperature } from '@kirja/contracts';
import { textLanguage, type TextLanguage } from '../text';
import { parseQuantity, QUANTITY } from './numbers';
import type { UnitSystem } from './units';

export interface Found<T> {
  start: number;
  end: number;
  value: T;
}
export interface Duration {
  seconds: number;
  maxSeconds: number | null;
}

const MINUTE = 60;
const HOUR = 3600;
/** "Whisk and chill overnight" is mostly waiting, although it names some work. */
const NOBODY_WORKS_SO_LONG = 3 * HOUR;
const DAY = 86_400;

/** Order matters: longer spellings first. */
const timeUnits: [RegExp, number][] = [
  [/^(sekunden?|sek\.?|seconds?|secs?\.?|s)$/i, 1],
  [/^(minuten?|min\.?|minutes?|mins?\.?)$/i, MINUTE],
  [/^(stunden?|std\.?|stdn\.?|hours?|hrs?\.?|h)$/i, HOUR],
  [/^(tage?n?|days?)$/i, DAY],
];
const UNIT =
  '(?:sekunden?|sek\\.?|seconds?|secs?\\.?|minuten?|minutes?|mins?\\.?|stunden?|stdn?\\.?|hours?|hrs?\\.?|h|tage?n?|days?)(?![\\p{L}])';
const WORDS: [RegExp, Duration][] = [
  [/(?<!\p{L})(?:über nacht|overnight)(?!\p{L})/giu, { seconds: 8 * HOUR, maxSeconds: 12 * HOUR }],
  [
    /(?<!\p{L})(?:(?:eine|einer) )?(?:dreiviertelstunde)(?!\p{L})/giu,
    { seconds: 45 * MINUTE, maxSeconds: null },
  ],
  [
    /(?<!\p{L})(?:(?:eine|einer) )?(?:viertelstunde)(?!\p{L})/giu,
    { seconds: 15 * MINUTE, maxSeconds: null },
  ],
  [/(?<!\p{L})(?:quarter of an hour)(?!\p{L})/giu, { seconds: 15 * MINUTE, maxSeconds: null }],
  [
    /(?<!\p{L})(?:(?:eine|einer) halben? stunde|half an hour|half hour)(?!\p{L})/giu,
    { seconds: 30 * MINUTE, maxSeconds: null },
  ],
  [
    /(?<!\p{L})(?:(?:eineinhalb|anderthalb) stunden|(?:an|one) hour and a half)(?!\p{L})/giu,
    { seconds: 90 * MINUTE, maxSeconds: null },
  ],
  [
    /(?<!\p{L})(?:(?:eine|einer|1) stunde|(?:an|one) hour)(?!\p{L})/giu,
    { seconds: HOUR, maxSeconds: null },
  ],
  [
    /(?<!\p{L})(?:(?:eine|einer) minute|(?:a|one) minute)(?!\p{L})/giu,
    { seconds: MINUTE, maxSeconds: null },
  ],
];
const single = new RegExp(`(${QUANTITY})[\\s-]*(${UNIT})`, 'giu');

const unitSeconds = (unit: string) => timeUnits.find(([pattern]) => pattern.test(unit))![1];

/** Finds durations such as "15-20 Min.", "1 Std. 30 Min." or "über Nacht" with their position. */
export function detectDurations(text: string): Found<Duration>[] {
  const found: Found<Duration>[] = [];
  for (const match of text.matchAll(single)) {
    const quantity = parseQuantity(match[1]!);
    // "2 hours" as in "2 h" needs the number directly in front, "x 5 min" is fine as well.
    if (quantity === null || /[\d/.,]$/.test(text.slice(0, match.index))) continue;
    const factor = unitSeconds(match[2]!);
    const [min, max] =
      typeof quantity === 'number' ? [quantity, null] : [quantity.min, quantity.max];
    if (min <= 0) continue;
    found.push({
      start: match.index,
      end: match.index + match[0].length,
      value: {
        seconds: Math.round(min * factor),
        maxSeconds: max === null ? null : Math.round(max * factor),
      },
    });
  }
  for (const [pattern, value] of WORDS) {
    for (const match of text.matchAll(pattern)) {
      const [start, end] = [match.index, match.index + match[0].length];
      if (!found.some((other) => start < other.end && end > other.start)) {
        found.push({ start, end, value });
      }
    }
  }
  return joinParts(
    text,
    found.sort((a, b) => a.start - b.start),
  );
}

/** "1 Std. 30 Min." and "1 hour and 15 minutes" are one duration. */
function joinParts(text: string, found: Found<Duration>[]): Found<Duration>[] {
  const result: Found<Duration>[] = [];
  for (const next of found) {
    const last = result.at(-1);
    const between = last ? text.slice(last.end, next.start) : '';
    if (
      last &&
      /^\s*(?:und|and|,)?\s*$/i.test(between) &&
      last.value.maxSeconds === null &&
      next.value.maxSeconds === null &&
      last.value.seconds % HOUR === 0 &&
      next.value.seconds < HOUR
    ) {
      last.end = next.end;
      last.value = { seconds: last.value.seconds + next.value.seconds, maxSeconds: null };
    } else {
      result.push({ ...next });
    }
  }
  return result;
}

const temperature =
  /(\d{2,3})(?:\s*[-\u2010-\u2014]\s*(\d{2,3}))?\s*(?:°\s*([CF])?|grad(?:\s+(celsius|fahrenheit))?|degrees?(?:\s+(celsius|fahrenheit|[CF]))?)(?!\p{L})/giu;
const modes: [RegExp, OvenMode][] = [
  [
    /ober-?\s?\/?\s?(?:und\s+)?unterhitze|o\/u|conventional|top(?:\s*(?:and|\/)\s*)bottom/i,
    'top_bottom',
  ],
  [/umluft|heißluft|\bfan\b|convection/i, 'fan'],
  [/\bgrill(?:funktion|stufe)?\b|\bbroil/i, 'grill'],
];

/** Finds temperatures such as "180 °C Umluft" or "350°F", including the oven mode next to them. */
export function detectTemperatures(text: string): Found<Temperature>[] {
  const result: Found<Temperature>[] = [];
  for (const match of text.matchAll(temperature)) {
    let end = match.index + match[0].length;
    const letter = (match[3] ?? match[4] ?? match[5] ?? '').charAt(0).toUpperCase();
    const value = Number(match[2] ?? match[1]);
    // Without a letter, recipes mean Celsius unless an oven could not be that hot.
    const unit = letter === 'F' || (letter === '' && value > 300) ? 'F' : 'C';
    const after =
      /^[\s,(]*(?:bei\s+|with\s+|on\s+)?([\p{L}/-]+(?:\s*(?:und|and|\/)\s*[\p{L}-]+)?)\)?/u.exec(
        text.slice(end),
      );
    const before = text.slice(Math.max(0, match.index - 30), match.index);
    const next = after && modes.find(([pattern]) => pattern.test(after[1]!));
    if (next) end += after[0].length;
    const mode = next ?? modes.find(([pattern]) => pattern.test(before));
    result.push({
      start: match.index,
      end,
      value: { value, unit, ovenMode: mode?.[1] ?? null },
    });
  }
  return result;
}

/** Waiting or working: during active times the cook cannot do something else. */
const activeWork = {
  de: /\b(rühr|knet|schlag|brat|anbrat|anschwitz|dünst|röst|schwenk|wend|misch|mix|pürier)/i,
  en: /\b(stir|knead|whisk|whip|beat|fry|sauté|saute|toss|sear|toast|mix|blend)/i,
};
/** Short names for running timers, by what happens meanwhile. First match wins. */
const timerNames: Record<TextLanguage, [RegExp, string][]> = {
  de: [
    [/köchel|simmer/i, 'Köcheln'],
    [/schmor/i, 'Schmoren'],
    [/back(?!pulver|blech|papier|ofen|form)|gebacken/i, 'Backen'],
    [/\bgehen\b|aufgehen/i, 'Gehen'],
    [/ruhen|ruhe/i, 'Ruhen'],
    [/marinier|einlegen/i, 'Marinieren'],
    [/ziehen|quellen/i, 'Ziehen'],
    [/kühl|kalt stellen/i, 'Kühlen'],
    [/knet/i, 'Kneten'],
    [/schlag/i, 'Schlagen'],
    [/rühr/i, 'Rühren'],
    [/dämpf/i, 'Dämpfen'],
    [/dünst|anschwitz/i, 'Dünsten'],
    [/röst/i, 'Rösten'],
    [/grill/i, 'Grillen'],
    [/brat/i, 'Braten'],
    [/koch(?!topf|löffel)/i, 'Kochen'],
  ],
  en: [
    [/simmer/i, 'Simmer'],
    [/brais/i, 'Braise'],
    [/bak(?:e|ing)(?! (?:sheet|tray|paper|powder|soda|dish))/i, 'Bake'],
    [/\brise\b|proof|prove/i, 'Rise'],
    [/\brest/i, 'Rest'],
    [/marinat/i, 'Marinate'],
    [/steep|soak/i, 'Soak'],
    [/chill|cool|refrigerat/i, 'Chill'],
    [/knead/i, 'Knead'],
    [/whisk|whip|beat/i, 'Whisk'],
    [/stir/i, 'Stir'],
    [/steam/i, 'Steam'],
    [/sweat|saut/i, 'Sweat'],
    [/roast/i, 'Roast'],
    [/toast/i, 'Toast'],
    [/grill|broil/i, 'Grill'],
    [/fry|sear/i, 'Fry'],
    [/boil|cook/i, 'Cook'],
  ],
};

/** The clause around a duration says what happens during it. */
function clauseAround(text: string, { start, end }: { start: number; end: number }): string {
  const before = Math.max(...['.', ';', ','].map((sign) => lastClauseEnd(text, sign, start)));
  const rest = text.slice(end).search(/[.;,]\s|$/);
  return text.slice(before, end + rest);
}
function lastClauseEnd(text: string, sign: string, start: number): number {
  const index = text.slice(0, start).lastIndexOf(`${sign} `);
  return index + 1;
}

export function timerLabel(text: string, at: { start: number; end: number }, language: string) {
  const names = timerNames[textLanguage(language)];
  const clause = clauseAround(text, at);
  const match =
    names.find(([pattern]) => pattern.test(clause)) ??
    names.find(([pattern]) => pattern.test(text));
  return match?.[1] ?? '';
}

/**
 * Timers for an edited step. Known ones keep their id and what a person set, and timers that were
 * added by hand stay even though the text does not mention them.
 */
export function timersForStep(
  text: string,
  language: string,
  previousText: string,
  previous: readonly StepTimer[],
  newId: () => string,
): StepTimer[] {
  const unused = [...previous];
  const wasMentioned = new Set(
    detectDurations(previousText).map(({ value }) => `${value.seconds}/${value.maxSeconds}`),
  );
  const key = (timer: StepTimer) => `${timer.durationSec}/${timer.maxDurationSec}`;
  const known = new Set(previous.map(key));
  const found = detectDurations(text).flatMap((match): StepTimer[] => {
    const { seconds, maxSeconds } = match.value;
    const wanted = `${seconds}/${maxSeconds}`;
    const index = unused.findIndex((timer) => key(timer) === wanted);
    if (index >= 0) return [unused.splice(index, 1)[0]!];
    // Someone removed the timer although the text mentions the time.
    if (wasMentioned.has(wanted) && !known.has(wanted)) return [];
    const clause = clauseAround(text, match);
    return [
      {
        id: newId(),
        label: timerLabel(text, match, language),
        durationSec: seconds,
        maxDurationSec: maxSeconds,
        kind:
          seconds < NOBODY_WORKS_SO_LONG && activeWork[textLanguage(language)].test(clause)
            ? 'active'
            : 'passive',
      },
    ];
  });
  return [...found, ...unused.filter((timer) => !wasMentioned.has(key(timer)))];
}

export interface ShownTemperature extends Temperature {
  /** Set when the mode was converted, so that the recipe can say so. */
  original: Temperature | null;
}

const toCelsius = (fahrenheit: number) => ((fahrenheit - 32) * 5) / 9;
const toFahrenheit = (celsius: number) => (celsius * 9) / 5 + 32;

/** Temperature in the unit and oven mode a person uses. Fan ovens need about 20 °C less. */
export function showTemperature(
  temperature: Temperature,
  system: UnitSystem,
  ovenMode: OvenMode,
): ShownTemperature {
  const unit = system === 'imperial' ? 'F' : 'C';
  const { ovenMode: from } = temperature;
  const changesMode =
    from !== null && from !== ovenMode && from !== 'grill' && ovenMode !== 'grill';
  if (!changesMode && unit === temperature.unit) return { ...temperature, original: null };
  let celsius = temperature.unit === 'C' ? temperature.value : toCelsius(temperature.value);
  if (changesMode) celsius += ovenMode === 'fan' ? -20 : 20;
  const exact = unit === 'C' ? celsius : toFahrenheit(celsius);
  // Ovens have marks every 10 or 25 degrees, thermometers for meat and sugar are finer.
  const step = celsius < 120 ? 1 : unit === 'C' ? 10 : 25;
  return {
    value: Math.round(exact / step) * step,
    unit,
    ovenMode: changesMode ? ovenMode : from,
    original: temperature,
  };
}

/** "1 Std. 30 Min.", "45 Min." or "1 hr 30 min". */
export function formatDuration(seconds: number, language: string): string {
  const names =
    textLanguage(language) === 'de'
      ? { day: ['Tag', 'Tage'], hour: 'Std.', minute: 'Min.', second: 'Sek.' }
      : { day: ['day', 'days'], hour: 'hr', minute: 'min', second: 'sec' };
  if (seconds < MINUTE) return `${seconds} ${names.second}`;
  if (seconds >= 2 * DAY && seconds % DAY === 0) return `${seconds / DAY} ${names.day[1]}`;
  const minutes = Math.round(seconds / MINUTE);
  const hours = Math.floor(minutes / 60);
  return [
    ...(hours > 0 ? [`${hours} ${names.hour}`] : []),
    ...(minutes % 60 > 0 ? [`${minutes % 60} ${names.minute}`] : []),
  ].join(' ');
}
