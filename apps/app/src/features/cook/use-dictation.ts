import { useCallback, useEffect, useRef, useState } from 'react';
import { readPreference, writePreference } from '@/lib/preferences';
import { listen, speechWay } from '@/lib/speech';
import type { SpeechProblem, SpeechWay } from '@/lib/speech-types';

const ALLOWED = 'speech:service';

type DictationState = 'off' | 'asking' | 'on';

/**
 * Speaking instead of typing. When the device cannot recognize speech itself, someone has to agree
 * once before a recording leaves it.
 */
export function useDictation(
  language: string,
  { onText, onDone }: { onText: (text: string) => void; onDone: (text: string) => void },
) {
  const [way, setWay] = useState<SpeechWay | null>(null);
  const [state, setState] = useState<DictationState>('off');
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const isOpen = useRef(true);

  useEffect(() => {
    let isCurrent = true;
    speechWay(language).then(
      (found) => isCurrent && setWay(found),
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [language]);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      stopRef.current?.();
    };
  }, []);

  const begin = useCallback(
    async (chosen: SpeechWay) => {
      let heard = '';
      setProblem(null);
      setState('on');
      const stop = await listen(language, chosen, {
        onText: (text) => {
          heard = text;
          if (isOpen.current) onText(text);
        },
        onEnd: (found) => {
          stopRef.current = null;
          if (!isOpen.current) return;
          setState('off');
          if (heard.trim()) return onDone(heard.trim());
          setProblem(found ?? 'nothing');
          // The language is missing on the device after all. The next try may ask for the service.
          if (chosen === 'device' && found === 'failed') setWay('service');
        },
      }).catch(() => {
        if (isOpen.current) {
          setState('off');
          setProblem('failed');
        }
        return null;
      });
      // Closed while the system was asking for the microphone.
      if (!isOpen.current) stop?.();
      else stopRef.current = stop;
    },
    [language, onText, onDone],
  );

  return {
    isAvailable: way !== null,
    state,
    problem,
    start() {
      if (!way) return;
      if (way === 'service' && readPreference(ALLOWED) !== '1') setState('asking');
      else void begin(way);
    },
    allow() {
      writePreference(ALLOWED, '1');
      void begin('service');
    },
    stop() {
      if (state === 'asking') setState('off');
      else stopRef.current?.();
    },
  };
}
