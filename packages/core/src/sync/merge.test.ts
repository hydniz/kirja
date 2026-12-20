import { describe, expect, test } from 'vitest';
import { compareHlc, formatHlc, HybridClock, MAX_CLOCK_DRIFT_MS, parseHlc } from './hlc';
import { mergeRows, stampFields, type SyncedRow } from './merge';

const at = (time: number, node = 'a', counter = 0) => formatHlc({ time, counter, node });

function row(hlc: string, values: Record<string, unknown> = {}): SyncedRow {
  const time = parseHlc(hlc)!.time;
  return {
    id: '1',
    createdAt: 1,
    updatedAt: time,
    hlc,
    fieldHlc: null,
    deletedAt: null,
    serverRev: 0,
    ...values,
  };
}

/** A device that changes some fields of a row it has. */
function edit(base: SyncedRow, hlc: string, changes: Record<string, unknown>): SyncedRow {
  const next = { ...base, ...changes, hlc, updatedAt: parseHlc(hlc)!.time };
  return { ...next, fieldHlc: stampFields(base, next, Object.keys(changes), hlc) };
}

describe('hybrid clock', () => {
  test('stamps sort as text and survive parsing', () => {
    const stamps = [at(1), at(1, 'b'), at(1, 'a', 1), at(2), at(10)];
    expect([...stamps].reverse().sort(compareHlc)).toEqual(stamps);
    expect(parseHlc(at(1_797_778_577_123, 'node', 42))).toEqual({
      time: 1_797_778_577_123,
      counter: 42,
      node: 'node',
    });
    expect(parseHlc('nonsense')).toBeNull();
  });

  test('always moves forward, even when the wall clock stands still or jumps back', () => {
    let now = 1000;
    const clock = new HybridClock('a', () => now);
    const stamps = [clock.next(), clock.next()];
    now = 500;
    stamps.push(clock.next());
    expect([...stamps].sort(compareHlc)).toEqual(stamps);
    expect(new Set(stamps).size).toBe(3);
  });

  test('continues after the last stamp when the app restarts', () => {
    const clock = new HybridClock('a', () => 1000, at(2000));
    expect(compareHlc(clock.next(), at(2000))).toBe(1);
  });

  test('a write after seeing a remote row wins over that row', () => {
    const clock = new HybridClock('a', () => 1000);
    clock.receive(at(1500, 'z'));
    expect(compareHlc(clock.next(), at(1500, 'z'))).toBe(1);
  });

  test('does not follow a device whose clock is far ahead', () => {
    const clock = new HybridClock('a', () => 1000);
    clock.receive(at(1000 + MAX_CLOCK_DRIFT_MS + 1, 'z'));
    expect(parseHlc(clock.next())!.time).toBe(1000);
  });

  test('corrects its own wrong clock with the time of the server', () => {
    const yearAhead = 365 * 24 * 3600 * 1000;
    const clock = new HybridClock('a', () => 1_000_000 + yearAhead);
    clock.next();
    clock.syncWith(1_000_000);
    expect(parseHlc(clock.next())!.time).toBeLessThan(1_000_000 + MAX_CLOCK_DRIFT_MS);
  });

  test('does not reuse a stamp when the counter is full', () => {
    const clock = new HybridClock('a', () => 1000, at(1000, 'a', 99_999));
    expect(compareHlc(clock.next(), at(1000, 'a', 99_999))).toBe(1);
  });
});

describe('row merge', () => {
  test('concurrent edits: the later one wins, whatever the order of arrival', () => {
    const older = row(at(10, 'a'), { name: 'A' });
    const newer = row(at(11, 'b'), { name: 'B' });
    expect(mergeRows(older, newer, 'row').name).toBe('B');
    expect(mergeRows(newer, older, 'row').name).toBe('B');
  });

  test('edits in the same millisecond are decided by the node, the same everywhere', () => {
    const a = row(at(10, 'a'), { name: 'A' });
    const b = row(at(10, 'b'), { name: 'B' });
    expect(mergeRows(a, b, 'row')).toBe(mergeRows(b, a, 'row'));
  });

  test('a delete wins over an older edit and loses to a newer one', () => {
    const deleted = row(at(20), { deletedAt: 20 });
    expect(mergeRows(deleted, row(at(10, 'b')), 'row').deletedAt).toBe(20);
    expect(mergeRows(deleted, row(at(30, 'b')), 'row').deletedAt).toBeNull();
  });

  test('a device that was offline for days does not undo newer changes', () => {
    const day = 24 * 3600 * 1000;
    const server = row(at(5 * day), { name: 'new' });
    expect(mergeRows(server, row(at(day, 'offline'), { name: 'old' }), 'row').name).toBe('new');
  });

  test('takes the same write again when only the server revision changed, as after sharing', () => {
    const local = row(at(10), { serverRev: 3 });
    expect(mergeRows(local, { ...local, serverRev: 9 }, 'row').serverRev).toBe(9);
  });
});

describe('append-only merge', () => {
  test('keeps the first content and only accepts a delete', () => {
    const first = row(at(10), { title: 'A' });
    expect(mergeRows(first, row(at(20), { title: 'B' }), 'append').title).toBe('A');
    const deleted = mergeRows(first, row(at(20), { title: 'B', deletedAt: 20 }), 'append');
    expect(deleted).toMatchObject({ title: 'A', deletedAt: 20 });
    expect(mergeRows(deleted, row(at(30)), 'append').deletedAt).toBe(20);
  });
});

describe('field merge', () => {
  const base = { ...row(at(1), { text: 'Milk', quantity: 1, checkedAt: null }) };

  test('two people change different fields at once and both changes stay', () => {
    const checked = edit(base, at(10, 'a'), { checkedAt: 10 });
    const amount = edit(base, at(11, 'b'), { quantity: 2 });
    for (const merged of [
      mergeRows(checked, amount, 'field'),
      mergeRows(amount, checked, 'field'),
    ]) {
      expect(merged).toMatchObject({ text: 'Milk', quantity: 2, checkedAt: 10, hlc: at(11, 'b') });
    }
  });

  test('the same field is decided by the later write', () => {
    const a = edit(base, at(10, 'a'), { quantity: 5 });
    const b = edit(base, at(12, 'b'), { quantity: 7 });
    expect(mergeRows(a, b, 'field').quantity).toBe(7);
    expect(mergeRows(b, a, 'field').quantity).toBe(7);
  });

  test('checking off an item that someone deleted does not bring it back', () => {
    const deleted = edit(base, at(10, 'a'), { deletedAt: 10 });
    const checked = edit(base, at(11, 'b'), { checkedAt: 11 });
    expect(mergeRows(deleted, checked, 'field').deletedAt).toBe(10);
  });

  test('three devices reach the same row in every order', () => {
    const copies = [
      edit(base, at(10, 'a'), { quantity: 2 }),
      edit(base, at(11, 'b'), { checkedAt: 11, quantity: 3 }),
      edit(base, at(9, 'c'), { text: 'Oat milk' }),
    ];
    const orders = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    const results = orders.map((order) =>
      order.reduce<SyncedRow>((acc, i) => mergeRows(acc, copies[i]!, 'field'), base),
    );
    for (const result of results) expect(result).toEqual(results[0]);
    expect(results[0]).toMatchObject({ text: 'Oat milk', quantity: 3, checkedAt: 11 });
  });

  test('merging the same copy twice changes nothing', () => {
    const changed = edit(base, at(10), { quantity: 2 });
    const once = mergeRows(base, changed, 'field');
    expect(mergeRows(once, changed, 'field')).toEqual(once);
  });
});
