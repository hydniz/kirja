import { addDays } from '@kirja/core';

export interface CalendarEntry {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  title: string;
  description: string;
  url: string | null;
  updatedAt: number;
}

const FOLD_AT = 75;
const LATEST = Date.UTC(2100, 0);

/** Line breaks, commas and semicolons would otherwise end a value or start a new property. */
const escaped = (text: string) =>
  text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[;,]/g, (sign) => `\\${sign}`);

/** Lines have at most 75 bytes, the rest continues after a space. Letters are never cut apart. */
function folded(line: string): string {
  const parts: string[] = [];
  let part = '';
  let bytes = 0;
  for (const letter of line) {
    const size = Buffer.byteLength(letter);
    if (bytes + size > FOLD_AT) {
      parts.push(part);
      part = ' ';
      bytes = 1;
    }
    part += letter;
    bytes += size;
  }
  return [...parts, part].join('\r\n');
}

const dayText = (date: string) => date.replaceAll('-', '');
/** Devices write these moments, and their clocks can say anything. */
const momentText = (millis: number) =>
  new Date(Math.min(millis, LATEST)).toISOString().replace(/[-:]|\.\d+/g, '');

/** A calendar file (RFC 5545) with one event for every dish, all day long. */
export function calendarFile(name: string, entries: readonly CalendarEntry[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kirja//Plan//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `NAME:${escaped(name)}`,
    `X-WR-CALNAME:${escaped(name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    ...entries.flatMap(({ id, date, title, description, url, updatedAt }) => [
      'BEGIN:VEVENT',
      `UID:${id}@kirja`,
      `DTSTAMP:${momentText(updatedAt)}`,
      `DTSTART;VALUE=DATE:${dayText(date)}`,
      `DTEND;VALUE=DATE:${dayText(addDays(date, 1))}`,
      `SUMMARY:${escaped(title)}`,
      ...(description ? [`DESCRIPTION:${escaped(description)}`] : []),
      ...(url ? [`URL:${url}`] : []),
      // A dish does not make anyone busy.
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];
  return `${lines.map(folded).join('\r\n')}\r\n`;
}
