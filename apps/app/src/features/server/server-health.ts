import type { ServerInfo } from '@kirja/contracts';
import { backupState, isDiskFull } from '@kirja/core';

export type ServerHint = 'update' | 'space' | 'backup' | 'aiLimit' | 'report';

/** What an admin should look at next, shown in the settings. */
export function serverHint(info: ServerInfo | null): ServerHint | null {
  if (!info) return null;
  const { health } = info;
  if (health) {
    if (isDiskFull(health.freeBytes)) return 'space';
    if (backupState(health.lastBackupAt) !== 'fine' || health.nightly?.problem) return 'backup';
    const warnings = health.aiWarnings;
    if (warnings && (warnings.server !== null || warnings.people.length > 0)) return 'aiLimit';
  }
  if (info.update) return 'update';
  return info.newReport ? 'report' : null;
}
