import {
  speechLanguage,
  speechProblem,
  type SpeechEvents,
  type SpeechProblem,
  type SpeechWay,
} from './speech-types';

/** The part of the Web Speech API that is used here. TypeScript does not describe it. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  /** Only in browsers that can recognize speech on the device. */
  processLocally?: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
interface RecognitionClass {
  new (): Recognition;
  available?: (options: { langs: string[]; processLocally: boolean }) => Promise<string>;
}

function recognition(): RecognitionClass | null {
  // Browsers only open the microphone on secure pages.
  if (typeof window === 'undefined' || !window.isSecureContext) return null;
  const { SpeechRecognition, webkitSpeechRecognition } = window as typeof window & {
    SpeechRecognition?: RecognitionClass;
    webkitSpeechRecognition?: RecognitionClass;
  };
  return SpeechRecognition ?? webkitSpeechRecognition ?? null;
}

/** Speech recognition of the browser, on the device where it can. Null without any. */
export async function speechWay(language: string): Promise<SpeechWay | null> {
  const found = recognition();
  if (!found) return null;
  const options = { langs: [speechLanguage(language)], processLocally: true };
  const state = await found.available?.(options).catch(() => null);
  return state === 'available' ? 'device' : 'service';
}

/** Listens until there is a pause. Returns what ends it early. */
export async function listen(
  language: string,
  way: SpeechWay,
  { onText, onEnd }: SpeechEvents,
): Promise<() => void> {
  const found = recognition();
  if (!found) {
    onEnd('failed');
    return () => {};
  }
  let problem: SpeechProblem | null = null;
  const session = new found();
  session.lang = speechLanguage(language);
  session.interimResults = true;
  if (way === 'device') session.processLocally = true;
  session.onresult = ({ results }) =>
    onText(
      Array.from(results, (result) => result[0]?.transcript ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    );
  session.onerror = ({ error }) => {
    if (error !== 'aborted') problem = speechProblem(error);
  };
  session.onend = () => onEnd(problem);
  try {
    session.start();
  } catch {
    session.onend = null;
    onEnd('failed');
    return () => {};
  }
  return () => session.stop();
}
