import { ExpoSpeechRecognitionModule as Speech } from 'expo-speech-recognition';
import { Platform } from 'react-native';
import {
  speechLanguage,
  speechProblem,
  type SpeechEvents,
  type SpeechProblem,
  type SpeechWay,
} from './speech-types';

/** Speech recognition of the phone, on the device where it has the language. Null without any. */
export async function speechWay(language: string): Promise<SpeechWay | null> {
  if (!Speech.isRecognitionAvailable()) return null;
  if (!Speech.supportsOnDeviceRecognition()) return 'service';
  // An iPhone lists every language as installed and tells when listening starts.
  if (Platform.OS === 'ios') return 'device';
  const wanted = speechLanguage(language).toLowerCase();
  const { installedLocales } = await Speech.getSupportedLocales({}).catch(() => ({
    installedLocales: [] as string[],
  }));
  const isInstalled = installedLocales.some(
    (locale) => locale.replace('_', '-').toLowerCase() === wanted,
  );
  return isInstalled ? 'device' : 'service';
}

/** Listens until there is a pause. Returns what ends it early. */
export async function listen(
  language: string,
  way: SpeechWay,
  { onText, onEnd }: SpeechEvents,
): Promise<() => void> {
  const { granted } = await Speech.requestPermissionsAsync();
  if (!granted) {
    onEnd('denied');
    return () => {};
  }
  let problem: SpeechProblem | null = null;
  const subscriptions = [
    Speech.addListener('result', ({ results }) => onText(results[0]?.transcript ?? '')),
    Speech.addListener('nomatch', () => (problem = 'nothing')),
    Speech.addListener('error', ({ error }) => {
      if (error !== 'aborted') problem = speechProblem(error);
    }),
    Speech.addListener('end', () => {
      for (const subscription of subscriptions) subscription.remove();
      onEnd(problem);
    }),
  ];
  Speech.start({
    lang: speechLanguage(language),
    interimResults: true,
    maxAlternatives: 1,
    requiresOnDeviceRecognition: way === 'device',
  });
  return () => Speech.stop();
}
