/** Something that was checked off the shopping list. */
export interface CheckedOff {
  aisle: string;
  at: number;
  /** Two people in one store go their own ways. */
  by: string | null;
}

const MINUTE = 60_000;
/** After such a break it is another trip. The last one has to be over for as long. */
export const TRIP_BREAK = 30 * MINUTE;
/** Whoever checks everything off at once does it at home. */
const SHORTEST_TRIP = 2 * MINUTE;
const FEWEST_AISLES = 3;
/** One trip can be a detour. */
const TRIPS_NEEDED = 2;

/** Aisles of each trip in the order they were walked through. */
export function tripsOf(checked: readonly CheckedOff[], now: number): string[][] {
  const trips: CheckedOff[][] = [];
  for (const by of new Set(checked.map((item) => item.by))) {
    const own = checked.filter((item) => item.by === by).sort((a, b) => a.at - b.at);
    let trip: CheckedOff[] = [];
    for (const item of own) {
      const last = trip.at(-1);
      if (last && item.at - last.at > TRIP_BREAK) {
        trips.push(trip);
        trip = [];
      }
      trip.push(item);
    }
    if (trip.length > 0 && now - trip.at(-1)!.at > TRIP_BREAK) trips.push(trip);
  }
  return trips.flatMap((trip) => {
    if (trip.at(-1)!.at - trip[0]!.at < SHORTEST_TRIP) return [];
    const times = new Map<string, number[]>();
    for (const { aisle, at } of trip) times.set(aisle, [...(times.get(aisle) ?? []), at]);
    if (times.size < FEWEST_AISLES) return [];
    // The middle one, because a forgotten thing is fetched at the end.
    const middle = (list: number[]) => list[Math.floor((list.length - 1) / 2)]!;
    return [[...times].sort((a, b) => middle(a[1]) - middle(b[1])).map(([aisle]) => aisle)];
  });
}

/**
 * The order of the aisles as people really walk, or null when the one they have fits. Only what
 * at least two trips more did the other way round is moved, everything else stays where it is.
 */
export function learnOrder(
  order: readonly string[],
  trips: readonly (readonly string[])[],
): string[] | null {
  const votes = new Map<string, number>();
  for (const trip of trips) {
    trip.forEach((first, index) => {
      for (const second of trip.slice(index + 1)) {
        votes.set(`${first} ${second}`, (votes.get(`${first} ${second}`) ?? 0) + 1);
      }
    });
  }
  const isBefore = (first: string, second: string) =>
    (votes.get(`${first} ${second}`) ?? 0) - (votes.get(`${second} ${first}`) ?? 0) >= TRIPS_NEEDED;
  const wrongIn = (list: readonly string[]) =>
    list.reduce(
      (sum, first, index) =>
        sum + list.slice(index + 1).filter((second) => isBefore(second, first)).length,
      0,
    );
  let best = [...order];
  let wrong = wrongIn(best);
  if (wrong === 0) return null;
  // Every round moves one aisle to where it leaves the fewest contradictions.
  for (;;) {
    let next: { list: string[]; wrong: number } | null = null;
    for (const aisle of best) {
      const rest = best.filter((other) => other !== aisle);
      for (let place = 0; place <= rest.length; place++) {
        const list = [...rest.slice(0, place), aisle, ...rest.slice(place)];
        const left = wrongIn(list);
        if (left < (next?.wrong ?? wrong)) next = { list, wrong: left };
      }
    }
    if (!next) break;
    ({ list: best, wrong } = next);
  }
  return best.join() === order.join() ? null : best;
}
