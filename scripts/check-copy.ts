import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { findBannedCharacter, isTooLongLabel } from './copy-rules';
import { listFiles, locales, readLocale, root } from './lib';

let failed = false;
function report(where: string, character: string) {
  failed = true;
  const code = character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0');
  console.error(`${where}: "${character}" (U+${code}) is not allowed`);
}

for (const locale of locales) {
  for (const [key, text] of readLocale(locale)) {
    const character = findBannedCharacter(text);
    if (character) report(`${locale}.json ${key}`, character);
    if (isTooLongLabel(key, text)) console.warn(`warning: ${locale}.json ${key} is long: ${text}`);
  }
}

// The specification lists the banned characters itself, generated files follow their sources.
const documents = [
  ...listFiles('docs', /\.md$/).filter((file) => !/SPEC\.md|\.generated\.md/.test(file)),
  ...['README.md', 'README.de.md', 'PROGRESS.md', 'SECURITY.md', 'CONTRIBUTING.md']
    .map((file) => path.join(root, file))
    .filter((file) => existsSync(file)),
  ...listFiles('collection', /\.md$/),
  ...listFiles('site', /\.(md|txt)$/).filter((file) => !file.includes('fonts')),
];
for (const file of documents) {
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      const character = findBannedCharacter(line, { allowExclamation: true });
      if (character) report(`${path.relative(root, file)}:${index + 1}`, character);
    });
}

// The website without its markup, but with texts such as alt and title.
for (const file of listFiles('site', /\.html$/)) {
  const text = readFileSync(file, 'utf8').replace(/<!doctype html>/i, '');
  text.split('\n').forEach((line, index) => {
    const character = findBannedCharacter(line);
    if (character) report(`${path.relative(root, file)}:${index + 1}`, character);
  });
}

// Recipe texts are app copy, without exclamation marks.
for (const file of listFiles('collection', /\.yaml$/)) {
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      const character = findBannedCharacter(line);
      if (character) report(`${path.relative(root, file)}:${index + 1}`, character);
    });
}

if (failed) process.exit(1);
console.log('copy ok');
