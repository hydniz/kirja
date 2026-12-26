import type { ServerHealth, ServerInfo } from '@kirja/contracts';
import { expect, test } from 'vitest';
import { backupState, serverHint } from '@/features/server/server-health';

const HOUR = 60 * 60 * 1000;
const GIGABYTE = 1024 ** 3;
const health: ServerHealth = {
  startedAt: 0,
  databaseBytes: 1,
  photos: 0,
  freeBytes: 50 * GIGABYTE,
  totalBytes: 100 * GIGABYTE,
  lastBackupAt: Date.now() - HOUR,
  problems: [],
};
const info = (changes: Partial<ServerHealth>) =>
  ({ update: null, health: { ...health, ...changes } }) as ServerInfo;

test('one missed night is no reason to worry', () => {
  expect(backupState({ ...health, lastBackupAt: null })).toBe('none');
  expect(backupState({ ...health, lastBackupAt: Date.now() - 49 * HOUR })).toBe('fine');
  expect(backupState({ ...health, lastBackupAt: Date.now() - 73 * HOUR })).toBe('old');
});

test('admins see the most urgent thing', () => {
  expect(serverHint(null)).toBeNull();
  expect(serverHint(info({}))).toBeNull();
  expect(serverHint(info({ lastBackupAt: null }))).toBe('backup');
  expect(serverHint(info({ lastBackupAt: null, freeBytes: GIGABYTE }))).toBe('space');
  // An older server says nothing about its health.
  expect(serverHint({ update: null } as ServerInfo)).toBeNull();
});
