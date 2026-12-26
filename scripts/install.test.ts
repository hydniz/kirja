import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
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
    program,
    env: { ...env, WSL_DISTRO_NAME: 'Ubuntu' },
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

test('on Windows its own task scheduler makes the nightly backup', () => {
  const kirja = sandbox();
  const log = path.join(kirja.folder, 'tasks.txt');
  // Knows no task until one is registered, as Windows does.
  kirja.program(
    'powershell.exe',
    `for last; do :; done
script=$(echo "$last" | base64 -d | iconv -f UTF-16LE -t UTF-8)
echo "$script" >> "${log}"
case $script in *Get-ScheduledTask*) grep -q Register "${log}" ;; esac`,
  );
  // An apostrophe would end the text that PowerShell gets.
  expect(() =>
    execFileSync('./kirja.sh', ['schedule'], { cwd: kirja.folder, env: kirja.env }),
  ).toThrow('quotes');
  const plain = path.join(path.dirname(kirja.folder), 'my kirja');
  cpSync(kirja.folder, plain, { recursive: true });
  const run = (...command: string[]) =>
    execFileSync('./kirja.sh', command, { cwd: plain, env: kirja.env, encoding: 'utf8' });
  run('schedule');
  const tasks = readFileSync(log, 'utf8');
  expect(tasks).toContain(
    `-Argument '-d "Ubuntu" --exec "${plain}/kirja.sh" nightly "${plain}/backups"'`,
  );
  expect(tasks).toContain('-StartWhenAvailable');
  run('schedule', 'off');
  expect(readFileSync(log, 'utf8')).toContain('Unregister-ScheduledTask');
  expect(kirja.table()).toBe('5 5 * * * other job\n');
}, 20_000);

test.each([
  ['Darwin', 'brew', 'install --cask docker-desktop'],
  ['Linux', 'apt-get', 'install podman'],
])(
  'the setup on %s offers to install what is missing',
  (system, manager, expected) => {
    const kirja = sandbox();
    cpSync(path.join(root, 'setup.sh'), path.join(kirja.folder, 'setup.sh'));
    writeFileSync(path.join(kirja.folder, 'docker/Dockerfile'), '');
    cpSync(path.join(root, '.env.example'), path.join(kirja.folder, '.env'));
    // Only these, so that no Docker or Podman of this machine is found.
    const bin = path.join(kirja.folder, 'only');
    mkdirSync(bin);
    const tools =
      'sh sed awk grep tr od cat chmod tail head dirname date mkdir rm sleep iconv base64 git env';
    for (const tool of tools.split(' ')) {
      const [found] = execFileSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).split(
        '\n',
      );
      symlinkSync(found!, path.join(bin, tool));
    }
    const log = path.join(kirja.folder, 'installed.txt');
    const program = (name: string, text: string) =>
      writeFileSync(path.join(bin, name), `#!/bin/sh\n${text}\n`, { mode: 0o755 });
    program('uname', `echo ${system}`);
    program('id', 'case $1 in -un) echo kim ;; *) echo 1234567 ;; esac');
    program('sudo', '"$@"');
    program('curl', 'exit 0');
    // Installing makes the program appear.
    const engine = system === 'Darwin' ? 'docker' : 'podman';
    program('engine', 'exit 0');
    program(
      manager,
      `echo "$*" >> "${log}"; cat "${bin}/engine" > "${bin}/${engine}"; chmod +x "${bin}/${engine}"`,
    );
    // Everything else keeps its default.
    const output = execFileSync('./setup.sh', [], {
      cwd: kirja.folder,
      env: { PATH: bin, LANG: 'C' },
      input: '\n'.repeat(20),
      encoding: 'utf8',
    });
    expect(readFileSync(log, 'utf8').split('\n')[0]).toBe(expected);
    expect(output).toContain('Kirja is running: http://localhost:3000');
  },
  20_000,
);

test('the script for Windows survives Windows PowerShell 5', () => {
  const script = read('install.ps1');
  // Without a mark at the beginning, other characters are read wrong.
  expect(script).toMatch(/^[\n\x20-\x7e]+$/);
  // Started through iex, exit closes the window with the message in it.
  expect(script.replace(/^\s*#.*$/gm, '')).not.toMatch(/\bexit\b/i);
});
