import { api, type AiTask } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { describe, expect, test, vi } from 'vitest';
import { OpenAiProvider } from '../src/ai/openai';
import type { AiProvider, TokenUse } from '../src/ai/provider';
import { recordUsage, removeOldUsage } from '../src/ai/usage';
import { aiUsage } from '../src/db/schema';
import { createTestServer, type TestDevice } from './support';

const AI = { AI_PROVIDER: 'openai', AI_API_KEY: 'test', AI_MODEL: 'big', AI_MODEL_FAST: 'small' };
const MILLION = 1_000_000;

/** Every answer takes a million tokens to read and half a million to write. */
const provider = (value: unknown = { filters: null }): AiProvider => ({
  ask: (request) => {
    const model = request.fast ? 'small' : 'big';
    request.onUse?.({
      model,
      inputTokens: MILLION,
      outputTokens: MILLION / 2,
      isEstimate: false,
    });
    return Promise.resolve({ value, model });
  },
});
const question = (text: string) => ({
  task: 'import_text' as AiTask,
  input: { text, language: 'en' },
});
async function finish(device: TestDevice, text = 'Soup with one kilo of potatoes') {
  const { id } = await device.call(api.startAiJob, { body: question(text) });
  await vi.waitFor(async () => {
    const job = await device.call(api.aiJob, { params: { id } });
    expect(['done', 'failed']).toContain(job.status);
  });
  return device.call(api.aiJob, { params: { id } });
}
const prices = { currency: 'EUR', models: { big: { input: 1.5, output: 7 } } };

describe('use of AI', () => {
  test('is counted by person, task and model, also when the answer was wrong', async () => {
    const server = await createTestServer(AI, provider());
    const admin = await server.signUp('Alex');
    const kim = await server.signUp('Kim');
    expect((await finish(kim)).status).toBe('failed');

    const before = await admin.call(api.adminAiUsage);
    // A wrong answer is asked for a second time.
    expect(before.total).toMatchObject({ requests: 2, inputTokens: 2 * MILLION, cost: null });
    expect(before.models.map(({ model, isInUse }) => [model, isInUse])).toEqual([
      ['big', true],
      ['small', true],
    ]);

    const after = await admin.call(api.adminChangeAiUsage, { body: { prices } });
    expect(after).toMatchObject({
      currency: 'EUR',
      total: { cost: 10, isComplete: true },
      tasks: [{ task: 'import_text', cost: 10 }],
      people: [{ name: 'Kim', cost: 10 }],
    });
    expect(after.months).toEqual([after.month]);
  });

  test('is only shown to admins', async () => {
    const server = await createTestServer(AI, provider());
    await server.signUp('Alex');
    const kim = await server.signUp('Kim');
    expect(await kim.fails(api.adminAiUsage)).toBe('forbidden');
    const body = { limits: { unit: 'cost' as const, perPerson: null, server: null } };
    expect(await kim.fails(api.adminChangeAiUsage, { body })).toBe('forbidden');
  });

  test('of the test on the server page is counted as well', async () => {
    const server = await createTestServer(AI, provider({ sum: 5 }));
    const admin = await server.signUp('Alex');
    await admin.call(api.adminTestAi);
    await vi.waitFor(async () => {
      const { tasks } = await admin.call(api.adminAiUsage);
      expect(tasks).toMatchObject([{ task: 'test', requests: 2 }]);
    });
  });

  test('stays in the sum without a name when an account is deleted', async () => {
    const server = await createTestServer(AI, provider());
    const admin = await server.signUp('Alex');
    const use = { model: 'big', inputTokens: 10, outputTokens: 5, isEstimate: false };
    for (const name of ['Kim', 'Jo']) {
      const person = await server.signUp(name);
      await recordUsage(server.db, { userId: person.userId, task: 'import_text' }, use);
      const response = await person.request(api.deleteAccount, {
        body: { password: 'correct horse battery' },
      });
      expect(response.ok).toBe(true);
    }
    const { people } = await admin.call(api.adminAiUsage);
    expect(people).toMatchObject([{ userId: null, name: '', requests: 2, inputTokens: 20 }]);
  });

  test('is kept for a year', async () => {
    const server = await createTestServer(AI, provider());
    const admin = await server.signUp('Alex');
    const use = { model: 'big', inputTokens: 1, outputTokens: 1, isEstimate: false };
    await recordUsage(server.db, { userId: admin.userId, task: 'import_text' }, use);
    const [row] = await server.db.select().from(aiUsage);
    await server.db.insert(aiUsage).values({ ...row!, day: '2020-01-31' });
    const old = await admin.call(api.adminAiUsage, { query: { month: '2020-01' } });
    expect(old).toMatchObject({ month: '2020-01', total: { requests: 1 } });
    expect(old.months).toHaveLength(2);
    await removeOldUsage(server.db);
    expect(await server.db.select().from(aiUsage).where(eq(aiUsage.day, '2020-01-31'))).toEqual([]);
    expect(await server.db.$count(aiUsage)).toBe(1);
  });
});

describe('monthly limits', () => {
  const limitTo = (limits: { perPerson?: number; server?: number }, unit: 'cost' | 'tokens') => ({
    body: { prices, limits: { unit, perPerson: null, server: null, ...limits } },
  });
  const start = async (device: TestDevice) => {
    const response = await device.request(api.startAiJob, {
      body: question('Another soup with two kilos of potatoes'),
    });
    return (await response.json()) as { code?: string; details?: unknown };
  };

  test('stop one person and leave the others alone', async () => {
    const server = await createTestServer(AI, provider());
    const admin = await server.signUp('Alex');
    const kim = await server.signUp('Kim');
    await admin.call(api.adminChangeAiUsage, limitTo({ perPerson: 10 }, 'cost'));
    await finish(kim);
    expect(await start(kim)).toMatchObject({
      code: 'rate_limited',
      details: { month: 'person' },
    });
    expect((await start(admin)).code).toBeUndefined();
  });

  test('stop everyone, and end when an admin raises them', async () => {
    const server = await createTestServer(AI, provider());
    const admin = await server.signUp('Alex');
    const kim = await server.signUp('Kim');
    await admin.call(api.adminChangeAiUsage, limitTo({ server: 3 * MILLION }, 'tokens'));
    await finish(kim);
    expect(await start(admin)).toMatchObject({ details: { month: 'server' } });
    await admin.call(api.adminChangeAiUsage, limitTo({ server: 9 * MILLION }, 'tokens'));
    expect((await start(admin)).code).toBeUndefined();
  });
});

test('tokens are read from the answer, or guessed when the server does not count', async () => {
  const uses: TokenUse[] = [];
  const answer = (usage?: object) =>
    Response.json({ choices: [{ message: { content: '{"a":1}' } }], usage });
  const fetched = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(answer({ prompt_tokens: 120, completion_tokens: 30 }))
    .mockResolvedValueOnce(answer());
  const openAi = new OpenAiProvider({
    ...{ apiKey: '', baseUrl: 'http://ai.example.com/v1', model: 'big', fastModel: 'small' },
    strict: true,
  });
  const { z } = await import('zod');
  const request = {
    system: 'x'.repeat(400),
    parts: [{ type: 'text' as const, text: 'x'.repeat(40) }],
    schema: z.object({ a: z.number() }),
    onUse: (use: TokenUse) => void uses.push(use),
  };
  await openAi.ask(request);
  await openAi.ask(request);
  fetched.mockRestore();
  expect(uses).toEqual([
    { model: 'big', inputTokens: 120, outputTokens: 30, isEstimate: false },
    { model: 'big', inputTokens: 110, outputTokens: 2, isEstimate: true },
  ]);
});
