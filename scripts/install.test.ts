import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { api } from '@kirja/contracts';
import { sql } from 'drizzle-orm';
import { expect, test } from 'vitest';
import { createTestServer } from '../apps/server/test/support';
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
  // Knows an account and 132 recipes. $BROKEN names a step that fails.
  program(
    'podman',
    `case "$*" in *"\${BROKEN:-nothing}"*) exit 1 ;; esac
case "$*" in
  *count*) echo 132 ;;
  *email=mia@example.com*) cat >> "$SQL"; echo found ;;
  *psql*) cat >> "$SQL" ;;
  *pg_dump*) echo data ;;
  *tar*) tar -C "$PHOTOS" -cf - . ;;
esac`,
  );
  const photos = path.join(folder, 'photos');
  mkdirSync(photos);
  writeFileSync(path.join(photos, 'soup.jpg'), 'soup');
  const sql = path.join(folder, 'sql.txt');
  const env = { PATH: `${bin}:/usr/bin:/bin`, TABLE: table, SQL: sql, PHOTOS: photos, LANG: 'C' };
  return {
    folder,
    program,
    env: { ...env, WSL_DISTRO_NAME: 'Ubuntu' },
    table: () => readFileSync(table, 'utf8'),
    sql: () => readFileSync(sql, 'utf8'),
    run: (...command: string[]) =>
      execFileSync('./kirja.sh', command, { cwd: folder, env, encoding: 'utf8' }),
    runWith: (more: Record<string, string>, ...command: string[]) =>
      execFileSync('./kirja.sh', command, {
        cwd: folder,
        env: { ...env, ...more },
        encoding: 'utf8',
        stdio: 'pipe',
      }),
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

test('a nightly backup is restored as a test and copied to a second place', () => {
  const kirja = sandbox();
  const disk = path.join(path.dirname(kirja.folder), 'other disk');
  expect(kirja.run('copy', disk)).toContain('no backup every night yet');
  kirja.run('nightly');
  const [made] = readdirSync(path.join(kirja.folder, 'backups/nightly'));
  expect(readdirSync(path.join(disk, made!)).sort()).toEqual(['env', 'kirja.dump', 'media.tar']);
  expect(kirja.sql()).toMatch(/"checkedAt":\d{13},"recipes":132,"photos":1/);
  expect(kirja.sql()).toMatch(/"copiedAt":\d{13}/);
  expect(kirja.sql()).toContain('"problem":null');
  expect(kirja.run('check', `backups/nightly/${made}`)).toContain('Recipes: 132');

  // Without the disk its folder is empty, and nothing may be written there.
  rmSync(path.join(disk, '.kirja-backups'));
  expect(() => kirja.runWith({}, 'nightly')).toThrow('second place');
  expect(kirja.sql()).toContain('"problem":"copy"');
  kirja.run('copy', 'off');
  kirja.run('nightly');
});

test('a second place on another machine gets the same files', () => {
  const kirja = sandbox();
  const home = path.join(kirja.folder, 'nas');
  mkdirSync(home);
  // Runs what it is told on this machine, the last argument is the command.
  kirja.program('ssh', `for last; do :; done; cd "${home}" && sh -c "$last"`);
  expect(() => kirja.runWith({}, 'copy', 'me@nas:some folder')).toThrow('simple characters');
  kirja.run('copy', 'me@nas:kirja');
  kirja.run('nightly');
  const [made] = readdirSync(path.join(kirja.folder, 'backups/nightly'));
  expect(readdirSync(path.join(home, 'kirja')).sort()).toEqual(['.kirja-backups', made]);
  expect(readFileSync(path.join(home, 'kirja', made!, 'media.tar'))).toEqual(
    readFileSync(path.join(kirja.folder, 'backups/nightly', made!, 'media.tar')),
  );
});

test.each([
  ['pg_dump', 'backup', 'The backup of the night failed.'],
  ['pg_restore', 'check', 'The backup of the night cannot be restored.'],
])('when %s fails, old backups stay and a message is sent', (step, problem, message) => {
  const kirja = sandbox();
  const log = path.join(kirja.folder, 'sent.txt');
  kirja.program('curl', `echo "$*" >> "${log}"; cat >> "${log}"`);
  appendFileSync(
    path.join(kirja.folder, '.env'),
    "NOTIFY_URL='https://ntfy.example.com/kirja'\nNOTIFY_TOKEN='secret'\nNOTIFY_LANGUAGE='en'\n",
  );
  const nightly = path.join(kirja.folder, 'backups/nightly');
  const old = Array.from({ length: 14 }, (_, day) => `2025-01-${10 + day}-030000`);
  for (const name of old) mkdirSync(path.join(nightly, name), { recursive: true });
  expect(() => kirja.runWith({ BROKEN: step }, 'nightly')).toThrow(message);
  expect(readdirSync(nightly)).toEqual(expect.arrayContaining(old));
  expect(readdirSync(nightly).some((name) => name.endsWith('.part'))).toBe(false);
  expect(kirja.sql()).toContain(`"problem":"${problem}"`);
  const [command, ...input] = readFileSync(log, 'utf8').split('\n');
  expect(command).toContain(`-d ${message} https://ntfy.example.com/kirja`);
  // Every user of the machine can read the list of processes.
  expect(command).not.toContain('secret');
  expect(input).toContain('Authorization: Bearer secret');
});

test('an admin who cannot sign in gets a link on the server', () => {
  const kirja = sandbox();
  appendFileSync(path.join(kirja.folder, '.env'), "PUBLIC_URL='https://kirja.example.com'\n");
  const [link] = kirja.run('password', 'mia@example.com').trim().split('\n').slice(-1);
  expect(link).toMatch(/^https:\/\/kirja\.example\.com\/password\/[A-Z2-9]{20}$/);
  expect(kirja.sql()).toContain(`sha256('${link!.slice(-20)}')`);
  expect(() => kirja.runWith({}, 'password', 'kim@example.com')).toThrow('No active account');
});

test('the database understands what the scripts write', async () => {
  const kirja = sandbox();
  const server = await createTestServer();
  const mia = await server.signUp('Mia');
  kirja.run('nightly');
  kirja.run('nightly');
  appendFileSync(path.join(kirja.folder, '.env'), "PUBLIC_URL='https://kirja.example.com'\n");
  const code = kirja.run('password', 'mia@example.com').trim().slice(-20);
  // psql puts variables in itself.
  const statements = kirja.sql().replaceAll(":'email'", `'${mia.email}'`);
  for (const statement of statements.split(/\n(?=INSERT)/)) {
    await server.db.execute(sql.raw(statement));
  }

  const { health } = await mia.call(api.adminServer);
  expect(health!.lastBackupAt).toBeGreaterThan(Date.now() - 60_000);
  expect(health!.nightly).toMatchObject({ problem: null, recipes: 132, photos: 1, copiedAt: null });
  expect(await mia.call(api.adminReport)).toMatchObject({ backups: 2, failedBackups: 0 });
  const body = { code, newPassword: 'another long password' };
  expect(await mia.call(api.redeemPasswordLink, { body })).toEqual({ email: mia.email });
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
  // The script names its real folder, on a Mac the one for temporary files is a link.
  const plain = path.join(realpathSync(path.dirname(kirja.folder)), 'my kirja');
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

test('the setup is answered with numbers, and a key never goes to another provider', () => {
  const kirja = sandbox();
  cpSync(path.join(root, 'setup.sh'), path.join(kirja.folder, 'setup.sh'));
  // No provider has a list here.
  kirja.program('curl', 'exit 7');
  const answer = (part: string, ...answers: string[]) => {
    const output = execFileSync('./setup.sh', [part, '--no-start'], {
      cwd: kirja.folder,
      env: kirja.env,
      input: `${answers.join('\n')}\n`,
      encoding: 'utf8',
    });
    const file = readFileSync(path.join(kirja.folder, '.env'), 'utf8');
    const values = Object.fromEntries(
      [...file.matchAll(/^((?:AI|NOTIFY)_\w+)='(.*)'$/gm)].map((line) => [line[1], line[2]]),
    );
    return { output, values };
  };

  // Scaleway, after two answers that are no choice.
  const first = answer('ai', 'openai', '9', '4', '5', 'first-key', '');
  expect(first.output).toContain('A number from 1 to 4.');
  expect(first.values).toMatchObject({
    AI_PROVIDER: 'openai-compatible',
    AI_BASE_URL: 'https://api.scaleway.ai/v1',
    AI_API_KEY: 'first-key',
    AI_MODEL: 'mistral-medium-3.5-128b',
  });
  // Enter keeps everything.
  expect(answer('ai', '', '', '', '').values).toEqual(first.values);

  expect(
    answer('ai', '', '8', 'llm.example.com', 'http://llm.example.com/v1', '', 'one').values,
  ).toMatchObject({ AI_BASE_URL: 'http://llm.example.com/v1', AI_API_KEY: '', AI_MODEL: 'one' });
  // A key that is needed is asked for until it is there.
  expect(answer('ai', '3', '', 'second-key', 'two').values).toMatchObject({
    AI_PROVIDER: 'openai',
    AI_BASE_URL: '',
    AI_API_KEY: 'second-key',
    AI_MODEL: 'two',
  });
  // Ollama needs no key.
  expect(answer('ai', '4', '1', 'three').values).toMatchObject({
    AI_BASE_URL: expect.stringMatching(/^http:\/\/[\w.]+:11434\/v1$/),
    AI_API_KEY: '',
    AI_MODEL: 'three',
  });
  expect(answer('ai', '1').values).toMatchObject({ AI_PROVIDER: 'none', AI_BASE_URL: '' });

  const messages = answer('messages', '4', 'https://discord.example.com/hook').values;
  expect(messages).toMatchObject({
    NOTIFY_SERVICE: 'discord',
    NOTIFY_URL: 'https://discord.example.com/hook',
  });
  expect(answer('messages', '1').values).toMatchObject({ NOTIFY_URL: '' });
}, 20_000);

test('the setup offers the models a provider has, and takes any other name', () => {
  const kirja = sandbox();
  cpSync(path.join(root, 'setup.sh'), path.join(kirja.folder, 'setup.sh'));
  const log = path.join(kirja.folder, 'asked.txt');
  const lists = path.join(kirja.folder, 'lists');
  mkdirSync(lists);
  // Answers with the list of the provider, but only to the right key.
  kirja.program(
    'curl',
    `for last; do :; done
headers=$(cat); echo "$*" >> "${log}"
case $last$headers in
  *openrouter*anthropic-version*) exit 7 ;;
esac
case $headers in *right-key*) ;; *) printf '{}\\n401'; exit ;; esac
case $last in
  https://api.anthropic.com/*) cat "${lists}/anthropic.json" ;;
  https://openrouter.ai/*) cat "${lists}/openrouter.json" ;;
esac
printf '\\n200'`,
  );
  const can = (supported: boolean) => ({
    capabilities: {
      batch: { supported: false },
      effort: { medium: { supported }, supported },
      image_input: { supported: true },
    },
  });
  writeFileSync(
    path.join(lists, 'anthropic.json'),
    JSON.stringify({
      data: [
        { id: 'claude-new', ...can(true) },
        { id: 'claude-old', ...can(false) },
      ],
    }),
  );
  const reads = (id: string, ...input: string[]) => ({
    id,
    description: 'Has "id": "no-model" in its text',
    architecture: { input_modalities: input, output_modalities: ['text'] },
  });
  const many = Array.from({ length: 25 }, (_, index) => reads(`some/model-${index + 1}`, 'image'));
  writeFileSync(
    path.join(lists, 'openrouter.json'),
    JSON.stringify(
      { data: [...many, reads('blind/words', 'text'), reads('good/Eyes', 'text', 'image')] },
      null,
      2,
    ),
  );
  const answer = (...answers: string[]) => {
    const output = execFileSync('./setup.sh', ['ai', '--no-start'], {
      cwd: kirja.folder,
      env: kirja.env,
      input: `${answers.join('\n')}\n`,
      encoding: 'utf8',
    });
    const file = readFileSync(path.join(kirja.folder, '.env'), 'utf8');
    return { output, model: /^AI_MODEL='(.*)'$/m.exec(file)?.[1] };
  };

  // A wrong key is noticed at once.
  const first = answer('2', 'wrong-key', 'yes', 'right-key', '1');
  expect(first.output).toContain('does not accept the key');
  expect(first.output).toContain(' 1  claude-new\n   0  Type');
  expect(first.model).toBe('claude-new');
  // The usual one stays open, so that a later version can bring a newer one.
  expect(answer('1').model).toBe('');
  expect(answer('2', 'right-key', '').model).toBe('');

  const search = answer('4', '2', 'right-key', '21', 'words', 'eyes', '1');
  expect(search.output).toContain('These are 20 of 26.');
  expect(search.output).toContain('This number is not in the list.');
  expect(search.output).toContain('No model in the list has this name.');
  expect(search.output).not.toContain('no-model');
  expect(search.model).toBe('good/Eyes');
  expect(answer('', '', '', '').model).toBe('good/Eyes');
  expect(answer('', '', '', 'some/model-7').model).toBe('some/model-7');
  expect(answer('', '', '', '0', 'my/own').model).toBe('my/own');
  // Every user of the machine can read the list of processes.
  expect(readFileSync(log, 'utf8')).not.toContain('right-key');
}, 20_000);

test('the script for Windows survives Windows PowerShell 5', () => {
  const script = read('install.ps1');
  // Without a mark at the beginning, other characters are read wrong.
  expect(script).toMatch(/^[\n\x20-\x7e]+$/);
  // Started through iex, exit closes the window with the message in it.
  expect(script.replace(/^\s*#.*$/gm, '')).not.toMatch(/\bexit\b/i);
});
