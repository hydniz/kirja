import { api } from '@kirja/contracts';
import { findBarcode } from '@kirja/core';
import sharp from 'sharp';
import { RequestLimiter } from '../auth/rate-limit';
import { ApiError } from '../errors';
import type { ProductSource } from '../product-source';
import type { RouteDeps } from './deps';

/** Enough to tell the bars apart, more only takes longer. */
const SIZE = 1600;
const MAX_PIXELS = 100_000_000;

/** Barcodes: what they stand for, and reading one from a photo for the apps. */
export function productRoutes({ handle }: RouteDeps, source: ProductSource) {
  const limiter = new RequestLimiter(60, 10 * 60 * 1000);

  handle(api.product, ({ params, query, userId }) => {
    limiter.hit(userId);
    return source.find(params.code, query.language);
  });

  // The photo is only looked at, never stored.
  handle(api.readBarcode, async ({ body, userId }) => {
    limiter.hit(userId);
    const picture = await sharp(Buffer.from(body.photo, 'base64'), { limitInputPixels: MAX_PIXELS })
      .autoOrient()
      .resize({ width: SIZE, height: SIZE, fit: 'inside', withoutEnlargement: true })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true })
      .catch(() => {
        throw new ApiError('validation_failed', 'This is not a photo');
      });
    const { data, info } = picture;
    return { code: findBarcode(data, info.width, info.height) };
  });
}
