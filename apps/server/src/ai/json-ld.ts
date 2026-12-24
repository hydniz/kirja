import type { RecipeDraft } from '@kirja/contracts';

type Node = Record<string, unknown>;

/**
 * Most recipe sites describe their recipe as schema.org JSON-LD for search engines. Reading it
 * needs no AI and copies nothing the page does not offer for exactly this purpose.
 */
export function recipeFromJsonLd(html: string, fallbackLanguage: string): RecipeDraft | null {
  const recipe = findRecipe(html);
  if (!recipe) return null;
  const ingredients = strings(recipe.recipeIngredient ?? recipe.ingredients);
  const steps = instructions(recipe.recipeInstructions);
  const title = text(recipe.name);
  if (!title || ingredients.length === 0 || steps.length === 0) return null;

  const prep = minutes(recipe.prepTime);
  const cook = minutes(recipe.cookTime);
  const yields = strings(recipe.recipeYield);
  // "12 buns", "Serves 4" or "4-6 servings": the first number and what stands behind it.
  const [, servings, yieldWord = ''] =
    yields
      .map((entry) => /(\d+)(?:\s*(?:-|\u2013|to|bis)\s*\d+)?\s*(.*)/i.exec(entry))
      .find(Boolean) ?? [];
  const high = 'high' as const;
  return {
    language: text(recipe.inLanguage) || pageLanguage(html) || fallbackLanguage,
    title,
    description: text(recipe.description),
    servings: servings ? Number(servings) : null,
    yieldText: /^(portion|serving|person|people|personen)/i.test(yieldWord) ? '' : yieldWord,
    prepMin: prep,
    activeMin: null,
    passiveMin: null,
    totalMin: minutes(recipe.totalTime) ?? (prep !== null && cook !== null ? prep + cook : null),
    ingredientGroups: [{ name: '', lines: ingredients }],
    steps: steps.flatMap((group) => group.lines),
    notes: '',
    attribution: authorName(recipe.author),
    categories: [],
    confidence: { title: high, servings: high, times: high, ingredients: high, steps: high },
  };
}

function findRecipe(html: string): Node | null {
  const scripts = html.matchAll(
    /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const [, body] of scripts) {
    let data: unknown;
    try {
      data = JSON.parse((body ?? '').trim());
    } catch {
      continue;
    }
    const found = walk(data);
    if (found) return found;
  }
  return null;
}

function walk(value: unknown, depth = 0): Node | null {
  if (depth > 6 || value === null || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = walk(item, depth + 1);
      if (found) return found;
    }
    return null;
  }
  const node = value as Node;
  const type = node['@type'];
  if (type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))) return node;
  return walk(node['@graph'], depth + 1) ?? walk(node.mainEntity, depth + 1);
}

function instructions(value: unknown): { name: string; lines: string[] }[] {
  if (typeof value === 'string') {
    return [{ name: '', lines: splitLines(value) }];
  }
  if (!Array.isArray(value)) return [];
  const groups: { name: string; lines: string[] }[] = [{ name: '', lines: [] }];
  for (const item of value) {
    if (typeof item === 'string') {
      groups[0]!.lines.push(...splitLines(item));
    } else if (item && typeof item === 'object') {
      const node = item as Node;
      if (node['@type'] === 'HowToSection') {
        groups.push({
          name: text(node.name),
          lines: instructions(node.itemListElement).flatMap((group) => group.lines),
        });
      } else {
        const line = text(node.text) || text(node.name);
        if (line) groups[0]!.lines.push(line);
      }
    }
  }
  return groups.filter((group) => group.lines.length > 0);
}

function splitLines(value: string): string[] {
  return stripTags(decodeEntities(value))
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function strings(value: unknown): string[] {
  const list = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return list.map((item) => text(item)).filter(Boolean);
}

function text(value: unknown): string {
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'string') return '';
  return stripTags(decodeEntities(value)).replace(/\s+/g, ' ').trim();
}

function authorName(value: unknown): string {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first === 'string') return text(first);
  if (first && typeof first === 'object') return text((first as Node).name);
  return '';
}

/** ISO 8601 durations such as PT1H30M. */
export function minutes(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(value.trim());
  if (!match) return null;
  const [, days, hours, mins] = match;
  const total = Number(days ?? 0) * 1440 + Number(hours ?? 0) * 60 + Number(mins ?? 0);
  return total > 0 ? total : null;
}

function pageLanguage(html: string): string {
  return /<html[^>]*\slang=["']?([a-zA-Z-]+)/i.exec(html)?.[1]?.split('-')[0]?.toLowerCase() ?? '';
}

function stripTags(value: string): string {
  return value.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
}

const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code.startsWith('#')) {
      const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return point <= 0x10ffff ? String.fromCodePoint(point) : whole;
    }
    return entities[code.toLowerCase()] ?? whole;
  });
}

/** The readable text of a page for the AI, when it has no recipe data. */
export function pageText(html: string, limit = 30000): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|li|h\d|tr|br)>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, limit);
}
