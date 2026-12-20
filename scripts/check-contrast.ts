import { dark, light, type Palette } from '../apps/app/src/theme/tokens';

/** Every text color on every background it is used on. WCAG AA asks for 4.5 to 1. */
const pairs: [keyof Palette, keyof Palette][] = [
  ['ink', 'bg'],
  ['ink', 'surface'],
  ['ink', 'chip'],
  ['inkMuted', 'bg'],
  ['inkMuted', 'surface'],
  ['inkMuted', 'chip'],
  ['bg', 'ink'],
  ['accent', 'bg'],
  ['accent', 'surface'],
  ['accent', 'accentSoft'],
  ['accentInk', 'accent'],
  ['positive', 'bg'],
  ['positiveInk', 'positive'],
  ['positiveSoftInk', 'positiveSoft'],
  ['warningSoftInk', 'warningSoft'],
  ['dockInk', 'dock'],
  ['dockMuted', 'dock'],
  ['dockUrgent', 'dock'],
];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

let failed = false;
for (const [name, palette] of Object.entries({ light, dark })) {
  for (const [text, background] of pairs) {
    const [a, b] = [luminance(palette[text]), luminance(palette[background])];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) {
      failed = true;
      console.error(`${name}: ${text} on ${background} has ${ratio.toFixed(2)}, needs 4.5`);
    }
  }
}
if (failed) process.exit(1);
console.log('contrast ok');
