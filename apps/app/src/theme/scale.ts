import type { Display } from '@kirja/contracts';

/** How much larger texts, icons and buttons are than drawn. */
const scales: Record<Display['textSize'], number> = { normal: 1, large: 1.2, huge: 1.45 };
/** Up to this size a text is read, above it is a title or a step in cook mode. */
const READING_SIZE = 18;

export const scaleOf = ({ textSize }: Display): number => scales[textSize];

/** Titles are large already and grow half as much, otherwise nothing else fits next to them. */
export const scaled = (size: number, scale: number): number =>
  Math.round(size * (size > READING_SIZE ? 1 + (scale - 1) / 2 : scale) * 2) / 2;

/** The same text style in the size this device shows it. */
export function enlarged<T extends { fontSize?: number; lineHeight?: number }>(
  style: T,
  scale: number,
): T {
  if (scale === 1) return style;
  const { fontSize = 16, lineHeight } = style;
  const size = scaled(fontSize, scale);
  return {
    ...style,
    fontSize: size,
    ...(lineHeight ? { lineHeight: Math.ceil((lineHeight * size) / fontSize) } : {}),
  };
}
