import {
  clearSharedPayloads,
  getResolvedSharedPayloadsAsync,
  getSharedPayloads,
} from 'expo-sharing';

/** What another app handed over. */
export interface Shared {
  text: string;
  /** Addresses of photos on this device. */
  photos: string[];
}

/** Reads what was shared with the app. The copies of photos last until `forgetShared`. */
export async function loadShared(): Promise<Shared> {
  const items = getSharedPayloads();
  const isPhoto = items.some((item) => item.shareType === 'image');
  // Resolving a link would load the web page on this device, only the server does that.
  const photos = isPhoto ? await getResolvedSharedPayloadsAsync() : [];
  return {
    text: items
      .filter(({ shareType }) => shareType === 'text' || shareType === 'url')
      .map(({ value }) => value)
      .join('\n'),
    photos: photos.flatMap((item) =>
      item.contentType === 'image' && item.contentUri ? [item.contentUri] : [],
    ),
  };
}

export async function forgetShared(): Promise<void> {
  clearSharedPayloads();
}
