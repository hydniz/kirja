const DAY = 24 * 60 * 60 * 1000;
/** A nightly backup may fail once before anyone is bothered. */
const BACKUP_DAYS = 3;
const LITTLE_SPACE = 2 * 1024 ** 3;

export type BackupState = 'none' | 'old' | 'fine';

export function backupState(lastBackupAt: number | null, now = Date.now()): BackupState {
  if (lastBackupAt === null) return 'none';
  return now - lastBackupAt > BACKUP_DAYS * DAY ? 'old' : 'fine';
}

/** Uploads and the database stop working on a full disk. */
export const isDiskFull = (freeBytes: number | null) =>
  freeBytes !== null && freeBytes < LITTLE_SPACE;
