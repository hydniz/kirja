import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
