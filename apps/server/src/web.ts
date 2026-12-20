import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Handler } from 'hono';

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

/** Serves the exported web app. Paths without a matching file get index.html, the app routes them. */
export function serveWeb(root: string): Handler {
  const base = path.resolve(root);

  return async (c) => {
    const requested = path.resolve(base, `.${decodePath(c.req.path)}`);
    const inside = requested === base || requested.startsWith(base + path.sep);
    const extension = path.extname(requested);

    if (inside && extension in TYPES) {
      const file = await readFile(requested).catch(() => null);
      if (!file) return c.notFound();
      // Metro puts a content hash into these names, so they never change.
      const immutable = /^\/(_expo\/static|assets)\//.test(c.req.path);
      return c.body(new Uint8Array(file), 200, {
        'Content-Type': TYPES[extension]!,
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      });
    }

    const index = await readFile(path.join(base, 'index.html'), 'utf8');
    return c.html(index, 200, { 'Cache-Control': 'no-cache' });
  };
}

function decodePath(value: string): string {
  try {
    return decodeURIComponent(value).replaceAll('\0', '');
  } catch {
    return '/';
  }
}
