import { MAX_PDF_PAGES, type PdfPages } from '@kirja/contracts';
import { execFile } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Enough to read small print, no matter how large the page claims to be. */
const PIXELS = 2000;
const TIMEOUT_MS = 90_000;
const MEMORY_KB = 1024 * 1024;

/**
 * A PDF comes from anywhere, so the program that reads it gets little memory and time, no shell
 * features and none of the settings of the server.
 */
const limited = (program: string, args: readonly string[]) =>
  run('/bin/sh', ['-c', `ulimit -v ${MEMORY_KB}; exec "$0" "$@"`, program, ...args], {
    timeout: TIMEOUT_MS,
    killSignal: 'SIGKILL',
    env: { NODE_ENV: 'production', PATH: process.env.PATH },
  });

/** Poppler is part of the image. Whoever runs the server without it has to install it. */
export const canReadPdf = (): Promise<boolean> =>
  run('pdftoppm', ['-v']).then(
    () => true,
    () => false,
  );

/** The pages of `file` as pictures, written to `folder`, which has to be empty otherwise. */
export async function readPdf(file: string, folder: string): Promise<PdfPages> {
  const { stdout } = await limited('pdfinfo', [file]);
  const total = Number(/^Pages:\s+(\d+)/m.exec(stdout)?.[1] ?? 0);
  if (total === 0) throw new Error('A PDF without pages');
  await limited('pdftoppm', [
    ...['-jpeg', '-jpegopt', 'quality=82', '-scale-to', String(PIXELS)],
    ...['-f', '1', '-l', String(Math.min(total, MAX_PDF_PAGES))],
    ...[file, path.join(folder, 'page')],
  ]);
  // The numbers have leading zeros, so the names sort like the pages.
  const names = (await readdir(folder)).filter((name) => /^page-\d+\.jpg$/.test(name)).sort();
  if (names.length === 0) throw new Error('No page could be drawn');
  const pages: string[] = [];
  for (const name of names) pages.push(await readFile(path.join(folder, name), 'base64'));
  return { pages, total };
}
