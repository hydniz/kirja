import * as Speech from 'expo-speech';

/** Reads a text with a voice of the device. False when it has none for the language. */
export async function speak(text: string, language: string, onEnd: () => void): Promise<boolean> {
  const code = language.split('-')[0];
  const voices = await Speech.getAvailableVoicesAsync().catch(() => []);
  // Some devices do not tell their voices, there it is worth a try.
  if (voices.length > 0 && !voices.some((voice) => voice.language.split(/[-_]/)[0] === code)) {
    return false;
  }
  await Speech.stop();
  Speech.speak(text, { language, rate: 0.95, onDone: onEnd, onError: onEnd });
  return true;
}

export const stopSpeaking = () => void Speech.stop();

/** Whether this device can read aloud at all. */
export const canSpeak = true;
