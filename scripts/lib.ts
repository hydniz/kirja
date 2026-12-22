import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const locales = ['en', 'de'] as const;

export type Messages = { [key: string]: string | Messages };

export function readLocale(locale: (typeof locales)[number]): Map<string, string> {
  const file = path.join(root, `apps/app/src/i18n/${locale}.json`);
  return flatten(JSON.parse(readFileSync(file, 'utf8')) as Messages);
}

export function flatten(messages: Messages, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value === 'string') result.set(prefix + key, value);
    else for (const [k, v] of flatten(value, `${prefix}${key}.`)) result.set(k, v);
  }
  return result;
}

export function listFiles(directory: string, pattern: RegExp, sourceOnly = true): string[] {
  return readdirSync(path.join(root, directory), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !sourceOnly || !/node_modules|\.expo|dist/.test(path.relative(root, file)));
}
