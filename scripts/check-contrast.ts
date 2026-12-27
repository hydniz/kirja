import { accents } from '../packages/contracts/src/display';
import { paletteOf, type Palette } from '../apps/app/src/theme/tokens';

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
  ['danger', 'bg'],
  ['danger', 'surface'],
  ['dangerInk', 'danger'],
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

/** With more contrast outlines have to be seen as well, and texts reach AAA. */
const outlines: [keyof Palette, keyof Palette][] = [
  ['line', 'bg'],
  ['line', 'surface'],
  ['lineStrong', 'bg'],
];
const reading: [keyof Palette, keyof Palette][] = [
  ['ink', 'bg'],
  ['inkMuted', 'bg'],
  ['inkMuted', 'surface'],
  ['inkMuted', 'chip'],
];
const ratioOf = (palette: Palette, [text, background]: [keyof Palette, keyof Palette]) => {
  const [a, b] = [luminance(palette[text]), luminance(palette[background])];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

let failed = false;
function check(name: string, palette: Palette, wanted: typeof pairs, least: number) {
  for (const pair of wanted) {
    const ratio = ratioOf(palette, pair);
    if (ratio >= least) continue;
    failed = true;
    console.error(`${name}: ${pair.join(' on ')} has ${ratio.toFixed(2)}, needs ${least}`);
  }
}
for (const accent of accents) {
  for (const scheme of ['light', 'dark'] as const) {
    check(`${accent} ${scheme}`, paletteOf(scheme, { accent, contrast: false }), pairs, 4.5);
    const strong = paletteOf(scheme, { accent, contrast: true });
    const name = `${accent} ${scheme} with more contrast`;
    check(name, strong, pairs, 4.5);
    check(name, strong, reading, 7);
    check(name, strong, outlines, 3);
  }
}
if (failed) process.exit(1);
console.log('contrast ok');
