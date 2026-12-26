import { api } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, test, vi } from 'vitest';
import { loadConfig } from '../src/config';
import { aiUsage, serverMonths, serverSettings, users } from '../src/db/schema';
import type { MediaStorage } from '../src/media/storage';
import { createMessenger } from '../src/messenger';
import { noteAi, noteProblem, takeUncounted } from '../src/problems';
import { countProblems } from '../src/report';
import { changeServerSettings } from '../src/server-settings';
import { watchServer } from '../src/watch';
import { createTestServer } from './support';

const GB = 1024 ** 3;
const DAY = 24 * 60 * 60 * 1000;
const secret = { AUTH_SECRET: 'test-secret-'.repeat(4) };

beforeEach(() => {
  takeUncounted();
  noteAi(null);
});

async function watched(freeBytes = 100 * GB) {
  const server = await createTestServer();
  const admin = await server.signUp('Alex');
  const space = { freeBytes, totalBytes: 200 * GB };
  const sent: string[] = [];
  const messenger = {
    host: 'ntfy.example.com',
    language: 'en' as const,
    send: vi.fn(async (text: string) => void sent.push(text)),
  };
  const storage = { space: async () => space } as unknown as MediaStorage;
  const deps = { db: server.db, config: loadConfig(secret), storage, messenger };
  return { ...deps, admin, space, sent, look: (now?: number) => watchServer(deps, now) };
}

test('an alarm is told once, and again after it was fine in between', async () => {
  const { look, sent, space } = await watched(GB);
  await look();
  await look();
  expect(sent).toEqual(['The server is running out of space.']);
  space.freeBytes = 50 * GB;
  await look();
  space.freeBytes = GB;
  await look();
  expect(sent).toHaveLength(2);
});

test('what could not be sent is tried again', async () => {
  const { look, sent, messenger } = await watched(GB);
  messenger.send.mockRejectedValueOnce(new Error('offline'));
  await look();
  expect(sent).toEqual([]);
  await look();
  expect(sent).toHaveLength(1);
});

test('a missing backup is told after three days', async () => {
  const { look, sent, db } = await watched();
  await look();
  expect(sent).toEqual([]);
  await db.update(users).set({ createdAt: Date.now() - 4 * DAY });
  await look();
  expect(sent).toEqual(['There was no backup for more than three days.']);
  await changeServerSettings(db, {});
  await db.update(serverSettings).set({ lastBackupAt: Date.now() });
  await look();
  expect(sent).toHaveLength(1);
});

test('AI counts as broken with a wrong key at once, otherwise after three failures', async () => {
  const { look, sent } = await watched();
  noteAi('ai_unavailable');
  noteAi('ai_unavailable');
  // Someone asked for something impossible, that says nothing about the provider.
  noteAi('ai_refused');
  await look();
  expect(sent).toEqual([]);
  noteAi('ai_unavailable');
  await look();
  noteAi(null);
  await look();
  noteAi('ai_key');
  await look();
  expect(sent).toHaveLength(2);
});

test('admins are warned before a limit of AI stops anyone', async () => {
  const { look, sent, db, admin } = await watched();
  await changeServerSettings(db, { aiLimits: { unit: 'tokens', perPerson: 1000, server: 10_000 } });
  const use = async (inputTokens: number) => {
    const day = new Date().toISOString().slice(0, 10);
    const row = { day, userId: admin.userId, task: 'test', model: 'example' };
    await db.delete(aiUsage).where(eq(aiUsage.userId, admin.userId));
    await db
      .insert(aiUsage)
      .values({ ...row, requests: 1, estimated: 0, inputTokens, outputTokens: 0 });
    return (await admin.call(api.adminServer)).health!.aiWarnings;
  };
  expect(await use(799)).toEqual({ server: null, people: [] });
  expect(await use(850)).toEqual({ server: null, people: [{ name: 'Alex', share: 0.85 }] });
  await look();
  // The service gets no names.
  expect(sent).toEqual(['Someone used up more than 80 percent of their AI limit.']);
  expect((await use(9000))!.server).toBe(0.9);
});

test('a month ends with a report, in the app and as a message', async () => {
  const { look, sent, db, admin } = await watched(42 * GB);
  const december = Date.UTC(2025, 11, 31, 12);
  const january = Date.UTC(2026, 0, 1, 12);
  noteProblem('request');
  noteProblem('request');
  await db.insert(serverMonths).values([
    { month: '2025-12', kind: 'backup', value: 29 },
    { month: '2025-12', kind: 'backup_failed', value: 2 },
  ]);
  // Otherwise the missing backup is a message of its own.
  await db.insert(serverSettings).values({ id: 1, lastBackupAt: january });
  await look(december);
  expect(sent).toEqual([]);
  await look(january);
  await look(january);
  expect(sent).toEqual(['Report for December. Backups: 29, failed: 2, errors: 2, free: 42 GB.']);

  expect((await admin.call(api.adminServer)).newReport).toBe('2026-01');
  expect(await admin.call(api.adminReport, { query: { month: '2025-12' } })).toMatchObject({
    backups: 29,
    failedBackups: 2,
    problems: [{ kind: 'request', count: 2 }],
    freeBytes: 42 * GB,
    ai: null,
  });
  await admin.call(api.adminUpdateServer, { body: { reportSeen: '2026-01' } });
  expect((await admin.call(api.adminServer)).newReport).toBe(null);
});

test('problems are counted once', async () => {
  const { db } = await watched();
  noteProblem('cleanup');
  await countProblems(db);
  await countProblems(db);
  noteProblem('cleanup');
  await countProblems(db);
  expect(await db.select().from(serverMonths)).toMatchObject([{ kind: 'cleanup', value: 2 }]);
});

test('every service gets the form it understands', async () => {
  const request = vi.fn<typeof fetch>(async () => new Response());
  const send = async (service: string, token = '') => {
    const config = loadConfig({
      ...secret,
      NOTIFY_SERVICE: service,
      NOTIFY_URL: 'https://chat.example.com/hook',
      NOTIFY_TOKEN: token,
    });
    await createMessenger(config, request)!.send('Hi');
    const { body, headers } = request.mock.lastCall![1]!;
    return { body, token: (headers as Record<string, string>).Authorization };
  };
  expect(await send('ntfy', 'abc')).toEqual({ body: 'Hi', token: 'Bearer abc' });
  expect(await send('gotify')).toMatchObject({
    body: '{"title":"Kirja","message":"Hi","priority":5}',
  });
  expect(await send('discord')).toMatchObject({ body: '{"content":"Kirja: Hi"}' });
  expect(await send('slack')).toMatchObject({ body: '{"text":"Kirja: Hi"}' });
  expect(createMessenger(loadConfig(secret))).toBe(null);
});
