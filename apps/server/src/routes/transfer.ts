import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import type { ImportResult } from '@kirja/contracts';
import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { ApiError, errorJson } from '../errors';
import { identify, requireSameOrigin } from '../http';
import { logEvent } from '../log';
import { collectExport, writeExport } from '../transfer/export';
import { importExport } from '../transfer/import';
import { openZip } from '../transfer/zip';
import type { RouteDeps } from './deps';

const MEGABYTE = 1024 * 1024;

/** All data of a user as one file, see packages/contracts/src/transfer.ts. */
export function transferRoutes(app: Hono, deps: RouteDeps) {
  const { db, config, sessions, notifier } = deps;
  /** An import is a lot of work, one at a time is enough for everyone. */
  const importing = new Set<string>();

  app.get('/api/export', async (c) => {
    const { userId } = await identify(c, db, sessions);
    const data = await collectExport(db, userId);
    const file = await writeExport(deps, data);
    const day = new Date(data.exportedAt).toISOString().slice(0, 10);
    logEvent('exported', { userId });
    return c.body(Readable.toWeb(file) as globalThis.ReadableStream, 200, {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="kirja-${day}.zip"`,
      'Cache-Control': 'no-store',
    });
  });

  app.post(
    '/api/import',
    bodyLimit({
      maxSize: config.MAX_IMPORT_MB * MEGABYTE,
      onError: (c) => errorJson(c, 'payload_too_large', 'Import is too large'),
    }),
    async (c) => {
      requireSameOrigin(c, config);
      const { userId } = await identify(c, db, sessions);
      const { body } = c.req.raw;
      if (!body) throw new ApiError('bad_request', 'Expected a zip file');
      if (importing.has(userId)) throw new ApiError('rate_limited', 'An import is running');
      importing.add(userId);
      const folder = await mkdtemp(path.join(tmpdir(), 'kirja-import-'));
      try {
        const file = path.join(folder, 'import.zip');
        await pipeline(Readable.fromWeb(body as ReadableStream), createWriteStream(file));
        const zip = await openZip(file);
        try {
          const household = c.req.query('household') ?? '';
          const maxPhoto = config.MAX_UPLOAD_MB * MEGABYTE;
          const result = await importExport(deps, userId, household, zip, maxPhoto);
          logEvent('imported', { userId, entries: result.entries, failed: result.failed });
          notifier.notify();
          return c.json(result satisfies ImportResult);
        } finally {
          zip.close();
        }
      } finally {
        importing.delete(userId);
        await rm(folder, { recursive: true, force: true });
      }
    },
  );
}
