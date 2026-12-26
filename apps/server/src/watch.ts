import { backupState, isDiskFull } from '@kirja/core';
import { eq, min } from 'drizzle-orm';
import { aiWarnings } from './ai/usage';
import type { Config } from './config';
import type { Db } from './db/database';
import { serverSettings, users } from './db/schema';
import { logEvent } from './log';
import type { MediaStorage } from './media/storage';
import type { Messenger } from './messenger';
import { isAiBroken } from './problems';
import { countProblems, describeMonth, lastFullMonth, noteFreeSpace } from './report';
import { changeServerSettings } from './server-settings';

type Alarm = 'space' | 'backup' | 'ai' | 'ai_limit_server' | 'ai_limit_person';

const texts: Record<Alarm, { de: string; en: string }> = {
  space: {
    de: 'Der Speicherplatz auf dem Server wird knapp.',
    en: 'The server is running out of space.',
  },
  backup: {
    de: 'Seit mehr als drei Tagen gab es kein Backup.',
    en: 'There was no backup for more than three days.',
  },
  ai: {
    de: 'Die KI geht gerade nicht. Der Grund steht in der Serververwaltung.',
    en: 'AI does not work at the moment. The server administration says why.',
  },
  ai_limit_server: {
    de: 'Mehr als 80 Prozent des KI-Limits für den ganzen Server sind verbraucht.',
    en: 'More than 80 percent of the AI limit for the whole server are used up.',
  },
  ai_limit_person: {
    de: 'Jemand hat mehr als 80 Prozent des eigenen KI-Limits verbraucht.',
    en: 'Someone used up more than 80 percent of their AI limit.',
  },
};

export const testText = {
  de: 'Die Meldungen von Kirja kommen hier an.',
  en: 'Messages from Kirja arrive here.',
};

interface Watched {
  db: Db;
  config: Config;
  storage: MediaStorage;
  messenger: Messenger | null;
}

async function openAlarms({ db }: Watched, freeBytes: number | null, now: number) {
  const [[settings], [first], limits] = await Promise.all([
    db.select({ at: serverSettings.lastBackupAt }).from(serverSettings),
    db.select({ at: min(users.createdAt) }).from(users),
    aiWarnings(db, now),
  ]);
  // Until the first backup the time counts from the first account.
  const since = settings?.at ?? first?.at ?? now;
  const isOpen: Record<Alarm, boolean> = {
    space: isDiskFull(freeBytes),
    backup: backupState(since, now) === 'old',
    ai: isAiBroken(),
    ai_limit_server: limits.server !== null,
    ai_limit_person: limits.people.length > 0,
  };
  return (Object.keys(isOpen) as Alarm[]).filter((alarm) => isOpen[alarm]);
}

async function monthText(db: Db, config: Config, month: string, language: 'de' | 'en') {
  const report = await describeMonth(db, config, month);
  const isGerman = language === 'de';
  const number = (value: number, options?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(language, options).format(value);
  const name = new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
  const problems = report.problems.reduce((sum, { count }) => sum + count, 0);
  const { ai, freeBytes } = report;
  const parts = [
    isGerman
      ? `Backups: ${report.backups}, fehlgeschlagen: ${report.failedBackups}`
      : `Backups: ${report.backups}, failed: ${report.failedBackups}`,
    isGerman ? `Fehler: ${problems}` : `errors: ${problems}`,
  ];
  if (freeBytes !== null) {
    const free = `${number(freeBytes / 1024 ** 3, { maximumFractionDigits: 0 })} GB`;
    parts.push(isGerman ? `frei: ${free}` : `free: ${free}`);
  }
  if (ai && ai.cost !== null) {
    const cost = number(ai.cost, { style: 'currency', currency: ai.currency });
    parts.push(isGerman ? `KI: etwa ${cost}` : `AI: about ${cost}`);
  }
  return isGerman
    ? `Bericht für ${name}. ${parts.join(', ')}.`
    : `Report for ${name}. ${parts.join(', ')}.`;
}

/**
 * Looks once whether something needs an admin, and tells it once. It is told again only after it
 * was fine in between. What could not be sent is tried again the next time.
 */
export async function watchServer(watched: Watched, now = Date.now()): Promise<void> {
  const { db, config, storage, messenger } = watched;
  const space = await storage.space();
  await countProblems(db, now);
  if (space) await noteFreeSpace(db, space.freeBytes, now);
  if (!messenger) return;

  const [settings] = await db.select().from(serverSettings).where(eq(serverSettings.id, 1));
  const before = settings?.told ?? { alarms: [], month: null };
  const open = await openAlarms(watched, space?.freeBytes ?? null, now);
  const alarms = open.filter((alarm) => before.alarms.includes(alarm));
  let { month } = before;
  try {
    for (const alarm of open.filter((other) => !alarms.includes(other))) {
      await messenger.send(texts[alarm][messenger.language]);
      alarms.push(alarm);
    }
    const last = await lastFullMonth(db, now);
    if (last !== null && last !== month) {
      await messenger.send(await monthText(db, config, last, messenger.language));
      month = last;
    }
  } catch {
    logEvent('message_not_sent');
  }
  await changeServerSettings(db, { told: { alarms, month } });
}
