import { api } from '@kirja/contracts';
import { describe, expect, it, vi } from 'vitest';
import { UpdateCheck } from '../src/updates';
import { AiError, type AiProvider } from '../src/ai/provider';
import { serverSettings } from '../src/db/schema';
import { noteProblem, recentProblems } from '../src/problems';
import { createTestServer } from './support';

const release = (tag: string) => ({
  tag_name: tag,
  html_url: 'https://github.com/example/kirja/releases/tag/' + tag,
  body: '- Faster lists',
  published_at: '2026-01-02T03:04:05Z',
});
const answers = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));

describe('settings of the server', () => {
  it('start with the environment and are changed by admins', async () => {
    const server = await createTestServer({ SERVER_NAME: 'Home', REGISTRATION_MODE: 'invite' });
    const admin = await server.signUp('Alex');
    expect(await admin.call(api.adminServer)).toMatchObject({
      name: 'Home',
      registration: 'invite',
      checkUpdates: false,
      canCheckUpdates: false,
      update: null,
      ai: null,
    });

    await admin.call(api.adminUpdateServer, { body: { name: ' Our kitchen ' } });
    await admin.call(api.adminUpdateServer, { body: { registration: 'open' } });
    const meta = await admin.call(api.meta);
    expect(meta.name).toBe('Our kitchen');
    expect(meta.features.registration).toBe('open');
    await server.signUp('Kim');

    await admin.call(api.adminUpdateServer, { body: { registration: 'closed' } });
    await expect(server.signUp('Jo')).rejects.toThrow('registration_closed');
  });

  it('are hidden from everyone else', async () => {
    const server = await createTestServer();
    await server.signUp('Alex');
    const kim = await server.signUp('Kim');
    expect(await kim.fails(api.adminServer)).toBe('forbidden');
    expect(await kim.fails(api.adminUpdateServer, { body: { name: 'Mine' } })).toBe('forbidden');
  });
});

describe('the health of the server', () => {
  it('tells admins about space, backups and problems', async () => {
    const server = await createTestServer();
    const admin = await server.signUp('Alex');
    const { health } = await admin.call(api.adminServer);
    expect(health).toMatchObject({ photos: 0, lastBackupAt: null });
    expect(health!.databaseBytes).toBeGreaterThan(0);
    expect(health!.freeBytes).toBeLessThanOrEqual(health!.totalBytes!);
    expect(health!.startedAt).toBeLessThanOrEqual(Date.now());

    await server.db.insert(serverSettings).values({ id: 1, lastBackupAt: 1_750_000_000_000 });
    await admin.call(api.adminUpdateServer, { body: { name: 'Home' } });
    expect((await admin.call(api.adminServer)).health!.lastBackupAt).toBe(1_750_000_000_000);
  });

  it('counts problems of the same kind, the newest first', () => {
    noteProblem('database', 1);
    noteProblem('cleanup', 2);
    noteProblem('database', 3);
    expect(recentProblems().slice(0, 2)).toEqual([
      { kind: 'database', count: 2, lastAt: 3 },
      { kind: 'cleanup', count: 1, lastAt: 2 },
    ]);
  });
});

describe('the test of the AI', () => {
  const answering = (ask: AiProvider['ask']) => ({ ask: vi.fn(ask) });

  it('asks both models without anything from the recipes', async () => {
    const provider = answering(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return { value: { sum: 5 }, model: 'test' };
    });
    const server = await createTestServer({}, provider);
    const admin = await server.signUp('Alex');
    // Two at once are one test.
    const results = await Promise.all([admin.call(api.adminTestAi), admin.call(api.adminTestAi)]);
    expect(results.map(({ error }) => error)).toEqual([null, null]);
    expect(provider.ask.mock.calls.map(([request]) => request.fast)).toEqual([true, false]);

    const kim = await server.signUp('Kim');
    expect(await kim.fails(api.adminTestAi)).toBe('forbidden');
  });

  it('names what is wrong', async () => {
    const provider = answering(() => Promise.reject(new AiError('ai_key', 'secret detail')));
    const server = await createTestServer({}, provider);
    const admin = await server.signUp('Alex');
    const result = await admin.call(api.adminTestAi);
    expect(result.error).toBe('ai_key');
    expect(JSON.stringify(result)).not.toContain('secret');
    for (let count = 1; count < 10; count++) await admin.call(api.adminTestAi);
    expect(await admin.fails(api.adminTestAi)).toBe('rate_limited');
  });

  it('is not there without AI', async () => {
    const server = await createTestServer();
    const admin = await server.signUp('Alex');
    expect(await admin.fails(api.adminTestAi)).toBe('not_found');
  });
});

describe('the check for updates', () => {
  it('finds a newer release and asks only once', async () => {
    const load = answers(release('v1.3.0'));
    const updates = new UpdateCheck('example/kirja', '1.2.9', load);
    const [first] = await Promise.all([updates.newer(), updates.newer()]);
    expect(first).toMatchObject({ version: '1.3.0', notes: '- Faster lists' });
    await updates.newer();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('stays quiet about the same version', async () => {
    const updates = new UpdateCheck('example/kirja', '1.3.0', answers(release('v1.3.0')));
    expect(await updates.newer()).toBeNull();
  });

  it('ignores failures and answers it does not understand', async () => {
    for (const load of [
      answers({}, 404),
      answers({ ...release('v2.0.0'), html_url: 'https://example.com/' }),
      vi.fn<typeof fetch>(() => Promise.reject(new Error('offline'))),
    ]) {
      expect(await new UpdateCheck('example/kirja', '1.0.0', load).newer()).toBeNull();
    }
  });
});
