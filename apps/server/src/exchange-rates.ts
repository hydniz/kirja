import { exchangeRatesSchema, type ExchangeRates } from '@kirja/contracts';
import { logEvent } from './log';

const HOUR = 60 * 60 * 1000;
/** New rates come once on every working day. */
const KEEP_MS = 6 * HOUR;
const RETRY_MS = HOUR / 4;
const TIMEOUT_MS = 8000;
const MAX_LENGTH = 100_000;
const ADDRESS = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

const NONE: ExchangeRates = { day: null, rates: {} };

/** Reads the daily list of the European Central Bank. */
export function readRates(xml: string): ExchangeRates {
  const day = /<Cube\s+time=['"]([\d-]+)['"]/.exec(xml)?.[1] ?? null;
  const entries = xml.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g);
  const rates = Object.fromEntries([...entries].map(([, code, rate]) => [code, Number(rate)]));
  if (day === null || Object.keys(rates).length === 0) throw new Error('no rates');
  return exchangeRatesSchema.parse({ day, rates });
}

/**
 * Asks the European Central Bank for its rates, only when someone has prices in more than one
 * currency. Nothing about this server, its people or their prices is sent along.
 */
export class RateSource {
  private latest = NONE;
  private nextAt = 0;
  private running: Promise<void> | null = null;

  constructor(
    private readonly isOn: boolean,
    private readonly load: typeof fetch = fetch,
  ) {}

  /** The last known ones when the bank does not answer. */
  async current(): Promise<ExchangeRates> {
    if (!this.isOn) return NONE;
    if (Date.now() >= this.nextAt) {
      this.running ??= this.refresh().finally(() => {
        this.running = null;
      });
      await this.running;
    }
    return this.latest;
  }

  private async refresh() {
    try {
      const response = await this.load(ADDRESS, {
        headers: { 'User-Agent': 'kirja' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      this.latest = readRates((await response.text()).slice(0, MAX_LENGTH));
      this.nextAt = Date.now() + KEEP_MS;
    } catch {
      logEvent('exchange_rates_failed');
      this.nextAt = Date.now() + RETRY_MS;
    }
  }
}
