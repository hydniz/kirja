import { api } from '@kirja/contracts';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { drawBarcode } from '../../../packages/core/src/plan/barcode-picture';
import { ProductSource, readProduct } from '../src/product-source';
import { createTestServer } from './support';

const chocolate = {
  status: 1,
  product: {
    product_name: 'Dark chocolate',
    product_name_de: 'Zartbitterschokolade',
    product_name_en: '',
    product_quantity: '100',
    product_quantity_unit: 'g',
    nutrition_data_per: '100g',
    nutriments: {
      'energy-kcal_100g': 610,
      proteins_100g: 6.9,
      fat_100g: 48,
      carbohydrates_100g: 33,
    },
  },
};

describe('what a barcode stands for', () => {
  it('is read in the language of the person', () => {
    expect(readProduct(chocolate, 'de')).toEqual({
      name: 'Zartbitterschokolade',
      quantity: 100,
      unit: 'g',
      energy: {
        kcal: 610,
        per: 'g',
        isEstimate: false,
        nutrients: { proteinG: 6.9, fatG: 48, carbsG: 33 },
      },
    });
    expect(readProduct(chocolate, 'en')!.name).toBe('Dark chocolate');
  });

  it('survives entries with gaps and nonsense', () => {
    const product = {
      product_name: 'Juice',
      product_quantity: 'a lot',
      product_quantity_unit: 'bottles',
      nutriments: { 'energy-kcal_100g': 180_000 },
    };
    const empty = { name: 'Juice', quantity: null, unit: null, energy: null };
    expect(readProduct({ product }, 'en')).toEqual(empty);
    expect(readProduct({ product: { product_name: '  ' } }, 'en')).toBeNull();
    expect(readProduct({ status: 0 }, 'en')).toBeNull();
  });

  it('is asked once, and never when it is turned off', async () => {
    const load = vi.fn<typeof fetch>(async () => Response.json(chocolate));
    const source = new ProductSource(true, load);
    await source.find('4006381333931', 'de');
    expect((await source.find('4006381333931', 'en')).product!.name).toBe('Dark chocolate');
    expect(load).toHaveBeenCalledTimes(1);
    const off = await new ProductSource(false, load).find('4006381333931', 'de');
    expect(off).toEqual({ product: null, reason: 'off' });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tells an unknown number from a service that does not answer', async () => {
    const answering = (status: number) =>
      new ProductSource(true, async () => Response.json({}, { status })).find('96385074', 'de');
    expect((await answering(404)).reason).toBe('unknown');
    expect((await answering(503)).reason).toBe('unavailable');
  });
});

it('finds the barcode in a photo of the app', async () => {
  const server = await createTestServer({ BARCODE_LOOKUP: 'false' });
  const mia = await server.signUp('Mia');
  const { gray, width, height } = drawBarcode('4006381333931', { module: 6, slant: 0.1 });
  const read = async (photo: Buffer) =>
    mia.call(api.readBarcode, { body: { photo: photo.toString('base64') } });
  const picture = sharp(gray, { raw: { width, height, channels: 1 } });
  expect(await read(await picture.jpeg({ quality: 50 }).toBuffer())).toEqual({
    code: '4006381333931',
  });
  const blank = sharp({ create: { width: 300, height: 200, channels: 3, background: '#eee' } });
  expect(await read(await blank.jpeg().toBuffer())).toEqual({ code: null });
  expect(await mia.fails(api.readBarcode, { body: { photo: 'bm8gcGhvdG8=' } })).toBe(
    'validation_failed',
  );
  const params = { code: '4006381333931' };
  expect(await mia.call(api.product, { params, query: { language: 'de' } })).toEqual({
    product: null,
    reason: 'off',
  });
});
