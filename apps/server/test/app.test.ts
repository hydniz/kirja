import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { api, metaResponseSchema } from '@kirja/contracts';
import { describe, expect, test } from 'vitest';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import type { Db } from '../src/db/database';
import { DiskStorage } from '../src/media/storage';
import { createTestServer } from './support';

const env = { AUTH_SECRET: 'x'.repeat(32) };
const reachable = { execute: async () => ({}) } as unknown as Db;
const unreachable = { execute: () => Promise.reject(new Error('down')) } as unknown as Db;
const appWith = (extra: Record<string, string> = {}, db = reachable) =>
  createApp({ config: loadConfig({ ...env, ...extra }), db, storage: new DiskStorage('unused') });

describe('configuration', () => {
  test('refuses a missing, short or example secret', () => {
    expect(() => loadConfig({})).toThrow(/AUTH_SECRET/);
    expect(() => loadConfig({ AUTH_SECRET: 'short' })).toThrow(/at least 32/);
    expect(() =>
      loadConfig({ AUTH_SECRET: 'replace-me-with-the-output-of-openssl-rand-hex-32' }),
    ).toThrow(/\.env\.example/);
  });

  test('treats empty variables as unset', () => {
    expect(loadConfig({ ...env, PORT: '', AI_PROVIDER: '' })).toMatchObject({
      PORT: 3000,
      AI_PROVIDER: 'none',
    });
  });

  test('never prints the secret', () => {
    expect(() => loadConfig({ AUTH_SECRET: 'hunter2' })).toThrow(/^(?!.*hunter2)/s);
  });
});

describe('public routes', () => {
  test('health reflects the database', async () => {
    expect((await appWith().request('/api/health')).status).toBe(200);
    expect((await appWith({}, unreachable).request('/api/health')).status).toBe(503);
  });

  test('meta matches the contract and reports disabled AI', async () => {
    const server = await createTestServer({ REGISTRATION_MODE: 'invite' });
    const fresh = metaResponseSchema.parse(await (await server.app.request('/api/meta')).json());
    expect(fresh.features.registration).toBe('open');
    await server.signUp('First');
    const response = await server.app.request('/api/meta');
    const meta = metaResponseSchema.parse(await response.json());
    expect(meta.features).toMatchObject({ ai: false, registration: 'invite' });
    expect(response.headers.get('x-kirja-api')).toBe('1');
  });

  test('unknown API routes answer with an error code', async () => {
    const response = await appWith().request('/api/nope');
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: 'not_found' });
  });

  test('the OpenAPI document describes every route', async () => {
    const document = (await (await appWith().request('/api/openapi.json')).json()) as {
      paths: Record<string, Record<string, { operationId: string }>>;
    };
    const documented = Object.values(document.paths)
      .flatMap((methods) => Object.values(methods))
      .map((operation) => operation.operationId);
    expect(documented.sort()).toEqual(Object.keys(api).sort());
  });
});

describe('web app', () => {
  test('serves files, falls back to index.html and stays inside its folder', async () => {
    const parent = await mkdtemp(path.join(tmpdir(), 'kirja-web-'));
    const root = path.join(parent, 'web');
    await mkdir(root);
    await writeFile(path.join(parent, 'secret.json'), '{"secret":true}');
    await writeFile(path.join(root, 'index.html'), '<title>Kirja</title>');
    await writeFile(path.join(root, 'app.js'), 'let a;');
    const app = appWith({ WEB_ROOT: root });

    const script = await app.request('/app.js');
    expect(script.headers.get('content-type')).toContain('text/javascript');
    expect(script.headers.get('cross-origin-embedder-policy')).toBe('require-corp');
    expect(await (await app.request('/recipes/123')).text()).toContain('Kirja');
    await writeFile(path.join(root, 'large.js'), 'let a;'.repeat(1000));
    const compressed = await app.request('/large.js', { headers: { 'Accept-Encoding': 'gzip' } });
    expect(compressed.headers.get('content-encoding')).toBe('gzip');
    expect((await app.request('/missing.js')).status).toBe(404);
    expect(await (await app.request('/..%2fsecret.json')).text()).not.toContain('secret":true');
  });
});
