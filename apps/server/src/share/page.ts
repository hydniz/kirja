import {
  formatAmount,
  formatDuration,
  formatNumber,
  textLanguage,
  timeSplit,
  type TextLanguage,
} from '@kirja/core';
import { html, raw } from 'hono/html';
import type { WebFonts } from './fonts';
import type { SharedRecipe } from './load';

const texts = {
  de: {
    ingredients: 'Zutaten',
    steps: 'Zubereitung',
    notes: 'Notizen',
    source: 'Quelle',
    optional: 'optional',
    work: 'Arbeit',
    wait: 'Warten',
    serving: 'Portion',
    servings: 'Portionen',
    language: 'Sprache',
    ai: 'KI',
    photo: 'Foto',
    gone: 'Diesen Link gibt es nicht mehr.',
  },
  en: {
    ingredients: 'Ingredients',
    steps: 'Method',
    notes: 'Notes',
    source: 'Source',
    optional: 'optional',
    work: 'Hands-on',
    wait: 'Waiting',
    serving: 'serving',
    servings: 'servings',
    language: 'Language',
    ai: 'AI',
    photo: 'Photo',
    gone: 'This link no longer exists.',
  },
} satisfies Record<TextLanguage, Record<string, string>>;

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
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.5 Atkinson, system-ui, sans-serif; overflow-wrap: break-word; }
main { max-width: 720px; margin: 0 auto; padding: 24px 20px 64px; }
h1, h2 { font-family: Newsreader, Georgia, serif; font-weight: 500; line-height: 1.15; }
h1 { font-size: 36px; margin: 0 0 8px; }
h2 { font-size: 24px; margin: 36px 0 8px; }
h3 { font-size: 17px; margin: 20px 0 4px; }
p { margin: 0 0 12px; }
.text { white-space: pre-line; }
a { color: var(--accent); }
img { display: block; width: 100%; height: auto; border-radius: 12px; }
.cover { max-height: 460px; object-fit: cover; margin-bottom: 24px; }
.quiet { color: var(--muted); }
.chip { display: inline-block; padding: 1px 8px; border-radius: 6px; background: var(--chip); font-size: 14px; }
nav { display: flex; flex-wrap: wrap; gap: 8px 16px; margin-bottom: 16px; }
nav a, nav span { padding: 10px 0; }
table { width: 100%; border-collapse: collapse; }
td { padding: 10px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
td:first-child { width: 108px; padding-right: 12px; font-variant-numeric: tabular-nums; }
ol { margin: 0; padding-left: 28px; }
li { margin-bottom: 16px; padding-left: 4px; white-space: pre-line; }
li::marker { color: var(--accent); }
.gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; margin-top: 36px; }
figure { margin: 0; }
figcaption { color: var(--muted); font-size: 14px; }
@media print { nav, .gallery { display: none; } }
`;

export const fontFace = (family: string, weight: number, address: string | undefined) =>
  address
    ? `@font-face { font-family: ${family}; font-weight: ${weight}; font-display: swap; src: url("${address}"); }`
    : '';

function frame(
  {
    language,
    title,
    fonts,
    head,
  }: { language: string; title: string; fonts: WebFonts; head?: unknown },
  body: unknown,
) {
  return html`<!doctype html>
    <html lang="${language}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>${title}</title>
        ${head ?? ''}
        <style>
          ${raw(css(fonts))}
        </style>
      </head>
      <body>
        <main>${body}</main>
      </body>
    </html>`;
}

export function gonePage(preferred: readonly string[], fonts: WebFonts) {
  const language = textLanguage(preferred[0] ?? 'en');
  return frame({ language, title: 'Kirja', fonts }, html`<h1>${texts[language].gone}</h1>`);
}

const languageName = (code: string) =>
  new Intl.DisplayNames([code], { type: 'language', fallback: 'code' }).of(code) ?? code;

export function recipePage(recipe: SharedRecipe, address: string, fonts: WebFonts) {
  const { content, photos, source, languages } = recipe;
  const { language } = content;
  const t = texts[textLanguage(language)];
  const { total, work, wait } = timeSplit(content);
  const minutes = (value: number) => formatDuration(value * 60, language);
  const amount = formatNumber(content.servings, language, true);
  const facts = [
    `${amount} ${content.yieldText || (content.servings === 1 ? t.serving : t.servings)}`,
    total === null ? null : minutes(total),
    work === null || wait === null ? null : `${t.work} ${minutes(work)}`,
    work === null || wait === null ? null : `${t.wait} ${minutes(wait)}`,
  ].filter((fact) => fact !== null);
  const path = new URL(address).pathname;
  const photo = (id: string, size: 960 | 1920) => `${path}/photo/${id}/${size}`;
  const [cover, ...gallery] = photos;
  const coverAddress = cover && new URL(photo(cover.id, 960), address).href;

  return frame(
    {
      language,
      title: content.title,
      fonts,
      head: html`
        <meta name="description" content="${content.description || facts.join(', ')}" />
        <meta property="og:type" content="article" />
        <meta property="og:title" content="${content.title}" />
        <meta property="og:description" content="${content.description || facts.join(', ')}" />
        <meta property="og:url" content="${address}" />
        ${coverAddress ? html`<meta property="og:image" content="${coverAddress}" />` : ''}
        <script type="application/ld+json">
          ${raw(jsonLd(recipe, coverAddress))}
        </script>
      `,
    },
    html`
      ${
        languages.length > 1
          ? html`<nav aria-label="${t.language}">
              ${languages.map((code) =>
                code === language
                  ? html`<span lang="${code}" aria-current="true">${languageName(code)}</span>`
                  : html`<a
                      href="?lang=${encodeURIComponent(code)}"
                      lang="${code}"
                      hreflang="${code}"
                      >${languageName(code)}</a
                    >`,
              )}
            </nav>`
          : ''
      }
      ${
        cover
          ? html`<img
              class="cover"
              src="${photo(cover.id, 960)}"
              srcset="${photo(cover.id, 960)} 960w, ${photo(cover.id, 1920)} 1920w"
              sizes="(max-width: 720px) 100vw, 720px"
              width="${cover.width}"
              height="${cover.height}"
              alt="${cover.caption ?? ''}"
            />`
          : ''
      }
      <h1>${content.title}</h1>
      ${recipe.variantName ? html`<p>${recipe.variantName}</p>` : ''}
      <p class="quiet">
        ${facts.join(', ')} ${recipe.isAi ? html`<span class="chip">${t.ai}</span>` : ''}
      </p>
      ${content.description ? html`<p class="text">${content.description}</p>` : ''}
      <h2>${t.ingredients}</h2>
      ${content.ingredientGroups.map(
        (group) => html`
          ${group.name ? html`<h3>${group.name}</h3>` : ''}
          <table>
            <tbody>
              ${group.items.map((line) => {
                const details = [line.preparation, line.note].filter(Boolean).join(', ');
                const after = `${details ? `, ${details}` : ''}${line.optional ? ` (${t.optional})` : ''}`;
                return html`<tr>
                  <td>${amountText(line, language)}</td>
                  <td>${line.displayName}<span class="quiet">${after}</span></td>
                </tr>`;
              })}
            </tbody>
          </table>
        `,
      )}
      <h2>${t.steps}</h2>
      <ol>
        ${content.steps.map((step) => html`<li>${step.text}</li>`)}
      </ol>
      ${
        content.notes
          ? html`<h2>${t.notes}</h2>
              <p class="text">${content.notes}</p>`
          : ''
      }
      ${
        gallery.length > 0
          ? html`<div class="gallery">
              ${gallery.map(
                ({ id, caption, width, height }, index) =>
                  html`<figure>
                    <img
                      src="${photo(id, 960)}"
                      width="${width}"
                      height="${height}"
                      loading="lazy"
                      alt="${caption ?? `${t.photo} ${index + 2}`}"
                    />
                    ${caption ? html`<figcaption>${caption}</figcaption>` : ''}
                  </figure>`,
              )}
            </div>`
          : ''
      }
      ${
        source.url || source.attribution
          ? html`<h2>${t.source}</h2>
              <p class="quiet">
                ${source.attribution ?? ''}
                ${
                  source.url
                    ? html`<a href="${source.url}" rel="noopener noreferrer nofollow"
                        >${new URL(source.url).hostname}</a
                      >`
                    : ''
                }
              </p>`
          : ''
      }
    `,
  );
}

type Line = SharedRecipe['content']['ingredientGroups'][number]['items'][number];

const amountText = ({ quantity, unit }: Line, language: string) =>
  quantity === null ? '' : formatAmount({ quantity, unit }, language);

/** So that recipe apps, another Kirja included, can import the page. */
function jsonLd({ content, source }: SharedRecipe, image: string | undefined): string {
  const { total } = timeSplit(content);
  const { language } = content;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: content.title,
    description: content.description || undefined,
    inLanguage: language,
    image: image ? [image] : undefined,
    recipeYield: `${content.servings} ${content.yieldText ?? ''}`.trim(),
    totalTime: total === null ? undefined : `PT${Math.round(total)}M`,
    author: source.attribution ? { '@type': 'Person', name: source.attribution } : undefined,
    recipeIngredient: content.ingredientGroups.flatMap((group) =>
      group.items.map((line) => {
        const name = [line.displayName, line.preparation].filter(Boolean).join(', ');
        return [amountText(line, language), name].filter(Boolean).join(' ');
      }),
    ),
    recipeInstructions: content.steps.map((step) => ({ '@type': 'HowToStep', text: step.text })),
  };
  // Inside a script element only "<" could end it early.
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}
