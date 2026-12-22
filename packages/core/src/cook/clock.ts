const pad = (value: number) => String(value).padStart(2, '0');

/** Reads "19:30", "1930", "7.5" or "19" as a time of day, null for anything else. */
export function parseClock(text: string): string | null {
  const match = /^(\d{1,2})(?:[:.](\d{1,2})|(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? match[3] ?? 0);
  return hours < 24 && minutes < 60 ? `${pad(hours)}:${pad(minutes)}` : null;
}

/** Moves a time of day, around midnight if needed. */
export function shiftClock(time: string, minutes: number): string {
  const [hours, rest] = time.split(':').map(Number);
  const total = (((hours! * 60 + rest! + minutes) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** The time of day of a moment, where the person is. */
export function clockOf(millis: number): string {
  const date = new Date(millis);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The moment of a day (YYYY-MM-DD) and a time of day, where the person is. */
export function momentOf(day: string, time: string): number {
  return new Date(`${day}T${time}:00`).getTime();
}
