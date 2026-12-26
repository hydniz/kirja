import { api } from '@kirja/contracts';
import { addDays, dayOf } from '@kirja/core';
import { beforeEach, describe, expect, test } from 'vitest';
import { calendarFile } from '../src/calendar/ics';
import { createPeople, createTestServer, id, type TestDevice } from './support';

let server: Awaited<ReturnType<typeof createTestServer>>;
let anna: TestDevice;
let ben: TestDevice;
let eve: TestDevice;
let householdId: string;

beforeEach(async () => {
  server = await createTestServer();
  ({ anna, ben, eve, householdId } = await createPeople(server));
});

const create = (device: TestDevice, language: 'de' | 'en' = 'de') =>
  device.call(api.createCalendarLink, { params: { id: householdId }, body: { language } });
const open = (token: string) => server.app.request(`/calendar/${token}.ics`);

async function plan(title: string, date: string, note = '') {
  const entry = anna.row('mealPlanEntries', {
    householdId,
    date,
    slot: 'dinner',
    recipeId: id(),
    variantId: null,
    versionId: null,
    recipeTitle: title,
    servings: 2,
    tasterIds: [],
    note,
    isLeftoverMeal: false,
  });
  await anna.save(['mealPlanEntries', entry]);
  return entry;
}

describe('the plan in a calendar', () => {
  test('shows the dishes without an account, as they are now', async () => {
    const day = addDays(dayOf(Date.now()), 2);
    const { token } = await create(ben);
    await plan('Linsen, Dal; scharf', day, 'Reis\nBEGIN:VEVENT');
    await plan('Long ago', addDays(day, -90));
    const response = await open(token);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/calendar');
    expect(response.headers.get('Cache-Control')).toContain('no-store');
    const text = await response.text();
    expect(text).toContain('SUMMARY:Abend: Linsen\\, Dal\\; scharf\r\n');
    expect(text).toContain(`DTSTART;VALUE=DATE:${day.replaceAll('-', '')}\r\n`);
    expect(text).toContain('DESCRIPTION:2 Portionen\\nReis\\nBEGIN:VEVENT\r\n');
    expect(text.match(/^BEGIN:VEVENT\r$/gm)).toHaveLength(1);
    expect(text).not.toContain('Long ago');
  });

  test('is only for members, one address each, and can be ended', async () => {
    await expect(create(eve)).rejects.toThrow('not_found');
    const { token } = await create(anna);
    expect((await create(anna)).token).toBe(token);
    expect((await create(ben)).token).not.toBe(token);
    await anna.call(api.removeCalendarLink, { params: { id: householdId } });
    expect((await open(token)).status).toBe(404);
    expect((await create(anna)).token).not.toBe(token);
  });

  test('ends when the person leaves the household', async () => {
    const { token } = await create(ben);
    expect((await open(token)).status).toBe(200);
    await anna.call(api.removeMember, { params: { id: householdId, userId: ben.userId } });
    expect((await open(token)).status).toBe(404);
    expect((await open('a'.repeat(43))).status).toBe(404);
    expect((await server.app.request('/calendar/anything')).status).toBe(404);
  });
});

test('long lines are folded without cutting letters apart', () => {
  const title = 'Käsespätzle mit Röstzwiebeln '.repeat(8).trim();
  const entry = { id: 'x', date: '2026-12-31', title, description: '', url: null, updatedAt: 0 };
  const file = calendarFile('Plan', [entry]);
  for (const line of file.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  expect(file.replaceAll('\r\n ', '')).toContain(`SUMMARY:${title}\r\n`);
  expect(file).toContain('DTEND;VALUE=DATE:20270101');
});
