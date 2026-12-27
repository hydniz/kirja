import sharp from 'sharp';

/** Numbers that look random and are the same on every run. */
function sequence(seed: number) {
  let state = seed;
  return (from: number, to: number) => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return from + (state / 4294967296) * (to - from);
  };
}

const W = 1600;
const H = 1200;
const picture = (background: string, content: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="#2b1d10" flood-opacity=".28"/></filter></defs>
      <rect width="${W}" height="${H}" fill="${background}"/>${content}</svg>`,
    ),
  )
    .jpeg({ quality: 88 })
    .toBuffer();

const cloth = (color: string) =>
  Array.from(
    { length: 9 },
    (_, i) =>
      `<path d="M${i * 220 - 120} 0 L${i * 220 - 320} ${H}" stroke="${color}" stroke-width="26" opacity=".35"/>`,
  ).join('');

/** A swirl of dough with cinnamon, seen from above. */
export function bun(x: number, y: number, size: number, turn: number): string {
  const spiral = Array.from({ length: 90 }, (_, i) => {
    const angle = (i / 90) * Math.PI * 5 + turn;
    const r = size * 0.86 * (i / 90);
    return `${i === 0 ? 'M' : 'L'}${x + Math.cos(angle) * r} ${y + Math.sin(angle) * r * 0.92}`;
  }).join(' ');
  const pick = sequence(Math.round(x + y));
  const sugar = Array.from({ length: 14 }, () => {
    const [angle, r] = [pick(0, 6.28), pick(0, size * 0.8)];
    return `<rect x="${x + Math.cos(angle) * r}" y="${y + Math.sin(angle) * r * 0.9}" width="13" height="11" rx="3" fill="#fffaf0"/>`;
  }).join('');
  return `<ellipse cx="${x}" cy="${y}" rx="${size}" ry="${size * 0.92}" fill="#d59a55" filter="url(#s)"/>
    <ellipse cx="${x}" cy="${y - size * 0.04}" rx="${size * 0.94}" ry="${size * 0.85}" fill="#e2b06c"/>
    <path d="${spiral}" fill="none" stroke="#8a4b22" stroke-width="${size * 0.1}" stroke-linecap="round"/>${sugar}`;
}

/** A filled bowl or plate from above. */
export function dish(
  rim: string,
  base: string,
  seed: number,
  pieces: { color: string; count: number; size: number; shape?: 'round' | 'stick' | 'leaf' }[],
): string {
  const pick = sequence(seed);
  const toppings = pieces
    .flatMap(({ color, count, size, shape = 'round' }) =>
      Array.from({ length: count }, () => {
        const angle = pick(0, Math.PI * 2);
        const r = Math.sqrt(pick(0, 1)) * 330;
        const [x, y, turn] = [800 + Math.cos(angle) * r, 600 + Math.sin(angle) * r, pick(0, 180)];
        const s = size * pick(0.8, 1.2);
        const at = `transform="rotate(${turn} ${x} ${y})"`;
        if (shape === 'stick')
          return `<rect x="${x - s * 2}" y="${y - s / 4}" width="${s * 4}" height="${s / 2}" rx="${s / 4}" fill="${color}" ${at}/>`;
        if (shape === 'leaf')
          return `<path d="M${x - s} ${y} Q${x} ${y - s * 0.8} ${x + s} ${y} Q${x} ${y + s * 0.8} ${x - s} ${y}" fill="${color}" ${at}/>`;
        return `<circle cx="${x}" cy="${y}" r="${s}" fill="${color}"/><circle cx="${x - s * 0.25}" cy="${y - s * 0.3}" r="${s * 0.3}" fill="#fff" opacity=".25"/>`;
      }),
    )
    .join('');
  return `<circle cx="800" cy="600" r="470" fill="${rim}" filter="url(#s)"/>
    <circle cx="800" cy="600" r="405" fill="${base}"/>${toppings}`;
}

/** Drawn pictures instead of photos, so that nobody's work is used. */
export const pictures: Record<string, () => Promise<Buffer>[]> = {
  Korvapuusti: () => [
    picture(
      '#c9b79c',
      cloth('#b39f82') +
        [0, 1, 2]
          .flatMap((c) => [0, 1].map((r) => bun(400 + c * 400, 360 + r * 440, 175, c + r)))
          .join(''),
    ),
    picture('#e7ddcf', cloth('#d8cbb8') + bun(800, 600, 400, 0.6)),
    picture('#59656b', cloth('#4d585e') + bun(560, 520, 260, 1) + bun(1080, 720, 260, 2.4)),
  ],
  'Zitronenpasta mit Erbsen': () => [
    picture(
      '#8fa39a',
      cloth('#82968d') +
        dish('#f6f1e8', '#f0dd9a', 7, [
          { color: '#f3d479', count: 90, size: 46, shape: 'stick' },
          { color: '#7fa648', count: 46, size: 20 },
          { color: '#fff6cf', count: 26, size: 12, shape: 'stick' },
        ]),
    ),
  ],
  'Kichererbsen-Curry mit Reis': () => [
    picture(
      '#3f4a4d',
      cloth('#485457') +
        dish('#e9e2d4', '#cf7a2c', 21, [
          { color: '#e0a35a', count: 40, size: 32 },
          { color: '#4f7a3a', count: 24, size: 38, shape: 'leaf' },
          { color: '#fbf6ea', count: 60, size: 14, shape: 'stick' },
        ]),
    ),
  ],
  'Rote Linsensuppe': () => [
    picture(
      '#d7c6b2',
      cloth('#cab79f') +
        dish('#43606a', '#d9772f', 3, [
          { color: '#b7452b', count: 34, size: 9 },
          { color: '#5d8446', count: 14, size: 24, shape: 'leaf' },
        ]),
    ),
  ],
  Fattoush: () => [
    picture(
      '#b98f6a',
      cloth('#ab815c') +
        dish('#fbf7ef', '#dfe6c2', 12, [
          { color: '#c9392f', count: 24, size: 38 },
          { color: '#8db45d', count: 28, size: 36 },
          { color: '#3f7436', count: 34, size: 34, shape: 'leaf' },
          { color: '#e3bd7d', count: 16, size: 40, shape: 'stick' },
          { color: '#f3d5da', count: 12, size: 26 },
        ]),
    ),
  ],
};
