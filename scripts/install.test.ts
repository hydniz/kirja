import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { root } from './lib';

const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const names = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].map((match) => match[1]!).sort();

const compose = read('docker-compose.yml');
const app = compose.slice(compose.indexOf('environment:'), compose.indexOf('volumes:'));
const passedByCompose = names(app, /^ {6}([A-Z_]+):/gm);

test('Podman passes the same settings to the server as compose', () => {
  expect(passedByCompose).toContain('AUTH_SECRET');
  expect(names(read('docker/podman/kirja.container'), /^PodmanArgs=--env=(\w+)$/gm)).toEqual(
    passedByCompose,
  );
});

test('every setting is explained in .env.example', () => {
  const documented = names(read('.env.example'), /^(?:# )?([A-Z_]+)=/gm);
  const used = names(compose, /\$\{([A-Z_]+)/g);
  expect(documented).toEqual(expect.arrayContaining([...passedByCompose, ...used]));
});

test('Podman and compose run the same images', () => {
  for (const unit of ['kirja-postgres', 'kirja-https']) {
    const [image] = names(read(`docker/podman/${unit}.container`), /^Image=(.+)$/gm);
    expect(compose).toContain(`image: ${image}\n`);
  }
});

test.each(['setup.sh', 'kirja.sh', 'install.sh', 'docker/common.sh'])('%s is valid sh', (file) => {
  execFileSync('sh', ['-n', path.join(root, file)]);
});

/** A copy of the scripts with a crontab and a Podman of its own, nothing outside is touched. */
function sandbox() {
  // Quotes and percent signs mean something to the shell and to cron.
  const folder = path.join(mkdtempSync(path.join(tmpdir(), 'kirja-')), "it's 100%");
  const bin = path.join(folder, 'bin');
  mkdirSync(path.join(folder, 'docker'), { recursive: true });
  mkdirSync(bin);
  cpSync(path.join(root, 'kirja.sh'), path.join(folder, 'kirja.sh'));
  cpSync(path.join(root, 'docker/common.sh'), path.join(folder, 'docker/common.sh'));
  writeFileSync(path.join(folder, '.env'), 'KIRJA_ENGINE=compose\n');
  const program = (name: string, text: string) =>
    writeFileSync(path.join(bin, name), `#!/bin/sh\n${text}\n`, { mode: 0o755 });
  const table = path.join(folder, 'crontab.txt');
  writeFileSync(table, '5 5 * * * other job\n');
  program(
    'crontab',
    'if [ "$1" = -l ]; then cat "$TABLE"; else new=$(cat); echo "$new" > "$TABLE"; fi',
  );
  program('podman', 'case "$*" in *psql*) cat >> "$SQL" ;; *pg_dump* | *tar*) echo data ;; esac');
  const sql = path.join(folder, 'sql.txt');
  const env = { PATH: `${bin}:/usr/bin:/bin`, TABLE: table, SQL: sql, LANG: 'C' };
  return {
    folder,
    table: () => readFileSync(table, 'utf8'),
    sql: () => readFileSync(sql, 'utf8'),
    run: (...command: string[]) =>
      execFileSync('./kirja.sh', command, { cwd: folder, env, encoding: 'utf8' }),
    shell: (command: string) => execFileSync('sh', ['-c', command], { cwd: '/', env }),
  };
}

test('a nightly backup is set up once and can be turned off', () => {
  const kirja = sandbox();
  kirja.run('schedule');
  kirja.run('schedule', 'elsewhere');
  const lines = kirja.table().trim().split('\n');
  expect(lines).toHaveLength(2);
  expect(lines[0]).toBe('5 5 * * * other job');

  // The way cron runs it: percent signs lose their backslash.
  const command = /^0 3 \* \* \* (.+)$/.exec(lines[1]!)![1]!;
  kirja.shell(command.replaceAll('\\%', '%'));
  expect(existsSync(path.join(kirja.folder, 'elsewhere/nightly'))).toBe(true);
  expect(kirja.sql()).toMatch(/last_backup_at\) VALUES \(1, \d{13}\)/);

  kirja.run('schedule', 'off');
  expect(kirja.table()).toBe('5 5 * * * other job\n');
});

test('only old backups of the night are deleted', () => {
  const kirja = sandbox();
  const day = (number: number) => `2025-01-${String(number).padStart(2, '0')}-030000`;
  for (let number = 1; number <= 16; number++) {
    mkdirSync(path.join(kirja.folder, 'backups/nightly', day(number)), { recursive: true });
  }
  const byHand = path.join(kirja.folder, 'backups', day(1));
  const other = path.join(kirja.folder, 'backups/nightly/keep-me');
  mkdirSync(byHand);
  mkdirSync(other);
  kirja.run('nightly');
  const isKept = (number: number) =>
    existsSync(path.join(kirja.folder, 'backups/nightly', day(number)));
  // The new one and the last thirteen.
  expect([3, 4, 16].map(isKept)).toEqual([false, true, true]);
  expect(existsSync(byHand)).toBe(true);
  expect(existsSync(other)).toBe(true);
});
