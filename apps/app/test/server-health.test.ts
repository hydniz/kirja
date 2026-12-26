import type { ServerHealth, ServerInfo } from '@kirja/contracts';
import { expect, test } from 'vitest';
import { backupState } from '@kirja/core';
import { serverHint } from '@/features/server/server-health';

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
  expect(backupState(null)).toBe('none');
  expect(backupState(Date.now() - 49 * HOUR)).toBe('fine');
  expect(backupState(Date.now() - 73 * HOUR)).toBe('old');
});

test('admins see the most urgent thing', () => {
  expect(serverHint(null)).toBeNull();
  expect(serverHint(info({}))).toBeNull();
  expect(serverHint(info({ lastBackupAt: null }))).toBe('backup');
  expect(serverHint(info({ lastBackupAt: null, freeBytes: GIGABYTE }))).toBe('space');
  const nightly = { problem: 'copy', checkedAt: 1, recipes: 1, photos: 0, copiedAt: 1 } as const;
  expect(serverHint(info({ nightly }))).toBe('backup');
  expect(serverHint(info({ aiWarnings: { server: 0.8, people: [] } }))).toBe('aiLimit');
  expect(serverHint({ ...info({}), newReport: '2026-01' })).toBe('report');
  // An older server says nothing about its health.
  expect(serverHint({ update: null } as ServerInfo)).toBeNull();
});
