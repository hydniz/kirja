/** A picture in shades of gray, made with the canvas of the browser. */
export function grayOf(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  fullWidth: number,
  fullHeight: number,
  maxSize: number,
): { gray: Uint8Array; width: number; height: number } | null {
  const scale = Math.min(1, maxSize / Math.max(fullWidth, fullHeight));
  const width = Math.round(fullWidth * scale);
  const height = Math.round(fullHeight * scale);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || width === 0 || height === 0) return null;
  context.drawImage(source, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  const gray = new Uint8Array(width * height);
  for (let at = 0; at < gray.length; at++) {
    const from = at * 4;
    gray[at] = data[from]! * 0.3 + data[from + 1]! * 0.59 + data[from + 2]! * 0.11;
  }
  return { gray, width, height };
}
