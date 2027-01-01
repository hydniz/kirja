import {
  answerFields,
  exampleCall,
  guide,
  guideIntro,
  parameterFields,
  permissionTexts,
  publicApi,
  publicSections,
  sectionTitles,
  type DocField,
  type GuideBlock,
  type PublicEndpoint,
} from '@kirja/contracts/public-api';
import { html, raw } from 'hono/html';
import type { WebFonts } from '../share/fonts';
import { fontFace } from '../share/page';
import { meaningText, typeText, unitPairs, words, type DocLanguage } from './docs-text';

// Colors as in apps/app/src/theme/tokens.ts.
const css = (fonts: WebFonts) => `
${fontFace('Newsreader', 500, fonts.heading)}
${fontFace('Atkinson', 400, fonts.text)}
${fontFace('Atkinson', 700, fonts.bold)}
:root { color-scheme: light dark; --bg: #F7F3EC; --ink: #1F1B16; --muted: #6B6258; --line: #E4DCCF; --accent: #B5462E; --chip: #EFE7DA; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #161311; --ink: #EFE8DE; --muted: #A39889; --line: #2E2823; --accent: #D9694F; --chip: #2A2420; }
}
* { box-sizing: border-box; }
html { scroll-padding-top: 24px; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 Atkinson, system-ui, sans-serif; overflow-wrap: break-word; }
.page { max-width: 1120px; margin: 0 auto; padding: 24px 20px 96px; }
main { min-width: 0; }
h1, h2, h3 { font-family: Newsreader, Georgia, serif; font-weight: 500; line-height: 1.2; }
h1 { font-size: 40px; margin: 0 0 12px; }
h2 { font-size: 28px; margin: 56px 0 12px; }
h3 { font-size: 22px; margin: 40px 0 8px; }
h4 { font-size: 16px; margin: 24px 0 4px; }
p, ul, ol { margin: 0 0 14px; max-width: 70ch; }
ul, ol { padding-left: 24px; }
li { margin-bottom: 6px; }
a { color: var(--accent); }
code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 14px; }
code { background: var(--chip); border-radius: 5px; padding: 1px 5px; }
pre { background: var(--chip); border-radius: 12px; padding: 16px; margin: 0 0 16px; overflow-x: auto; line-height: 1.5; }
pre code { padding: 0; }
.address { display: block; padding: 10px 14px; border-radius: 10px; margin-bottom: 12px; font-size: 15px; }
.table { overflow-x: auto; margin-bottom: 16px; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; vertical-align: top; padding: 9px 16px 9px 0; border-bottom: 1px solid var(--line); }
th { color: var(--muted); font-weight: 400; font-size: 14px; }
td:first-child { white-space: nowrap; }
.type { color: var(--muted); font-size: 14px; white-space: nowrap; }
.units { columns: 200px; list-style: none; padding: 0; max-width: none; }
.quiet { color: var(--muted); }
nav ul { list-style: none; padding: 0; margin: 0 0 20px; }
nav li { margin: 0; }
nav a { display: block; padding: 5px 0; color: var(--ink); text-decoration: none; }
nav a:hover { color: var(--accent); }
nav strong { display: block; margin-bottom: 4px; }
.languages { display: flex; gap: 16px; margin-bottom: 20px; }
.languages a, .languages span { padding: 8px 0; }
@media (min-width: 920px) {
  .page { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 56px; padding-top: 48px; }
  .side { position: sticky; top: 24px; align-self: start; max-height: calc(100vh - 48px); overflow-y: auto; font-size: 15px; }
}
@media (max-width: 640px) {
  td:first-child, .type { white-space: normal; }
  .fields tr { display: block; border-bottom: 1px solid var(--line); padding: 8px 0; }
  .fields td { display: block; border: 0; padding: 1px 0; }
  .fields thead { display: none; }
}
@media print { .side { display: none; } }
`;

/** Text with code in backticks and links to parts of the page. */
function inline(text: string, address: string) {
  return text
    .replaceAll('{base}', address)
    .split(/(`[^`]+`|\[[^\]]+\]\(#[\w-]+\))/)
    .map((part) => {
      if (part.startsWith('`')) return html`<code>${part.slice(1, -1)}</code>`;
      const [, label, target] = /^\[(.+)\]\((#.+)\)$/.exec(part) ?? [];
      return label ? html`<a href="${target}">${label}</a>` : part;
    });
}

export function docsPage(language: DocLanguage, address: string, fonts: WebFonts) {
  const w = words[language];
  const text = (value: string) => inline(value, address);
  const code = (value: string) =>
    html`<pre tabindex="0"><code>${value.replaceAll('{base}', address)}</code></pre>`;

  const table = (head: string[], rows: unknown[][], kind = '') => html`
    <div class="table ${kind}">
      <table>
        <thead>
          <tr>
            ${head.map((cell) => html`<th scope="col">${cell}</th>`)}
          </tr>
        </thead>
        <tbody>
          ${rows.map(
            (cells) =>
              html`<tr>
                ${cells.map((cell) => html`<td>${cell}</td>`)}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>
  `;
  const fieldTable = (fields: DocField[], place: 'parameter' | 'field') =>
    table(
      [w.name, w.type, w.meaning],
      fields.map((field) => [
        html`<code>${field.name}</code>`,
        html`<span class="type">${typeText(field, language)}</span>`,
        text(meaningText(field, language, place)),
      ]),
      'fields',
    );

  function block(part: GuideBlock) {
    switch (part.kind) {
      case 'text':
        return html`<p>${text(part.text[language])}</p>`;
      case 'list':
        return html`<ul>
          ${part.items.map((item) => html`<li>${text(item[language])}</li>`)}
        </ul>`;
      case 'steps':
        return html`<ol>
          ${part.items.map((item) => html`<li>${text(item[language])}</li>`)}
        </ol>`;
      case 'code':
        return code(part.code);
      case 'table':
        return table(
          part.head.map((cell) => cell[language]),
          part.rows.map((cells) =>
            cells.map((cell) => text(typeof cell === 'string' ? cell : cell[language])),
          ),
        );
      case 'permissions':
        return table(
          [w.permission, w.inApp, w.meaning],
          Object.entries(permissionTexts).map(([name, permission]) => [
            html`<code>${name}</code>`,
            permission.title[language],
            permission.text[language],
          ]),
        );
      case 'units':
        return html`<ul class="units">
          ${unitPairs(language).map(([unit, name]) => html`<li><code>${unit}</code> ${name}</li>`)}
        </ul>`;
    }
  }

  function reference([name, endpoint]: [string, PublicEndpoint]) {
    const parameters = [endpoint.params, endpoint.query].flatMap((schema) =>
      schema ? parameterFields(schema) : [],
    );
    return html`
      <section id="${name}">
        <h3>${endpoint.title[language]}</h3>
        <code class="address">GET ${endpoint.path}</code>
        <p>${text(endpoint.text[language])}</p>
        <p class="quiet">
          ${endpoint.permission ? text(`${w.needs} \`${endpoint.permission}\`.`) : w.anyKey}
        </p>
        ${
          parameters.length > 0
            ? html`<h4>${w.parameters}</h4>
                ${fieldTable(parameters, 'parameter')}`
            : ''
        }
        <h4>${w.example}</h4>
        ${code(exampleCall(endpoint))}
        ${
          endpoint.response
            ? html`<h4>${w.answer}</h4>
                ${code(JSON.stringify(endpoint.example, null, 2))}
                <h4>${w.fields}</h4>
                ${fieldTable(answerFields(endpoint), 'field')}`
            : html`<p>${w.picture}</p>`
        }
      </section>
    `;
  }

  const endpoints = Object.entries(publicApi) as [string, PublicEndpoint][];
  const inSection = publicSections.map((section) => ({
    section,
    title: sectionTitles[section][language],
    endpoints: endpoints.filter(([, endpoint]) => endpoint.section === section),
  }));

  return html`<!doctype html>
    <html lang="${language}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>${w.title}</title>
        <style>
          ${raw(css(fonts))}
        </style>
      </head>
      <body>
        <div class="page">
          <div class="side">
            <div class="languages">
              ${(['de', 'en'] as const).map((code) => {
                const name = code === 'de' ? 'Deutsch' : 'English';
                return code === language
                  ? html`<span lang="${code}" aria-current="true">${name}</span>`
                  : html`<a href="?lang=${code}" lang="${code}" hreflang="${code}">${name}</a>`;
              })}
            </div>
            <nav aria-label="${w.guide}">
              <strong>${w.guide}</strong>
              <ul>
                ${guide.map(
                  ({ id, title }) => html`<li><a href="#${id}">${title[language]}</a></li>`,
                )}
              </ul>
            </nav>
            <nav aria-label="${w.reference}">
              <strong>${w.reference}</strong>
              <ul>
                ${inSection.map(
                  ({ section, title }) => html`<li><a href="#section-${section}">${title}</a></li>`,
                )}
              </ul>
            </nav>
          </div>
          <main>
            <h1>${w.title}</h1>
            <p>${text(guideIntro[language])}</p>
            ${guide.map(
              ({ id, title, blocks }) => html`
                <section id="${id}">
                  <h2>${title[language]}</h2>
                  ${blocks.map(block)}
                </section>
              `,
            )}
            ${inSection.map(
              ({ section, title, endpoints }) => html`
                <h2 id="section-${section}">${title}</h2>
                ${endpoints.map(reference)}
              `,
            )}
          </main>
        </div>
      </body>
    </html>`;
}
