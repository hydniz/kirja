import { describe, expect, test } from 'vitest';
import { findBarcode, isBarcode, readBarcodeNumber } from './barcode';
import { drawBarcode } from './barcode-picture';

/** Always the same noise, so that a failure can be repeated. */
function noise(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648 - 0.5;
  };
}

function blurred({ gray, width, height }: ReturnType<typeof drawBarcode>, reach: number) {
  const result = new Uint8Array(gray.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let by = -reach; by <= reach; by++) {
        sum += gray[y * width + Math.min(width - 1, Math.max(0, x + by))]!;
      }
      result[y * width + x] = sum / (reach * 2 + 1);
    }
  }
  return { gray: result, width, height };
}

const find = (picture: ReturnType<typeof drawBarcode>) =>
  findBarcode(picture.gray, picture.width, picture.height);

test('a mistyped number is noticed', () => {
  expect(isBarcode('4006381333931')).toBe(true);
  expect(isBarcode('4006381333932')).toBe(false);
  expect(isBarcode('96385074')).toBe(true);
  expect(readBarcodeNumber('0 36000 29145 2')).toBe('0036000291452');
  expect(readBarcodeNumber('Milch')).toBeNull();
});

describe('a barcode in a picture', () => {
  test.each(['4006381333931', '9780201379624', '0036000291452', '5901234123457', '96385074'])(
    '%s is read',
    (code) => {
      expect(find(drawBarcode(code))).toBe(code);
      expect(find(drawBarcode(code, { turns: 1 }))).toBe(code);
      expect(find(drawBarcode(code, { turns: 2 }))).toBe(code);
    },
  );

  test('is read when it is slanted, blurred, noisy and unevenly lit', () => {
    const code = '4006381333931';
    expect(find(drawBarcode(code, { slant: 0.15 }))).toBe(code);
    expect(find(blurred(drawBarcode(code, { module: 3 }), 1))).toBe(code);
    const picture = drawBarcode(code, { module: 3 });
    const random = noise(7);
    picture.gray.forEach((value, at) => {
      const light = 0.45 + (0.5 * (at % picture.width)) / picture.width;
      picture.gray[at] = Math.max(0, Math.min(255, value * light + random() * 30));
    });
    expect(find(picture)).toBe(code);
  });

  test('is not found where there is none', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const random = noise(seed);
      const gray = Uint8Array.from({ length: 640 * 480 }, () => 128 + random() * 255);
      expect(findBarcode(gray, 640, 480)).toBeNull();
    }
  });
});
