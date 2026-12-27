export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Browsers load their voices late and tell when they are there. */
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const known = speechSynthesis.getVoices();
  if (known.length > 0) return Promise.resolve(known);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener('voiceschanged', done);
      resolve(speechSynthesis.getVoices());
    };
    const timer = setTimeout(done, 1000);
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

let latest = 0;

/**
 * Reads a text with a voice of the device. False when it has none for the language. Voices that
 * run on a server of the browser's maker are left out, they would send the recipe there.
 */
export async function speak(text: string, language: string, onEnd: () => void): Promise<boolean> {
  const id = ++latest;
  speechSynthesis.cancel();
  const code = language.split('-')[0];
  const voice = (await loadVoices())
    .filter((item) => item.localService && item.lang.split(/[-_]/)[0] === code)
    .sort((a, b) => Number(b.default) - Number(a.default))[0];
  if (!voice) return false;
  // Something newer was asked for while the voices were loading.
  if (id !== latest) return true;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.95;
  const end = () => {
    if (id === latest) onEnd();
  };
  utterance.onend = end;
  utterance.onerror = end;
  speechSynthesis.speak(utterance);
  return true;
}

export function stopSpeaking() {
  latest += 1;
  if (canSpeak) speechSynthesis.cancel();
}
