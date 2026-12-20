/**
 * Hybrid logical clock. A stamp sorts as plain text: wall time, then a counter for writes within
 * the same millisecond, then the node so that two devices never produce the same stamp.
 */
export interface HlcParts {
  time: number;
  counter: number;
  node: string;
}

const TIME_DIGITS = 14;
const COUNTER_DIGITS = 5;
const MAX_COUNTER = 10 ** COUNTER_DIGITS - 1;
const PATTERN = /^(\d{14})-(\d{5})-([A-Za-z0-9]{1,40})$/;

export function formatHlc({ time, counter, node }: HlcParts): string {
  return `${String(time).padStart(TIME_DIGITS, '0')}-${String(counter).padStart(COUNTER_DIGITS, '0')}-${node}`;
}

export function parseHlc(stamp: string): HlcParts | null {
  const match = PATTERN.exec(stamp);
  if (!match) return null;
  return { time: Number(match[1]), counter: Number(match[2]), node: match[3]! };
}

export function compareHlc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Stamps further ahead than this come from a wrong clock and are not followed. */
export const MAX_CLOCK_DRIFT_MS = 5 * 60 * 1000;

export class HybridClock {
  private time = 0;
  private counter = 0;
  private offset = 0;

  constructor(
    private readonly node: string,
    private readonly now: () => number,
    last?: string | null,
  ) {
    const parts = last ? parseHlc(last) : null;
    if (parts) this.advance(parts);
  }

  /** Stamp for a local write. Always greater than every stamp created or received before. */
  next(): string {
    const wall = this.wallTime();
    if (wall > this.time) {
      this.time = wall;
      this.counter = 0;
    } else if (this.counter < MAX_COUNTER) {
      this.counter += 1;
    } else {
      this.time += 1;
      this.counter = 0;
    }
    return formatHlc({ time: this.time, counter: this.counter, node: this.node });
  }

  /** Makes sure later local writes win over a stamp received from elsewhere. */
  receive(stamp: string): void {
    const parts = parseHlc(stamp);
    if (parts && parts.time <= this.wallTime() + MAX_CLOCK_DRIFT_MS) this.advance(parts);
  }

  /** Corrects a device whose clock is wrong, using the time the server reported. */
  syncWith(serverTime: number): void {
    const offset = serverTime - this.now();
    // Small differences are network latency.
    this.offset = Math.abs(offset) > 2000 ? offset : 0;
    // After a clock that ran ahead was corrected, new stamps must not stay in the future.
    if (this.time > this.wallTime() + MAX_CLOCK_DRIFT_MS) {
      this.time = this.wallTime();
      this.counter = 0;
    }
  }

  wallTime(): number {
    return this.now() + this.offset;
  }

  private advance({ time, counter }: HlcParts): void {
    if (time > this.time || (time === this.time && counter > this.counter)) {
      this.time = time;
      this.counter = counter;
    }
  }
}
