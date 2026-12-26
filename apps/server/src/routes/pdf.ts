import { MAX_PDF_MB, PDF_PATH, type PdfPages } from '@kirja/contracts';
import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { RequestLimiter } from '../auth/rate-limit';
import { ApiError, errorJson } from '../errors';
import { identify, requireSameOrigin } from '../http';
import { readPdf } from '../media/pdf';
import type { RouteDeps } from './deps';

/** Turns the pages of a PDF into pictures, which are then read like photos. */
export function pdfRoutes(app: Hono, { db, config, sessions }: RouteDeps) {
  const limiter = new RequestLimiter(40, 10 * 60 * 1000);
  let queue: Promise<unknown> = Promise.resolve();

  async function draw(data: Uint8Array): Promise<PdfPages> {
    const folder = await mkdtemp(path.join(tmpdir(), 'kirja-pdf-'));
    try {
      const file = path.join(folder, 'recipe.pdf');
      await writeFile(file, data);
      return await readPdf(file, folder);
    } catch {
      // Damaged, protected with a password, or no PDF at all.
      throw new ApiError('bad_request', 'This PDF cannot be read');
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }

  app.post(
    PDF_PATH,
    bodyLimit({
      maxSize: MAX_PDF_MB * 1024 * 1024,
      onError: (c) => errorJson(c, 'payload_too_large', 'PDF is too large'),
    }),
    async (c) => {
      requireSameOrigin(c, config);
      const { userId } = await identify(c, db, sessions);
      limiter.hit(userId);
      const data = new Uint8Array(await c.req.arrayBuffer());
      // One after the other, because drawing pages takes a lot of memory.
      const result = queue.then(() => draw(data));
      queue = result.catch(() => undefined);
      return c.json((await result) satisfies PdfPages);
    },
  );
}
