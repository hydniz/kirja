import { Share } from 'react-native';

/** Opens the share sheet. Returns whether the text was copied instead. */
export async function shareText(text: string): Promise<boolean> {
  await Share.share({ message: text });
  return false;
}
