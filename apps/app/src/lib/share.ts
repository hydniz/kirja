import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { Share } from 'react-native';

/** Opens the share sheet. Returns whether the text was copied instead. */
export async function shareText(text: string): Promise<boolean> {
  await Share.share({ message: text });
  return false;
}

export const canSendText = () => true;

/** Hands a text to another app the person picks. */
export async function sendText(text: string): Promise<void> {
  await Share.share({ message: text });
}

/** Hands a text file to another app. */
export async function shareFile(name: string, text: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  await shareAsync(file.uri, { mimeType });
}
