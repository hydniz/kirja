import type { PackagedProduct, ProductAnswer } from '@kirja/contracts';
import { z } from 'zod';
import { logEvent } from './log';

const TIMEOUT_MS = 8000;
const KEEP = 500;
const FIELDS =
  'product_name,product_name_de,product_name_en,generic_name_de,generic_name_en,product_quantity,product_quantity_unit,nutrition_data_per,nutriments';

/** Volunteers fill this in, so any field can be missing or nonsense. */
const number = z.coerce.number().finite().nonnegative().optional().catch(undefined);
const text = z.string().trim().optional().catch(undefined);
const answerSchema = z.object({
  product: z
    .object({
      product_name: text,
      product_name_de: text,
      product_name_en: text,
      generic_name_de: text,
      generic_name_en: text,
      product_quantity: number,
      product_quantity_unit: text,
      nutrition_data_per: text,
      nutriments: z
        .object({
          'energy-kcal_100g': number,
          proteins_100g: number,
          fat_100g: number,
          carbohydrates_100g: number,
        })
        .optional()
        .catch(undefined),
    })
    .optional(),
});

const grams = (value: number | undefined) => (value !== undefined && value <= 100 ? value : null);

/** Null when not even the name is known. */
export function readProduct(body: unknown, language: 'de' | 'en'): PackagedProduct | null {
  const { product } = answerSchema.parse(body);
  if (!product) return null;
  const name =
    product[`product_name_${language}`] ||
    product.product_name ||
    product[`generic_name_${language}`];
  if (!name) return null;
  const unit = product.product_quantity_unit === 'ml' ? 'ml' : 'g';
  const isKnownUnit = ['g', 'ml'].includes(product.product_quantity_unit ?? '');
  const quantity = isKnownUnit && product.product_quantity ? product.product_quantity : null;
  const { nutriments } = product;
  const kcal = nutriments?.['energy-kcal_100g'];
  return {
    name: name.slice(0, 200),
    quantity,
    unit: quantity === null ? null : unit,
    energy:
      kcal === undefined || kcal > 1000
        ? null
        : {
            kcal,
            per: product.nutrition_data_per === '100ml' ? 'ml' : unit,
            isEstimate: false,
            nutrients: {
              proteinG: grams(nutriments?.proteins_100g),
              fatG: grams(nutriments?.fat_100g),
              carbsG: grams(nutriments?.carbohydrates_100g),
            },
          },
  };
}

/**
 * Asks Open Food Facts what a barcode stands for. Only the number is sent, and the server asks, so
 * the service does not learn who scanned it.
 */
export class ProductSource {
  private readonly known = new Map<string, unknown>();

  constructor(
    private readonly isOn: boolean,
    private readonly load: typeof fetch = fetch,
  ) {}

  async find(code: string, language: 'de' | 'en'): Promise<ProductAnswer> {
    if (!this.isOn) return { product: null, reason: 'off' };
    try {
      const body = this.known.get(code) ?? (await this.ask(code));
      const product = readProduct(body, language);
      if (product) {
        if (this.known.size >= KEEP) this.known.clear();
        this.known.set(code, body);
      }
      return { product, reason: product ? null : 'unknown' };
    } catch {
      logEvent('product_lookup_failed');
      return { product: null, reason: 'unavailable' };
    }
  }

  private async ask(code: string): Promise<unknown> {
    const response = await this.load(
      `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`,
      { headers: { 'User-Agent': 'kirja' }, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    // Unknown numbers come as 404, with a body that says the same.
    if (response.status === 404) return {};
    if (!response.ok) throw new Error(`status ${response.status}`);
    return response.json();
  }
}
