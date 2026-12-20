import { ApiError } from '../errors';

interface Entry {
  failures: number;
  blockedUntil: number;
  lastFailure: number;
}

const FORGET_AFTER_MS = 60 * 60 * 1000;
const MAX_DELAY_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 10_000;

/** Blocks a key for twice as long after every failure beyond the free ones. */
export class FailureLimiter {
  private readonly entries = new Map<string, Entry>();

  constructor(
    private readonly freeFailures: number,
    private readonly now: () => number = Date.now,
  ) {}

  check(key: string): void {
    const entry = this.entries.get(key);
    if (!entry || entry.blockedUntil <= this.now()) return;
    const retryAfter = Math.ceil((entry.blockedUntil - this.now()) / 1000);
    throw new ApiError('rate_limited', 'Too many failed attempts', { retryAfter });
  }

  fail(key: string): void {
    const now = this.now();
    const known = this.entries.get(key);
    const failures = known && now - known.lastFailure < FORGET_AFTER_MS ? known.failures + 1 : 1;
    const excess = failures - this.freeFailures;
    const delay = excess > 0 ? Math.min(1000 * 2 ** excess, MAX_DELAY_MS) : 0;
    this.entries.delete(key);
    this.entries.set(key, { failures, blockedUntil: now + delay, lastFailure: now });
    // The oldest entries go first, a map keeps its insertion order.
    if (this.entries.size > MAX_ENTRIES) this.entries.delete(this.entries.keys().next().value!);
  }

  succeed(key: string): void {
    this.entries.delete(key);
  }
}

/** Allows a number of requests per time window. */
export class RequestLimiter {
  private windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  hit(key: string): void {
    const now = this.now();
    const window = this.windows.get(key);
    if (!window || now - window.start >= this.windowMs) {
      if (this.windows.size > MAX_ENTRIES) this.windows.clear();
      this.windows.set(key, { start: now, count: 1 });
      return;
    }
    window.count += 1;
    if (window.count > this.limit) {
      const retryAfter = Math.ceil((window.start + this.windowMs - now) / 1000);
      throw new ApiError('rate_limited', 'Too many requests', { retryAfter });
    }
  }
}
