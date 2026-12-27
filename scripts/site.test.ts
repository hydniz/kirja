import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import { root } from './lib';

const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const all = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((m) => m[1]!);
const pages = { en: read('site/index.html'), de: read('site/de/index.html') };
const texts = [
  'README.md',
  'README.de.md',
  'docs/INSTALL.md',
  'docs/INSTALL.de.md',
  'site/install.md',
  'site/llms.txt',
];

test('the website has the same parts in both languages', () => {
  const parts = (html: string) =>
    all(html, /<(\/?[a-z][a-z0-9]*)[\s>]/g).filter((tag) => !/^\/?(code|a)$/.test(tag));
  expect(parts(pages.de)).toEqual(parts(pages.en));
  expect(all(pages.de, / id="([^"]+)"/g)).toEqual(all(pages.en, / id="([^"]+)"/g));
});

test.each(Object.entries(pages))(
  'the page in %s finds its files and loads no others',
  (language, html) => {
    const folder = path.join(root, 'site', language === 'de' ? 'de' : '');
    const files = [
      ...all(html, /\ssrc="([^"]+)"/g),
      ...all(html, /<link rel="(?:icon|stylesheet)" href="([^"]+)"/g),
    ];
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) expect(existsSync(path.join(folder, file)), file).toBe(true);
    const ids = all(html, / id="([^"]+)"/g);
    for (const anchor of all(html, /href="#([^"]+)"/g)) expect(ids).toContain(anchor);
    // Every picture but the last of a scene says where the finger goes next.
    for (const scene of all(html, /<div class="scene(?: on)?">([\s\S]*?)<\/div>/g)) {
      const taps = scene
        .split('<img')
        .slice(1)
        .map((img) => /data-tap="[\d.]+ [\d.]+"/.test(img));
      expect(taps.slice(0, -1)).not.toContain(false);
    }
  },
);

test('the website, the READMEs and the guides install with the same commands', () => {
  const html = pages.en.replaceAll('&amp;', '&').replaceAll('&quot;', '"');
  for (const script of ['install.sh', 'install.ps1']) {
    const address = `https://raw.githubusercontent.com/hydniz/kirja/main/${script}`;
    for (const text of [html, pages.de, ...texts.slice(0, 5).map(read)]) {
      expect(text).toContain(address);
    }
    expect(existsSync(path.join(root, script))).toBe(true);
  }
});

test('links into the repository lead to a file', () => {
  const links = [...Object.values(pages), ...texts.map(read)].flatMap((text) =>
    all(text, /github\.com\/hydniz\/kirja\/blob\/main\/([^"#)>\s]+)/g),
  );
  expect(links.length).toBeGreaterThan(10);
  for (const link of links) expect(existsSync(path.join(root, link)), link).toBe(true);
  for (const file of [
    'README.md',
    'README.de.md',
    'docs/DEVELOPMENT.md',
    'docs/CONFIGURATION.md',
  ]) {
    for (const link of all(read(file), /\]\((?!https?:)([^)#]+)/g)) {
      expect(existsSync(path.join(root, path.dirname(file), link)), `${file} ${link}`).toBe(true);
    }
  }
});
