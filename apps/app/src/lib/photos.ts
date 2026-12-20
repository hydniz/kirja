import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  type ImagePickerOptions,
} from 'expo-image-picker';

/** Most photos that can be added at once. */
export const MAX_PHOTOS = 20;
const options: ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, exif: false };

/** Lets a person choose photos. Returns their addresses, none when the choice was canceled. */
export async function choosePhotos(limit = MAX_PHOTOS): Promise<string[]> {
  const result = await launchImageLibraryAsync({
    ...options,
    allowsMultipleSelection: limit > 1,
    orderedSelection: true,
    selectionLimit: limit,
  });
  return (result.assets ?? []).slice(0, limit).map((asset) => asset.uri);
}

/** Null when the camera may not be used. */
export async function takePhoto(): Promise<string[] | null> {
  const { granted } = await requestCameraPermissionsAsync();
  if (!granted) return null;
  const result = await launchCameraAsync(options);
  return (result.assets ?? []).map((asset) => asset.uri);
}
