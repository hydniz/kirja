import { Image } from 'expo-image';

/** Photos of the server that were shown before. */
export async function clearImageCache(): Promise<void> {
  await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]);
}
