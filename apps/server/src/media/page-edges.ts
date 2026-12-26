import type { PageCrop } from '@kirja/contracts';
import sharp from 'sharp';

/** Long side of the picture that is looked at. The edge of a page does not need more. */
const SIZE = 240;
/** Room left around the page, so that nothing at its edge gets lost. */
const MARGIN = 0.012;

/**
 * Finds a bright page on a darker table, without a model. Null when there is no clear page, or when
 * it already fills the photo.
 */
export async function findPage(photo: Uint8Array): Promise<PageCrop | null> {
  const { data, info } = await sharp(photo)
    .resize(SIZE, SIZE, { fit: 'inside' })
    .flatten({ background: '#ffffff' })
    .greyscale()
    // Text and lines are thinner than this, so the page becomes one even area.
    .median(9)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const gray = Uint8Array.from({ length: width * height }, (_, i) => data[i * channels]!);
  const split = separate(gray);
  // Without two clearly different kinds of areas the threshold would only cut through shadows.
  if (split.clarity < 0.62 || split.distance < 45) return null;

  const page = largestArea(gray, split.threshold, width, height);
  const share = page.count / gray.length;
  if (share < 0.15) return null;
  const rows = extent(page.rows, width);
  const columns = extent(page.columns, height);
  if (!rows || !columns) return null;
  const [top, bottom] = rows;
  const [left, right] = columns;
  const box = (right - left) * (bottom - top);
  if (box === 0 || page.count / box < 0.72) return null;
  // A page is about as wide everywhere, a white plate is not.
  if (!isEven(page.rows, rows) || !isEven(page.columns, columns)) return null;

  const x = Math.max(0, left / width - MARGIN);
  const y = Math.max(0, top / height - MARGIN);
  const crop = {
    x,
    y,
    width: Math.min(1, right / width + MARGIN) - x,
    height: Math.min(1, bottom / height + MARGIN) - y,
  };
  return crop.width * crop.height > 0.94 ? null : crop;
}

/** Splits dark from bright where both groups are most alike in themselves (Otsu). */
function separate(gray: Uint8Array) {
  const histogram = new Array<number>(256).fill(0);
  for (const value of gray) histogram[value]! += 1;
  const total = gray.length;
  const sum = histogram.reduce((all, count, value) => all + count * value, 0);
  const mean = sum / total;
  const variance =
    histogram.reduce((all, count, value) => all + count * (value - mean) ** 2, 0) / total;
  let best = { threshold: 0, between: 0, distance: 0 };
  let dark = 0;
  let darkSum = 0;
  for (let value = 0; value < 255; value++) {
    dark += histogram[value]!;
    darkSum += histogram[value]! * value;
    const bright = total - dark;
    if (dark === 0 || bright === 0) continue;
    const distance = (sum - darkSum) / bright - darkSum / dark;
    const between = (dark / total) * (bright / total) * distance ** 2;
    if (between > best.between) best = { threshold: value, between, distance };
  }
  return { ...best, clarity: variance > 0 ? best.between / variance : 0 };
}

/** The largest connected bright area, counted by row and by column. */
function largestArea(gray: Uint8Array, threshold: number, width: number, height: number) {
  const seen = new Uint8Array(gray.length);
  let largest = { count: 0, rows: [] as number[], columns: [] as number[] };
  for (let first = 0; first < gray.length; first++) {
    if (seen[first] || gray[first]! <= threshold) continue;
    const rows = new Array<number>(height).fill(0);
    const columns = new Array<number>(width).fill(0);
    const open = [first];
    let count = 0;
    seen[first] = 1;
    while (open.length > 0) {
      const at = open.pop()!;
      const x = at % width;
      const y = (at - x) / width;
      count += 1;
      rows[y]! += 1;
      columns[x]! += 1;
      const near = [
        x > 0 ? at - 1 : -1,
        x < width - 1 ? at + 1 : -1,
        y > 0 ? at - width : -1,
        y < height - 1 ? at + width : -1,
      ];
      for (const next of near) {
        if (next < 0 || seen[next] || gray[next]! <= threshold) continue;
        seen[next] = 1;
        open.push(next);
      }
    }
    if (count > largest.count) largest = { count, rows, columns };
  }
  return largest;
}

/** Most rows are about as long as the longest one. */
function isEven(counts: readonly number[], [first, end]: [number, number]): boolean {
  const longest = Math.max(...counts);
  const long = counts.filter((count) => count >= longest * 0.85).length;
  return long >= (end - first) * 0.65;
}

/** From the first to the last row that belongs to the page and not to a reflection next to it. */
function extent(counts: readonly number[], across: number): [number, number] | null {
  const least = Math.max(across * 0.1, Math.max(...counts) * 0.3);
  const first = counts.findIndex((count) => count >= least);
  const last = counts.findLastIndex((count) => count >= least);
  return first < 0 ? null : [first, last + 1];
}
