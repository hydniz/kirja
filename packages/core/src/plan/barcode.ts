/** The numbers under barcodes on food: EAN-13, EAN-8 and UPC-A, which is an EAN-13 with a zero. */

/** Whether the last digit fits to the others. */
export function isBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  // Counted from the right, every other digit counts three times.
  const sum = digits.reverse().reduce((total, digit, at) => total + digit * (at % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** The form a product is stored under, null when a digit is wrong. Spaces are ignored. */
export function readBarcodeNumber(text: string): string | null {
  const code = text.replace(/[\s-]/g, '');
  if (!isBarcode(code)) return null;
  return code.length === 12 ? `0${code}` : code;
}

/** Widths of the four bars and gaps of a digit, on the left side of the middle. */
const ODD = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'];
const widths = ODD.map((digit) => [...digit].map(Number));
/** The same digits mirrored. Which ones are mirrored tells the first digit of an EAN-13. */
const mirrored = widths.map((digit) => digit.toReversed());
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

/** How far a digit may be from its pattern, as the sum of the errors in modules. */
const MAX_ERROR = 1.9;

function closest(runs: readonly number[], patterns: readonly (readonly number[])[]) {
  const total = runs.reduce((sum, run) => sum + run, 0);
  let best = { digit: -1, error: Infinity };
  patterns.forEach((pattern, digit) => {
    const error = pattern.reduce(
      (sum, width, at) => sum + Math.abs((runs[at]! / total) * 7 - width),
      0,
    );
    if (error < best.error) best = { digit, error };
  });
  return best;
}

/** Reads the runs that begin with the first dark bar. */
function decode(runs: readonly number[], perSide: 4 | 6): string | null {
  const count = perSide * 8 + 11;
  if (runs.length < count) return null;
  const total = runs.slice(0, count).reduce((sum, run) => sum + run, 0);
  const module = total / (perSide * 14 + 11);
  const isGuard = (from: number, length: number) =>
    runs.slice(from, from + length).every((run) => run > module * 0.35 && run < module * 1.9);
  const middle = 3 + perSide * 4;
  if (!isGuard(0, 3) || !isGuard(middle, 5) || !isGuard(count - 3, 3)) return null;

  let digits = '';
  let mirrors = '';
  for (let at = 0; at < perSide * 2; at++) {
    const isLeft = at < perSide;
    const from = 3 + at * 4 + (isLeft ? 0 : 5);
    const part = runs.slice(from, from + 4);
    const size = part.reduce((sum, run) => sum + run, 0) / module;
    if (size < 5.5 || size > 8.5) return null;
    const plain = closest(part, widths);
    const other = isLeft && perSide === 6 ? closest(part, mirrored) : null;
    const isMirrored = other !== null && other.error < plain.error;
    const found = isMirrored ? other : plain;
    if (found.error > MAX_ERROR) return null;
    digits += found.digit;
    if (isLeft) mirrors += isMirrored ? '1' : '0';
  }
  if (perSide === 6) {
    const first = FIRST.indexOf(mirrors);
    if (first < 0) return null;
    digits = `${first}${digits}`;
  }
  return isBarcode(digits) ? digits : null;
}

/** Lengths of dark and light parts along a line. */
function runsOf(line: Float32Array): { runs: number[]; startsDark: boolean } {
  const { length } = line;
  const reach = Math.max(8, Math.round(length / 24));
  // Halfway between the darkest and the lightest nearby. An average would move the edges where
  // there are more bars than gaps.
  const distance = (at: number) => {
    let low = Infinity;
    let high = -Infinity;
    const to = Math.min(length - 1, at + reach);
    for (let near = Math.max(0, at - reach); near <= to; near++) {
      const value = line[near]!;
      if (value < low) low = value;
      if (value > high) high = value;
    }
    return line[at]! - (low + high) / 2;
  };
  const runs: number[] = [];
  let before = distance(0);
  let begin = 0;
  const startsDark = before < 0;
  let isDark = startsDark;
  for (let at = 1; at < length; at++) {
    const now = distance(at);
    if (now < 0 !== isDark) {
      // Between two pixels, so that thin bars keep their width.
      const crossing = at - 1 + before / (before - now);
      runs.push(crossing - begin);
      begin = crossing;
      isDark = !isDark;
    }
    before = now;
  }
  runs.push(length - begin);
  return { runs, startsDark };
}

function readLine(line: Float32Array): string | null {
  const { runs, startsDark } = runsOf(line);
  const reversed = runs.toReversed();
  const endsDark = startsDark === (runs.length % 2 === 1);
  for (const [all, first] of [
    [runs, startsDark ? 0 : 1],
    [reversed, endsDark ? 0 : 1],
  ] as const) {
    for (let from = first; from + 43 <= all.length; from += 2) {
      const code = decode(all.slice(from, from + 59), 6) ?? decode(all.slice(from, from + 43), 4);
      if (code) return code;
    }
  }
  return null;
}

/** So many lines across the picture are tried in each direction. */
const LINES = 24;
/** Neighbours are averaged, which removes noise and leaves the bars as they are. */
const THICKNESS = 3;

/**
 * Finds a barcode in a gray picture, lying or standing, also upside down. Two lines have to agree,
 * because a check digit alone lets every tenth mistake pass.
 */
export function findBarcode(gray: ArrayLike<number>, width: number, height: number): string | null {
  const seen = new Map<string, number>();
  for (const isRow of [true, false]) {
    const length = isRow ? width : height;
    const across = isRow ? height : width;
    for (let step = 0; step < LINES; step++) {
      const at = Math.round(((step + 0.5) / LINES) * across - THICKNESS / 2);
      if (at < 0 || at + THICKNESS > across) continue;
      const line = new Float32Array(length);
      for (let row = at; row < at + THICKNESS; row++) {
        for (let along = 0; along < length; along++) {
          line[along]! += gray[isRow ? row * width + along : along * width + row]!;
        }
      }
      const code = readLine(line);
      if (!code) continue;
      const votes = (seen.get(code) ?? 0) + 1;
      if (votes === 2) return code;
      seen.set(code, votes);
    }
  }
  return null;
}
