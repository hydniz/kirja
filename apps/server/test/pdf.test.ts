import { CLIENT_HEADER, PDF_PATH, type PdfPages } from '@kirja/contracts';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { canReadPdf } from '../src/media/pdf';
import { drawPdf } from './draw-pdf';
import { createTestServer } from './support';

const isInstalled = await canReadPdf();

describe('a PDF', () => {
  it.skipIf(!isInstalled)('becomes pictures of its pages', async () => {
    const server = await createTestServer();
    const mia = await server.signUp('Mia');
    const send = (
      body: Uint8Array,
      headers: Record<string, string> = { Authorization: `Bearer ${mia.accessToken}` },
    ) =>
      server.app.request(PDF_PATH, {
        method: 'POST',
        headers: { [CLIENT_HEADER]: 'native', ...headers },
        body: new Uint8Array(body),
      });

    const answer = await send(drawPdf(['Pancakes', 'Waffles']));
    expect(answer.status).toBe(200);
    const { pages, total } = (await answer.json()) as PdfPages;
    expect(total).toBe(2);
    expect(pages).toHaveLength(2);
    expect(pages[0]).not.toBe(pages[1]);
    const { format, height } = await sharp(Buffer.from(pages[0]!, 'base64')).metadata();
    expect([format, height]).toEqual(['jpeg', 2000]);

    expect((await send(Buffer.from('%PDF-1.4 nonsense'))).status).toBe(400);
    expect((await send(drawPdf(['Secret']), {})).status).toBe(401);
  });
});
