import { api } from '@kirja/contracts';
import { describe, expect, it, vi } from 'vitest';
import { UpdateCheck } from '../src/updates';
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
