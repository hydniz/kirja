import { api } from '@kirja/contracts';
import { File } from 'expo-file-system';
import type { ApiClient } from '@/data/api-client';

/** Finds the barcode in a photo. The apps cannot see single pixels, so the server looks. */
export async function readBarcodePhoto(client: ApiClient, uri: string): Promise<string | null> {
  const photo = await new File(uri).base64();
  return (await client.call(api.readBarcode, { body: { photo } })).code;
}
