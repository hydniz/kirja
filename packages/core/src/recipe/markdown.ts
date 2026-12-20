import { textLanguage } from '../text';
import { totalMinutes, type RecipeContent } from './content';
import { formatDuration } from './detect';
import { formatNumber } from './numbers';
import { ingredientToText } from './parse-ingredient';

const labels = {
  de: {
    servings: 'Portionen',
    time: 'Zeit',
    ingredients: 'Zutaten',
    steps: 'Zubereitung',
    notes: 'Notizen',
    source: 'Quelle',
  },
  en: {
    servings: 'Servings',
    time: 'Time',
    ingredients: 'Ingredients',
    steps: 'Method',
    notes: 'Notes',
    source: 'Source',
  },
};

/** Characters that would turn into formatting. */
const escape = (text: string) => text.replace(/([\\`*_[\]<>#|])/g, '\\$1');

export function recipeToMarkdown(
  content: RecipeContent,
  source: { url: string | null; attribution: string | null },
): string {
  const { language } = content;
  const label = labels[textLanguage(language)];
  const minutes = totalMinutes(content.times);
  const servings = formatNumber(content.servings, language, true);
  const origin = [source.attribution && escape(source.attribution), source.url && `<${source.url}>`]
    .filter(Boolean)
    .join(', ');
  const blocks = [
    `# ${escape(content.title)}`,
    escape(content.description),
    [
      content.yieldText
        ? `${servings} ${escape(content.yieldText)}`
        : `${label.servings}: ${servings}`,
      ...(minutes === null ? [] : [`${label.time}: ${formatDuration(minutes * 60, language)}`]),
    ].join('  \n'),
    `## ${label.ingredients}`,
    ...content.ingredientGroups.flatMap(({ name, items }) => [
      name ? `### ${escape(name)}` : '',
      items.map((item) => `- ${escape(ingredientToText(item, language))}`).join('\n'),
    ]),
    `## ${label.steps}`,
    content.steps
      .map((step, index) => `${index + 1}. ${escape(step.text).replace(/\n/g, '\n   ')}`)
      .join('\n'),
    ...(content.notes ? [`## ${label.notes}`, escape(content.notes)] : []),
    origin ? `${label.source}: ${origin}` : '',
  ];
  return `${blocks.filter(Boolean).join('\n\n')}\n`;
}

/** For messengers: the recipe without any formatting. */
export function recipeToText(content: RecipeContent): string {
  const { language } = content;
  const label = labels[textLanguage(language)];
  const blocks = [
    content.title,
    content.yieldText
      ? `${formatNumber(content.servings, language, true)} ${content.yieldText}`
      : `${label.servings}: ${formatNumber(content.servings, language, true)}`,
    label.ingredients,
    ...content.ingredientGroups.map(({ name, items }) =>
      [
        ...(name ? [`${name}:`] : []),
        ...items.map((item) => ingredientToText(item, language)),
      ].join('\n'),
    ),
    label.steps,
    ...content.steps.map((step, index) => `${index + 1}. ${step.text}`),
    content.notes,
  ];
  return blocks.filter(Boolean).join('\n\n');
}
