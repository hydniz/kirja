import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  ALL_AI_FEATURES,
  api,
  CLIENT_HEADER,
  enrichmentSchema,
  type AiJob,
  type AiTask,
  type RecipeDraft,
} from '@kirja/contracts';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { fetchPage, isPublicAddress } from '../src/ai/fetch-page';
import { minutes, pageText, recipeFromJsonLd } from '../src/ai/json-ld';
import { OpenAiProvider } from '../src/ai/openai';
import { AiError, type AiRequest } from '../src/ai/provider';
import { createTestServer, type TestDevice } from './support';

/** A page on the internet. Its name leads to the server of this test, everything else is real. */
const PUBLIC = 'http://page.example.com';
let port = 0;
vi.mock('node:http', async (original) => {
  const real = (await original<{ default: typeof http }>()).default;
  const get = (url: URL, options: http.RequestOptions, answer: never) =>
    url.hostname === 'page.example.com'
      ? real.get(
          `http://127.0.0.1:${port}${url.pathname}`,
          { ...options, lookup: undefined },
          answer,
        )
      : real.get(url, options, answer);
  return { default: { ...real, get } };
});

const html = (body: string, head = '') =>
  `<html lang="de-DE"><head>${head}</head><body>${body}</body></html>`;
const jsonLd = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const soup = {
  '@type': 'Recipe',
  name: 'Kartoffelsuppe &amp; Brot',
  recipeYield: ['4', '4 Portionen'],
  prepTime: 'PT20M',
  cookTime: 'PT1H',
  recipeIngredient: ['1 kg Kartoffeln', '1 l Br&uuml;he'.replace('&uuml;', '&#252;')],
  recipeInstructions: [
    { '@type': 'HowToStep', text: '<p>Kartoffeln sch&#xe4;len.</p>' },
    { '@type': 'HowToSection', name: 'Suppe', itemListElement: [{ text: 'Kochen.' }] },
  ],
  author: [{ '@type': 'Person', name: 'Example Kitchen' }],
};

const seen: string[] = [];
const web = http.createServer((request, response) => {
  seen.push(request.url!);
  const send = (body: string, type = 'text/html') =>
    response.writeHead(200, { 'Content-Type': type }).end(body);
  const redirect = (location: string) => response.writeHead(302, { Location: location }).end();
  switch (request.url) {
    case '/recipe':
      return send(html('', jsonLd({ '@graph': [{ '@type': 'WebSite' }, soup] })));
    case '/moved':
      return redirect('/recipe');
    case '/plain':
      return send(html('<nav>Menu</nav><p>Omas Suppe</p><p>1 kg Kartoffeln</p>'));
    case '/to-address':
      return redirect(`http://127.0.0.1:${port}/secret`);
    case '/to-name':
      return redirect(`http://localhost:${port}/secret`);
    case '/to-file':
      return redirect('file:///etc/passwd');
    case '/loop':
      return redirect('/loop');
    case '/huge':
      return send('x'.repeat(4 * 1024 * 1024));
    case '/image':
      return send('x', 'image/png');
    default:
      return send(html('secret'));
  }
});
beforeAll(async () => {
  await new Promise<void>((resolve) => web.listen(0, '127.0.0.1', resolve));
  port = (web.address() as AddressInfo).port;
});
afterAll(() => web.close());
beforeEach(() => void (seen.length = 0));

describe('fetching pages', () => {
  test.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.100.100.200',
    '0.0.0.0',
    '224.0.0.1',
    '::',
    '::1',
    '::7f00:1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    'fd00::1',
    'fe80::1',
    'not an address',
  ])('%s is not public', (address) => expect(isPublicAddress(address)).toBe(false));

  test.each(['1.1.1.1', '172.32.0.1', '2606:4700:4700::1111'])('%s is public', (address) =>
    expect(isPublicAddress(address)).toBe(true),
  );

  test('follows redirects to the page', async () => {
    const page = await fetchPage(`${PUBLIC}/moved`);
    expect(page.url).toBe(`${PUBLIC}/recipe`);
    expect(page.html).toContain('Kartoffelsuppe');
  });

  test.each([
    ['an address of this machine', () => `http://127.0.0.1:${port}/secret`],
    ['the same address as a number', () => `http://2130706433:${port}/secret`],
    ['the same address as IPv6', () => `http://[::ffff:127.0.0.1]:${port}/secret`],
    ['a name of this machine', () => `http://localhost:${port}/secret`],
    ['a redirect to an address', () => `${PUBLIC}/to-address`],
    ['a redirect to a name', () => `${PUBLIC}/to-name`],
    ['a redirect to a file', () => `${PUBLIC}/to-file`],
    ['an endless redirect', () => `${PUBLIC}/loop`],
    ['a page without end', () => `${PUBLIC}/huge`],
    ['something else than a page', () => `${PUBLIC}/image`],
    ['another protocol', () => 'ftp://example.com/recipe'],
  ])('refuses %s', async (_name, address) => {
    await expect(fetchPage(address())).rejects.toMatchObject({ code: 'page_unreachable' });
    expect(seen).not.toContain('/secret');
  });
});

describe('recipe data of a page', () => {
  test('is read with groups, times, entities and author', () => {
    expect(recipeFromJsonLd(html('', jsonLd([soup])), 'en')).toMatchObject({
      language: 'de',
      title: 'Kartoffelsuppe & Brot',
      servings: 4,
      yieldText: '',
      prepMin: 20,
      totalMin: 80,
      ingredientGroups: [{ name: '', lines: ['1 kg Kartoffeln', '1 l Brühe'] }],
      steps: ['Kartoffeln schälen.', 'Kochen.'],
      attribution: 'Example Kitchen',
    });
  });

  test.each([
    ['12 buns', 12, 'buns'],
    ['4-6 servings', 4, ''],
    ['Serves 4', 4, ''],
    [8, 8, ''],
    ['one cake', null, ''],
  ])('understands the yield %s', (recipeYield, servings, yieldText) => {
    const draft = recipeFromJsonLd(html('', jsonLd({ ...soup, recipeYield })), 'en');
    expect(draft).toMatchObject({ servings, yieldText });
  });

  test('steps may be one text, broken data and impossible characters do no harm', () => {
    const data = { ...soup, recipeInstructions: 'Salz &amp; Pfeffer<br>R&#252;hren &#99999999;' };
    const page = html('', `<script type="application/ld+json">{oops</script>${jsonLd(data)}`);
    expect(recipeFromJsonLd(page, 'en')?.steps).toEqual(['Salz & Pfeffer', 'Rühren &#99999999;']);
    expect(recipeFromJsonLd(html('', jsonLd({ '@type': 'Recipe', name: 'x' })), 'en')).toBeNull();
  });

  test('durations and the text of a page', () => {
    expect(['PT90M', 'PT1H30M', 'P1DT2H', 'PT0M', 'soon'].map(minutes)).toEqual([
      90,
      90,
      1560,
      null,
      null,
    ]);
    expect(pageText(html('<nav>Menu</nav><p>Suppe</p><script>x()</script><p>Salz</p>'))).toBe(
      'Suppe\n Salz',
    );
  });
});

const draft = (changes: Partial<RecipeDraft> = {}): RecipeDraft => ({
  language: 'de',
  title: 'Suppe',
  description: '',
  servings: 4,
  yieldText: '',
  prepMin: null,
  activeMin: null,
  passiveMin: null,
  totalMin: 30,
  ingredientGroups: [{ name: '', lines: ['1 kg Kartoffeln'] }],
  steps: ['Kochen.'],
  notes: '',
  attribution: '',
  categories: [],
  confidence: { title: 'high', servings: 'high', times: 'low', ingredients: 'high', steps: 'high' },
  ...changes,
});
const enrichment = {
  aisle: 'spices',
  densityGPerMl: 0.5,
  pieceWeightG: null,
  flags: [],
  perishability: 'low',
  kcalPer100G: 300,
};

describe('tasks', () => {
  const asked: { request: AiRequest<unknown>; note: string | undefined }[] = [];
  let answers: (() => unknown)[] = [];
  const provider = {
    ask: async (request: AiRequest<unknown>, note?: string) => {
      asked.push({ request, note });
      return { value: await answers.shift()!(), model: 'test-model' };
    },
  };
  let server: Awaited<ReturnType<typeof createTestServer>>;
  let anna: TestDevice;
  beforeAll(async () => {
    server = await createTestServer({ AI_MAX_REQUESTS_PER_USER_PER_DAY: '4' }, provider);
  });
  beforeEach(async () => {
    asked.length = 0;
    answers = [];
    anna = await server.signUp('Anna');
  });

  const start = (device: TestDevice, task: AiTask, input: unknown) =>
    device.call(api.startAiJob, { body: { task, input } });
  async function finish(device: TestDevice, job: AiJob): Promise<AiJob> {
    return vi.waitFor(async () => {
      const now = await device.call(api.aiJob, { params: { id: job.id } });
      expect(['done', 'failed']).toContain(now.status);
      return now;
    });
  }
  const run = async (task: AiTask, input: unknown, device = anna) =>
    finish(device, await start(device, task, input));
  const text = { text: 'Suppe: 1 kg Kartoffeln kochen', language: 'de' };

  /** A photo of `person` that is on the server. */
  async function photo(person: TestDevice) {
    const page = person.row('media', {
      ownerUserId: person.userId,
      recipeId: null,
      kind: 'photo',
      width: null,
      height: null,
      blurhash: null,
      takenAt: null,
      uploadedAt: null,
      copiedFromMediaId: null,
    });
    await person.save(['media', page]);
    const form = new FormData();
    const jpeg = await sharp({
      create: { width: 40, height: 80, channels: 3, background: '#ffffff' },
    })
      .jpeg()
      .toBuffer();
    form.append(page.id, new File([new Uint8Array(jpeg)], 'receipt.jpg'));
    await server.app.request('/api/media', {
      method: 'POST',
      body: form,
      headers: { Authorization: `Bearer ${person.accessToken}`, [CLIENT_HEADER]: 'native' },
    });
    return page;
  }

  test('answers a task and shows it to its owner only', async () => {
    answers = [() => draft()];
    const job = await run('import_text', text);
    expect(job).toMatchObject({ status: 'done', model: 'test-model', result: { title: 'Suppe' } });
    const eve = await server.signUp('Eve');
    expect(await eve.fails(api.aiJob, { params: { id: job.id } })).toBe('not_found');
  });

  test('asks once more with the mistake, then gives up', async () => {
    answers = [() => ({ title: 1 }), () => draft()];
    expect((await run('import_text', text)).status).toBe('done');
    expect(asked[1]!.note).toContain('title');
    answers = [() => null, () => null];
    expect(await run('import_text', text)).toMatchObject({ status: 'failed', error: 'ai_failed' });
    expect(asked).toHaveLength(4);
  });

  test('passes on why a task failed', async () => {
    const refuse = () => {
      throw new AiError('ai_refused', 'no');
    };
    const crash = () => {
      throw new TypeError('boom');
    };
    answers = [refuse, crash, () => draft({ title: '' })];
    expect((await run('import_text', text)).error).toBe('ai_refused');
    expect((await run('import_text', text)).error).toBe('ai_failed');
    expect((await run('import_text', text)).error).toBe('no_recipe_found');
  });

  test('the daily limit counts tasks, repeated questions are free', async () => {
    const ask = (name: string) => run('enrich_ingredient', { name, language: 'de' });
    answers = Array.from({ length: 4 }, () => () => enrichment);
    for (const name of ['Sumach', 'Sumach', 'Zatar', 'Ajowan', 'Asafoetida']) {
      expect((await ask(name)).status).toBe('done');
    }
    expect(asked).toHaveLength(4);
    expect(await anna.call(api.aiUsage)).toEqual({ used: 4, limit: 4 });
    const more = { task: 'enrich_ingredient', input: { name: 'Mace', language: 'de' } } as const;
    expect(await anna.fails(api.startAiJob, { body: more })).toBe('rate_limited');
    // Pages with recipe data need no model and work anyway, others do not.
    const link = (path: string) => run('import_url', { url: PUBLIC + path, language: 'de' });
    expect(await link('/recipe')).toMatchObject({ status: 'done', model: null });
    expect(await link('/plain')).toMatchObject({ status: 'failed', error: 'ai_limit' });
  });

  test('reads a receipt from a photo of its owner', async () => {
    const page = await photo(anna);
    const receipt = {
      currency: 'EUR',
      paidOn: '2026-12-24',
      items: [
        {
          text: '1 kg flour',
          printed: 'WHEAT FLOUR 1KG',
          price: 0.79,
          place: 'pantry',
          confidence: 'high',
        },
      ],
    };
    answers = [() => receipt];
    const input = { pages: [{ mediaId: page.id, turns: 0, crop: null }], language: 'en' };
    expect(await run('receipt_photo', input)).toMatchObject({ status: 'done', result: receipt });
    expect(asked[0]!.request.parts[0]).toMatchObject({ type: 'image' });
  });

  test('reads what the package of a food says', async () => {
    const page = await photo(anna);
    const facts = {
      isFood: true,
      kcalPer100: 352,
      per: 'g',
      fromLabel: true,
      proteinG: 12.5,
      fatG: 1.2,
      carbsG: 71,
      packageAmount: 500,
      packageUnit: 'g',
    };
    answers = [() => facts];
    const input = { pages: [{ mediaId: page.id, turns: 0, crop: null }], name: 'Spaghetti' };
    expect(await run('food_photo', input)).toMatchObject({ status: 'done', result: facts });
    const { parts } = asked[0]!.request;
    expect(parts[0]).toMatchObject({ type: 'image' });
    expect(parts.at(-1)).toMatchObject({ text: expect.stringContaining('Spaghetti') });
  });

  test('three open tasks per person are enough', async () => {
    let open = () => {};
    const gate = new Promise<void>((resolve) => (open = resolve));
    answers = Array.from({ length: 3 }, () => async () => {
      await gate;
      return draft();
    });
    const jobs = [];
    for (let i = 0; i < 3; i++) jobs.push(await start(anna, 'import_text', text));
    const body = { task: 'import_text', input: text } as const;
    expect(await anna.fails(api.startAiJob, { body })).toBe('rate_limited');
    open();
    for (const job of jobs) expect((await finish(anna, job)).status).toBe('done');
  });

  test('a page without recipe data goes to the model as data', async () => {
    answers = [() => draft()];
    const job = await run('import_url', { url: `${PUBLIC}/plain`, language: 'de' });
    expect(job.result).toMatchObject({ title: 'Suppe', url: `${PUBLIC}/plain` });
    const [page] = asked[0]!.request.parts;
    expect(page).toMatchObject({ text: expect.stringContaining('Omas Suppe') });
    expect(page).not.toMatchObject({ text: expect.stringContaining('Menu') });
    expect(await anna.call(api.aiUsage)).toMatchObject({ used: 1 });
  });

  test('photos of others and wrong input are refused', async () => {
    const pages = [{ mediaId: crypto.randomUUID(), turns: 0, crop: null }];
    const photo = { task: 'import_photo', input: { pages, language: 'de' } } as const;
    expect(await anna.fails(api.startAiJob, { body: photo })).toBe('not_found');
    const empty = { task: 'import_text', input: {} } as const;
    expect(await anna.fails(api.startAiJob, { body: empty })).toBe('validation_failed');
  });

  test('who turned AI off gets nothing from the model, links with recipe data still work', async () => {
    const ben = await server.signUp('Ben');
    const [settings] = await ben.rows('userSettings');
    const hlc = ben.clock.next();
    const fieldHlc = { ...settings!.fieldHlc, disabledAiFeatures: hlc };
    const disabledAiFeatures = [ALL_AI_FEATURES];
    await ben.save(['userSettings', { ...settings, disabledAiFeatures, hlc, fieldHlc }]);
    const body = { task: 'import_text', input: text } as const;
    expect(await ben.fails(api.startAiJob, { body })).toBe('forbidden');
    const link = (path: string) => run('import_url', { url: PUBLIC + path, language: 'de' }, ben);
    expect((await link('/recipe')).status).toBe('done');
    expect((await link('/plain')).error).toBe('no_recipe_found');
    expect(asked).toEqual([]);
  });

  test('a group that was turned off is refused, the others go on', async () => {
    const ben = await server.signUp('Ben');
    const [settings] = await ben.rows('userSettings');
    const hlc = ben.clock.next();
    const fieldHlc = { ...settings!.fieldHlc, disabledAiFeatures: hlc };
    await ben.save([
      'userSettings',
      { ...settings, disabledAiFeatures: ['cooking'], hlc, fieldHlc },
    ]);
    const question = { task: 'cooking_question', input: {} } as const;
    expect(await ben.fails(api.startAiJob, { body: question as never })).toBe('forbidden');
    answers = [() => draft()];
    expect((await run('import_text', text, ben)).status).toBe('done');
  });

  test('without AI only links with recipe data work', async () => {
    const plain = await createTestServer({}, null);
    const ben = await plain.signUp('Ben');
    const body = { task: 'import_text', input: text } as const;
    await expect(ben.call(api.startAiJob, { body })).rejects.toThrow(
      /"not_found".*"details":\{"ai":false\}/,
    );
    const link = (path: string) => run('import_url', { url: PUBLIC + path, language: 'de' }, ben);
    expect((await link('/recipe')).status).toBe('done');
    expect((await link('/plain')).error).toBe('no_recipe_found');
  });
});

describe('OpenAI and compatible servers', () => {
  const settings = { apiKey: 'key', baseUrl: 'https://ai.example.com/v1/', model: 'big' };
  const provider = new OpenAiProvider({ ...settings, fastModel: 'small', strict: false });
  const request = (fast = false): AiRequest<unknown> => ({
    system: 'S',
    parts: [{ type: 'text', text: 'Q' }],
    schema: enrichmentSchema,
    fast,
  });
  const reply = (body: unknown, status = 200) => {
    const mock = vi.fn(async () => Response.json(body, { status }));
    vi.stubGlobal('fetch', mock);
    return mock;
  };
  afterAll(() => void vi.unstubAllGlobals());

  test('reads JSON also from a code fence and picks the model', async () => {
    const mock = reply({ choices: [{ message: { content: '```json\n{"a":1}\n```' } }] });
    expect(await provider.ask(request(true))).toEqual({ value: { a: 1 }, model: 'small' });
    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://ai.example.com/v1/chat/completions');
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: 'small',
      response_format: { type: 'json_object' },
    });
  });

  test.each([
    [401, {}, 'ai_key'],
    [429, {}, 'ai_busy'],
    [503, {}, 'ai_busy'],
    [500, {}, 'ai_failed'],
    [200, { choices: [{ message: { refusal: 'no' } }] }, 'ai_refused'],
  ])('turns answer %i into a code', async (status, body, code) => {
    reply(body, status);
    await expect(provider.ask(request())).rejects.toMatchObject({ code });
  });
});
