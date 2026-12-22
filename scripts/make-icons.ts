import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { root } from './lib';

/**
 * Draws every size of the app icon from apps/app/assets/icon.svg. Run it after changing the drawing,
 * the results are committed.
 */
const assets = path.join(root, 'apps/app/assets');
const web = path.join(root, 'apps/app/public/icons');
const PAPER = '#F7F3EC';

const icon = readFileSync(path.join(assets, 'icon.svg'), 'utf8');
const square = icon.replace(' rx="14"', '');
const book = icon.replace(/<rect.*\/>/, '');
/** One color, the bookmark cut out so that it stays visible. */
const flat = (color: string) =>
  book
    .replace(/<path id="mark".*\/>/, '')
    .replaceAll('#1F1B16', color)
    .replace('id="book"', 'id="book" mask="url(#cut)"')
    .replace(
      '<g ',
      `<mask id="cut"><rect width="64" height="64" fill="#fff"/>${/<path id="mark".*\/>/
        .exec(book)![0]
        .replace('#B5462E', '#000')}</mask><g `,
    );

const draw = (svg: string, size: number) =>
  sharp(Buffer.from(svg), { density: (72 * size) / 64 }).resize(size, size);

/** The drawing smaller in the middle, for shapes that cut off the border. */
async function inset(svg: string, size: number, share: number, background?: string) {
  const inner = Math.round(size * share);
  return sharp({
    create: { width: size, height: size, channels: 4, background: background ?? '#0000' },
  }).composite([{ input: await draw(svg, inner).png().toBuffer() }]);
}

mkdirSync(web, { recursive: true });
copyFileSync(path.join(assets, 'icon.svg'), path.join(web, 'icon.svg'));
await draw(icon, 192).png().toFile(path.join(web, '192.png'));
await draw(icon, 512).png().toFile(path.join(web, '512.png'));
await (await inset(book, 512, 0.8, PAPER)).png().toFile(path.join(web, 'maskable.png'));
await draw(square, 180)
  .flatten({ background: PAPER })
  .png()
  .toFile(path.join(web, 'apple-touch.png'));

await draw(icon, 48).png().toFile(path.join(assets, 'favicon.png'));
await draw(square, 1024).flatten({ background: PAPER }).png().toFile(path.join(assets, 'icon.png'));
await (await inset(book, 1024, 0.66)).png().toFile(path.join(assets, 'android-icon.png'));
await (
  await inset(flat('#FFFFFF'), 1024, 0.66)
)
  .png()
  .toFile(path.join(assets, 'android-monochrome.png'));
await draw(book, 512).png().toFile(path.join(assets, 'splash.png'));
await draw(book.replaceAll('#1F1B16', '#EFE8DD'), 512)
  .png()
  .toFile(path.join(assets, 'splash-dark.png'));
await draw(flat('#FFFFFF'), 96).png().toFile(path.join(assets, 'notification.png'));
