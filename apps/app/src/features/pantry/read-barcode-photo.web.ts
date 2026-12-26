import { findBarcode } from '@kirja/core';
import type { ApiClient } from '@/data/api-client';
import { grayOf } from '@/lib/gray-picture';

/** Finds the barcode in a photo, without sending it anywhere. */
export async function readBarcodePhoto(_: ApiClient, uri: string): Promise<string | null> {
  const picture = await createImageBitmap(await (await fetch(uri)).blob());
  const canvas = document.createElement('canvas');
  // Large first, then small: a sharp photo has noise that disappears when it shrinks.
  for (const size of [1600, 900]) {
    const small = grayOf(canvas, picture, picture.width, picture.height, size);
    const code = small && findBarcode(small.gray, small.width, small.height);
    if (code) return code;
  }
  return null;
}
