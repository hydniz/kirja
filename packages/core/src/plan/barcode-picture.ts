/** Draws barcodes for tests. Not part of the app. */

const ODD = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
const FIRST = [
  '000000',
  '001011',
  '001101',
  '001110',
  '010011',
  '011001',
  '011100',
  '010101',
  '010110',
  '011010',
];
const flipped = (bits: string) => [...bits].map((bit) => (bit === '0' ? '1' : '0')).join('');
const backwards = (bits: string) => [...bits].reverse().join('');

function modulesOf(code: string): string {
  const isLong = code.length === 13;
  const mirrors = isLong ? FIRST[Number(code[0])]! : '0000';
  const digits = [...(isLong ? code.slice(1) : code)].map(Number);
  const half = digits.length / 2;
  const left = digits
    .slice(0, half)
    .map((digit, at) => (mirrors[at] === '1' ? backwards(flipped(ODD[digit]!)) : ODD[digit]!));
  const right = digits.slice(half).map((digit) => flipped(ODD[digit]!));
  return `101${left.join('')}01010${right.join('')}101`;
}

interface Options {
  /** Pixels per bar. */
  module?: number;
  /** Quarter turns. */
  turns?: 0 | 1 | 2;
  /** Pixels to the side for every pixel down. */
  slant?: number;
}

export function drawBarcode(code: string, { module = 4, turns = 0, slant = 0 }: Options = {}) {
  const bits = modulesOf(code);
  const width = Math.round((bits.length + 40) * module);
  const height = 240;
  const gray = new Uint8Array(width * height).fill(235);
  for (let y = 40; y < height - 40; y++) {
    for (let x = 0; x < width; x++) {
      const at = Math.floor((x - slant * (y - height / 2)) / module) - 20;
      if (bits[at] === '1') gray[y * width + x] = 25;
    }
  }
  if (turns === 0) return { gray, width, height };
  if (turns === 2) return { gray: gray.toReversed(), width, height };
  const turned = new Uint8Array(gray.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) turned[x * height + (height - 1 - y)] = gray[y * width + x]!;
  }
  return { gray: turned, width: height, height: width };
}
