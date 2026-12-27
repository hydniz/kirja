import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { cleanHeight, type Box } from '@/features/tour/cut';
import { lit, placeCard, shadePath } from '@/features/tour/place';
import { tipsOf, tours, type TourPage } from '@/features/tour/tours';
import de from '@/i18n/de.json';
import en from '@/i18n/en.json';

const app = path.join(import.meta.dirname, '..');
const sources = ['src', 'app']
  .flatMap((folder) =>
    readdirSync(path.join(app, folder), { recursive: true, encoding: 'utf8' }).map((file) =>
      path.join(app, folder, file),
    ),
  )
  .filter((file) => file.endsWith('.tsx'))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');
const pages = Object.keys(tours) as TourPage[];
const lookUp = (texts: object, key: string) =>
  key.split('.').reduce<unknown>((part, name) => (part as Record<string, unknown>)?.[name], texts);

describe.each(pages)('the tour of %s', (page) => {
  test('has texts in both languages', () => {
    for (const { title, text } of tipsOf(page)) {
      for (const texts of [de, en]) {
        expect(lookUp(texts, title), title).toBeTypeOf('string');
        expect(lookUp(texts, text), text).toBeTypeOf('string');
      }
    }
  });

  test('points at parts that exist and is used by a page', () => {
    for (const { spot } of tipsOf(page)) {
      if (spot) expect(sources, spot).toMatch(new RegExp(`['"]${spot.replace('.', '\\.')}['"]`));
    }
    expect(sources).toMatch(new RegExp(`(withTour\\('${page}'|<Tour page="${page}")`));
  });
});

describe('the card', () => {
  const screen = { width: 400, height: 800 };
  const insets = { top: 40, bottom: 20, left: 0, right: 0 };
  const card = { width: 340, height: 200 };
  const overlaps = (light: { x: number; y: number; width: number; height: number }) => {
    const { left, top } = placeCard(light, card, screen, insets);
    return (
      left < light.x + light.width &&
      left + card.width > light.x &&
      top < light.y + light.height &&
      top + card.height > light.y
    );
  };

  test('leaves the lit part free and stays on the screen', () => {
    for (let y = 0; y <= 760; y += 20) {
      const light = lit({ x: 20, y, width: 360, height: 60 }, screen, card.width);
      expect(overlaps(light), `at ${y}`).toBe(false);
      const { top } = placeCard(light, card, screen, insets);
      expect(top).toBeGreaterThanOrEqual(insets.top);
      expect(top + card.height).toBeLessThanOrEqual(screen.height - insets.bottom);
    }
  });

  test('stands beside a part that is as high as the screen', () => {
    const wide = { width: 1200, height: 500 };
    const light = { x: 0, y: 0, width: 300, height: 500 };
    expect(placeCard(light, card, wide, insets).left).toBeGreaterThan(300);
  });

  test('is in the middle without a part', () => {
    expect(placeCard(null, card, screen, insets)).toEqual({ left: 30, top: 300, side: null });
  });
});

test('long lists are only lit at the beginning', () => {
  const card = { width: 320, height: 200 };
  const screen = { width: 400, height: 800 };
  expect(lit({ x: 0, y: 100, width: 400, height: 5000 }, screen, card.width)).toEqual({
    x: 3,
    y: 94,
    width: 394,
    height: 352,
  });
});

test('a column with room beside it is lit down to the end', () => {
  const screen = { width: 1200, height: 900 };
  const light = lit({ x: 870, y: 0, width: 330, height: 900 }, screen, 320);
  expect(light).toEqual({ x: 864, y: 3, width: 333, height: 894 });
});

test('everything is dark without a lit part', () => {
  expect(shadePath(null, { width: 10, height: 20 })).toBe('M0 0H10V20H0Z');
});

describe('a part that is too high', () => {
  const box = (top: number, bottom: number, children: Box[] = []): Box => ({
    children,
    getBoundingClientRect: () => ({ top, bottom, height: bottom - top }),
  });
  // A heading and dishes of 150, each with a photo next to a text.
  const dish = (top: number) =>
    box(top, top + 150, [box(top, top + 50), box(top + 60, top + 80), box(top + 90, top + 140)]);
  const list = box(150, 900, [150, 300, 450, 600, 750].map(dish));

  test('is framed up to the end of a row', () => {
    const section = box(100, 900, [box(100, 130), list]);
    expect(cleanHeight(section, 400)).toBe(350);
    // Wrapped in as many views as you like.
    expect(cleanHeight(box(100, 900, [box(100, 900, [section])]), 400)).toBe(350);
  });

  test('is framed inside the first row when that is higher than allowed', () => {
    expect(cleanHeight(box(150, 900, [list]), 100)).toBe(80);
  });

  test('never cuts through something that stands beside a finished block', () => {
    const beside = box(0, 500, [box(0, 40), box(50, 90), box(60, 500)]);
    expect(cleanHeight(beside, 100)).toBe(40);
  });

  test('is left alone without any place to cut', () => {
    expect(cleanHeight(box(0, 900, [box(0, 900)]), 400)).toBeNull();
    expect(cleanHeight({}, 400)).toBeNull();
  });
});
