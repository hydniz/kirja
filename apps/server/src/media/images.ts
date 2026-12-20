import { mediaVariants } from '@kirja/contracts';
import { encode } from 'blurhash';
import sharp from 'sharp';
import { ApiError } from '../errors';

export interface ProcessedImage {
  width: number;
  height: number;
  blurhash: string;
  files: { name: string; data: Uint8Array }[];
}

/** Larger images are refused, they would need too much memory to decode. */
const MAX_PIXELS = 80_000_000;

const startsWith = (data: Uint8Array, bytes: number[], offset = 0) =>
  bytes.every((byte, i) => data[offset + i] === byte);
const ascii = (data: Uint8Array, from: number, to: number) =>
  String.fromCharCode(...data.subarray(from, to));

/** Goes by the first bytes. The name and type a client sends can say anything. */
export function isSupportedImage(data: Uint8Array): boolean {
  return (
    startsWith(data, [0xff, 0xd8, 0xff]) ||
    startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
    (ascii(data, 0, 4) === 'RIFF' && ascii(data, 8, 12) === 'WEBP') ||
    (ascii(data, 4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(data, 8, 12)))
  );
}

/** Encodes the picture anew in all sizes. That also drops location and camera data. */
export async function processImage(data: Uint8Array): Promise<ProcessedImage> {
  if (!isSupportedImage(data)) throw new ApiError('unsupported_image', 'Not a supported image');
  try {
    const original = sharp(data, { limitInputPixels: MAX_PIXELS, failOn: 'error' }).autoOrient();
    const largest = Number(mediaVariants.at(-1));
    const { data: pixels, info } = await original
      .resize({ width: largest, height: largest, fit: 'inside', withoutEnlargement: true })
      .toColorspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true });
    const decoded = () =>
      sharp(pixels, { raw: { width: info.width, height: info.height, channels: info.channels } });

    const files = await Promise.all(
      mediaVariants.flatMap((size) => {
        const resized = decoded().resize({
          width: Number(size),
          height: Number(size),
          fit: 'inside',
          withoutEnlargement: true,
        });
        return [
          resized
            .clone()
            .webp({ quality: 80 })
            .toBuffer()
            .then((buffer) => ({ name: `${size}.webp`, data: buffer })),
          resized
            .clone()
            .flatten({ background: '#ffffff' })
            .jpeg({ quality: 82, mozjpeg: true })
            .toBuffer()
            .then((buffer) => ({ name: `${size}.jpg`, data: buffer })),
        ];
      }),
    );
    const tiny = await decoded()
      .resize(32, 32, { fit: 'inside' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const blurhash = encode(
      new Uint8ClampedArray(tiny.data),
      tiny.info.width,
      tiny.info.height,
      4,
      3,
    );
    return { width: info.width, height: info.height, blurhash, files };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('unsupported_image', 'The image could not be read');
  }
}
