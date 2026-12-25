/** `service` sends the recording to whoever makes the browser or the system. */
export type SpeechWay = 'device' | 'service';

export type SpeechProblem = 'denied' | 'nothing' | 'failed';

export interface SpeechEvents {
  /** What was understood so far, all of it every time. */
  onText: (text: string) => void;
  /** Called once, whatever ended it. */
  onEnd: (problem: SpeechProblem | null) => void;
}

/** The region matters to recognizers, not to people. */
export function speechLanguage(language: string): string {
  if (language.includes('-')) return language;
  return language === 'de' ? 'de-DE' : 'en-US';
}

export function speechProblem(code: string): SpeechProblem {
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'denied';
  return code === 'no-speech' || code === 'speech-timeout' ? 'nothing' : 'failed';
}
