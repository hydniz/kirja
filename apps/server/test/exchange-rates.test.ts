import { api } from '@kirja/contracts';
import { describe, expect, it, vi } from 'vitest';
import { RateSource, readRates } from '../src/exchange-rates';
import { createTestServer } from './support';

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Envelope><Cube><Cube time='2026-12-23'>
  <Cube currency='USD' rate='1.0700'/><Cube currency='CHF' rate='0.9250'/>
</Cube></Cube></Envelope>`;
const answers = (body: string, status = 200) =>
  vi.fn<typeof fetch>(() => Promise.resolve(new Response(body, { status })));

describe('exchange rates', () => {
  it('reads the list of the central bank', () => {
    expect(readRates(xml)).toEqual({ day: '2026-12-23', rates: { USD: 1.07, CHF: 0.925 } });
    expect(() => readRates('<html>Maintenance</html>')).toThrow();
    expect(() => readRates(xml.replace('1.0700', '0'))).toThrow();
  });

  it('asks once and tells nothing about this server', async () => {
    const load = answers(xml);
    const source = new RateSource(true, load);
    const [first] = await Promise.all([source.current(), source.current()]);
    await source.current();
    expect(first.rates.CHF).toBe(0.925);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load.mock.calls[0]![1]!.headers).toEqual({ 'User-Agent': 'kirja' });
  });

  it('has none when the bank does not answer', async () => {
    for (const load of [answers('', 503), answers('nothing')]) {
      expect(await new RateSource(true, load).current()).toEqual({ day: null, rates: {} });
    }
  });

  it('asks nobody when it is turned off', async () => {
    const load = answers(xml);
    expect((await new RateSource(false, load).current()).day).toBeNull();
    expect(load).not.toHaveBeenCalled();
    const server = await createTestServer({ EXCHANGE_RATES: 'false' });
    const user = await server.signUp('Alex');
    expect(await user.call(api.exchangeRates)).toEqual({ day: null, rates: {} });
  });
});
