import type { ServerHealth, ServerInfo } from '@kirja/contracts';

const DAY = 24 * 60 * 60 * 1000;
/** A nightly backup may fail once before anyone is bothered. */
const BACKUP_DAYS = 3;
const LITTLE_SPACE = 2 * 1024 ** 3;

export type BackupState = 'none' | 'old' | 'fine';

export function backupState({ lastBackupAt }: ServerHealth, now = Date.now()): BackupState {
  if (lastBackupAt === null) return 'none';
  return now - lastBackupAt > BACKUP_DAYS * DAY ? 'old' : 'fine';
}

/** Uploads and the database stop working on a full disk. */
export const isDiskFull = ({ freeBytes }: ServerHealth) =>
  freeBytes !== null && freeBytes < LITTLE_SPACE;

/** What an admin should look at next, shown in the settings. */
export function serverHint(info: ServerInfo | null): 'update' | 'space' | 'backup' | null {
  if (!info) return null;
  if (info.health && isDiskFull(info.health)) return 'space';
  if (info.health && backupState(info.health) !== 'fine') return 'backup';
  return info.update ? 'update' : null;
}
