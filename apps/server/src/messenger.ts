import type { Config } from './config';

const TIMEOUT_MS = 10_000;

/** Sends short texts to the service an admin chose. They never hold names or recipes. */
export interface Messenger {
  /** Shown in the app. The rest of the address can be a secret. */
  host: string;
  language: 'de' | 'en';
  send(text: string): Promise<void>;
}

/** Null without NOTIFY_URL. kirja.sh sends the same way when a backup fails. */
export function createMessenger(config: Config, request = fetch): Messenger | null {
  const { NOTIFY_URL: url, NOTIFY_SERVICE: service, NOTIFY_TOKEN: token } = config;
  if (!url) return null;
  const bodies = {
    ntfy: (text: string) => text,
    gotify: (text: string) => ({ title: 'Kirja', message: text, priority: 5 }),
    discord: (text: string) => ({ content: `Kirja: ${text}` }),
    slack: (text: string) => ({ text: `Kirja: ${text}` }),
  };
  return {
    host: new URL(url).host,
    language: config.NOTIFY_LANGUAGE,
    async send(text) {
      const body = bodies[service](text);
      const response = await request(url, {
        method: 'POST',
        headers: {
          ...(typeof body === 'string'
            ? { 'Content-Type': 'text/plain; charset=utf-8', Title: 'Kirja' }
            : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
        // The token must not follow to another server.
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Answered with ${response.status}`);
    },
  };
}
