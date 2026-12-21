import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { root } from './lib';

/**
 * Creates collection/recipes/<slug>.yaml from a template. The empty texts make
 * pnpm collection:validate point at everything that still needs to be written.
 */
const [slug, language = 'de'] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
  console.error('usage: pnpm collection:new <lower-case-slug> [original language, default de]');
  process.exit(1);
}
const file = path.join(root, 'collection/recipes', `${slug}.yaml`);
if (existsSync(file)) {
  console.error(`${path.relative(root, file)} exists already`);
  process.exit(1);
}

const texts = (lang: string) => `  ${lang}:
    title: ''
    description: ''
    ingredients:
      flour: ''
      eggs: ''
    steps:
      mix: ''
      bake: ''
    timers:
      bake: ''`;
const languages = [...new Set([language, 'de', 'en'])];

writeFileSync(
  file,
  `# yaml-language-server: $schema=../schema/recipe.schema.json
# See collection/README.md. Run pnpm collection:validate until it has nothing left to say.
original_language: ${language}
origin: human # ai, human or ai_reviewed
authors:
  - name: ''
    # github: your-github-name
license: CC-BY-4.0
categories: [] # keys, for example [main, savory, german]
difficulty: easy # easy, medium or hard
servings: 4
times: { prep_min: 10, total_min: 40 }

ingredient_groups:
  - items:
      - { id: flour, amount: 200, unit: g }
      - { id: eggs, amount: 2 }

steps:
  - id: mix
    uses: [flour, eggs]
  - id: bake
    timers:
      - { id: bake, minutes: 25, kind: passive }
    temperature: { value: 180, unit: C, oven_mode: top_bottom }
    equipment: [oven]

texts:
${languages.map(texts).join('\n')}
`,
);
console.log(`created ${path.relative(root, file)}`);
