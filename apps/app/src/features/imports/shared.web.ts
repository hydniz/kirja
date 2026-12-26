import type { Shared } from './shared';

/** Has to match service-worker.js, which receives what is shared with the installed app. */
const CACHE = 'shared-with-kirja';
/** Whoever opens the app later should not find what somebody else shared. */
const VALID_FOR_MS = 10 * 60 * 1000;

export async function loadShared(): Promise<Shared> {
  const nothing = { text: '', photos: [] };
  if (!('caches' in window)) return nothing;
  const cache = await caches.open(CACHE);
  const note = await cache.match('/shared/note');
  if (!note) return nothing;
  const { text, at } = (await note.json()) as { text: string; at: number };
  if (Date.now() - at > VALID_FOR_MS) return nothing;
  const files = (await cache.keys()).filter(({ url }) => url.includes('/shared/photo'));
  const photos = await Promise.all(
    files.map(async (file) => URL.createObjectURL(await (await cache.match(file))!.blob())),
  );
  return { text, photos };
}

export async function forgetShared(): Promise<void> {
  if ('caches' in window) await caches.delete(CACHE);
}
