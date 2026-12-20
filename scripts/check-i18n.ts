import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { listFiles, readLocale, root } from './lib';

const problems: string[] = [];

const en = readLocale('en');
const de = readLocale('de');
for (const key of en.keys()) if (!de.has(key)) problems.push(`de.json misses ${key}`);
for (const key of de.keys()) if (!en.has(key)) problems.push(`en.json misses ${key}`);
for (const [key, text] of en) {
  const other = de.get(key);
  if (other !== undefined && placeholders(text) !== placeholders(other)) {
    problems.push(`${key} uses different placeholders in en and de`);
  }
}

function placeholders(text: string): string {
  return (text.match(/\{\{\s*[\w.]+/g) ?? [])
    .map((m) => m.replace(/\W+/, ''))
    .sort()
    .join();
}

/** Props whose value a person reads or hears. */
const textProps = new Set([
  'accessibilityHint',
  'accessibilityLabel',
  'aria-label',
  'decreaseLabel',
  'error',
  'increaseLabel',
  'label',
  'placeholder',
  'text',
  'title',
  'value',
]);
const properNames = new Set(['Kirja']);
const isWords = (text: string) => /\p{L}{2,}/u.test(text) && !properNames.has(text.trim());

for (const file of [
  ...listFiles('apps/app/app', /\.tsx$/),
  ...listFiles('apps/app/src', /\.tsx$/),
]) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const visit = (node: ts.Node) => {
    let literal: string | undefined;
    if (ts.isJsxText(node)) literal = node.text;
    else if (ts.isJsxAttribute(node) && textProps.has(node.name.getText(source))) {
      const value = node.initializer;
      if (value && ts.isStringLiteral(value)) literal = value.text;
      if (value && ts.isJsxExpression(value) && value.expression) {
        if (ts.isStringLiteralLike(value.expression)) literal = value.expression.text;
      }
    }
    if (literal && isWords(literal)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      problems.push(
        `${path.relative(root, file)}:${line + 1} untranslated text: ${literal.trim()}`,
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('i18n ok');
