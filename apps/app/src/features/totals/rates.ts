import { api, exchangeRatesSchema, type ExchangeRates } from '@kirja/contracts';
import { useEffect, useSyncExternalStore } from 'react';
import type { ApiClient } from '@/data/api-client';
import { useApp } from '@/features/session/AppProvider';
import { readPreference, writePreference } from '@/lib/preferences';

const KEY = 'exchange-rates';
const KEEP_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const NONE: ExchangeRates = { day: null, rates: {} };

let current: ExchangeRates | null = null;
let nextAt = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The rates of the last time, so that sums also work offline. */
function read(): ExchangeRates {
  if (current) return current;
  try {
    current = exchangeRatesSchema.parse(JSON.parse(readPreference(KEY) ?? ''));
  } catch {
    current = NONE;
  }
  return current;
}

async function refresh(client: ApiClient) {
  if (Date.now() < nextAt) return;
  nextAt = Date.now() + RETRY_MS;
  try {
    const rates = await client.call(api.exchangeRates, {});
    // The server may have none, for example while it is offline.
    if (rates.day === null) return;
    nextAt = Date.now() + KEEP_MS;
    current = rates;
    writePreference(KEY, JSON.stringify(rates));
    for (const listener of listeners) listener();
  } catch {
    // Tried again with the next sum, the old rates stay.
  }
}

/** Asks for rates only when there is something to convert. */
export function useExchangeRates(isNeeded: boolean): ExchangeRates {
  const { api: client } = useApp();
  const rates = useSyncExternalStore(subscribe, read, read);
  useEffect(() => {
    if (isNeeded) void refresh(client);
  }, [client, isNeeded]);
  return rates;
}
