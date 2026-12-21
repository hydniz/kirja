import type {
  DietTag,
  FileIngredient,
  FileStep,
  IngredientGroup,
  IngredientLine,
  Origin,
  Pan,
  RecipeFile,
  Step,
  StepTimer,
} from '@kirja/contracts';
import { baseIndex } from '../catalog/base-ingredients';
import { builtInCategories } from '../catalog/categories';
import { flagsOf } from '../catalog/match';
import type { RecipeContent } from '../recipe/content';
import { checkDiet } from '../recipe/diet';
import type { TranslatedTexts } from '../recipe/translation';

export const REQUIRED_LANGUAGES = ['de', 'en'] as const;
export const MAIN_VARIANT = 'main';

export interface FileProblem {
  /** Where in the file, for example "texts.en.steps.knead". */
  path: string;
  message: string;
}

export interface CollectionVariant {
  /** "main" for the recipe itself, otherwise the id of the variant in the file. */
  key: string;
  dietTags: DietTag[];
  excludedIngredients: string[];
  /** Texts in the original language. */
  content: RecipeContent;
  /** The other languages. */
  translations: Record<string, TranslatedTexts>;
  /** Name and description of the variant in every language, the original included. */
  names: Record<string, { name: string; description: string }>;
}

export interface CollectionRecipe {
  slug: string;
  originalLanguage: string;
  languages: string[];
  origin: Origin;
  aiModel: string | null;
  authors: { name: string; github: string | null }[];
  categoryKeys: string[];
  tags: string[];
  attribution: string | null;
  url: string | null;
  variants: CollectionVariant[];
}

const origins: Record<RecipeFile['origin'], Origin> = {
  ai: 'ai',
  human: 'community',
  ai_reviewed: 'ai_edited',
};

const categoryKeys = new Set(builtInCategories.map((category) => category.key));
const FIRST_VARIANT = 'Original';

/** Sensible oven settings. Anything outside is most likely a typo or the wrong unit. */
const temperatureLimits = { C: [30, 300], F: [85, 575] } as const;

type Texts = RecipeFile['texts'][string];
type IngredientText = Texts['ingredients'][string];

const textOf = (value: IngredientText) =>
  typeof value === 'string'
    ? { displayName: value, preparation: null, note: null }
    : { displayName: value.name, preparation: value.preparation ?? null, note: value.note ?? null };

/**
 * Turns a parsed recipe file into what the import writes, and lists everything that is wrong with
 * it. A recipe is only returned when there are no problems.
 */
export function readRecipeFile(
  file: RecipeFile,
  slug: string,
): { recipe: CollectionRecipe | null; problems: FileProblem[] } {
  const problems: FileProblem[] = [];
  const problem = (path: string, message: string) => problems.push({ path, message });

  const languages = Object.keys(file.texts);
  for (const language of new Set([...REQUIRED_LANGUAGES, file.original_language])) {
    if (!file.texts[language]) problem(`texts.${language}`, 'is missing');
  }
  for (const [index, key] of file.categories.entries()) {
    if (!categoryKeys.has(key)) problem(`categories.${index}`, `unknown category "${key}"`);
  }
  if (!builtInCategories.some((c) => c.facet === 'course' && file.categories.includes(c.key))) {
    problem('categories', 'needs a course, for example main or dessert');
  }

  const structure = checkStructure(file.ingredient_groups, file.steps, problem);
  for (const language of languages) {
    checkTexts(file, language, file.texts[language]!, structure, problem);
  }

  const main = buildVariant(file, null, problem);
  const variants = [main];
  const variantKeys = new Set<string>();
  for (const [index, variant] of (file.variants ?? []).entries()) {
    const at = `variants.${index}`;
    if (variant.id === MAIN_VARIANT || variantKeys.has(variant.id)) {
      problem(`${at}.id`, `"${variant.id}" is used twice`);
    }
    variantKeys.add(variant.id);
    variants.push(buildVariant(file, index, problem));
  }

  for (const [index, variant] of variants.entries()) {
    const at = index === 0 ? '' : `variants.${index - 1}.`;
    const lines = variant.content.ingredientGroups.flatMap((group) => group.items);
    const flagsFor = (line: IngredientLine) =>
      flagsOf(line.displayName, baseIndex.find(line.displayName)?.flags ?? []);
    // The catalog knows German and English names, so diets are checked in every language.
    const translated = Object.values(variant.translations).flatMap((texts) =>
      checkDiet(
        { dietTags: variant.dietTags, excludedIngredients: [] },
        lines.map((line) => ({ ...line, ...texts.ingredients[line.id] })),
        flagsFor,
      ),
    );
    const warnings = [...checkDiet(variant, lines, flagsFor), ...translated].filter(
      (warning, i, all) =>
        all.findIndex(
          (other) => other.lineId === warning.lineId && other.dietTag === warning.dietTag,
        ) === i,
    );
    for (const warning of warnings) {
      problem(
        `${at}diet_tags`,
        warning.dietTag
          ? `"${warning.name}" does not fit ${warning.dietTag}`
          : `"${warning.name}" is excluded`,
      );
    }
  }

  if (problems.length > 0) return { recipe: null, problems };
  const authorModel = file.authors
    .map((author) => /^AI \((.+)\)$/.exec(author.name)?.[1])
    .find(Boolean);
  return {
    problems,
    recipe: {
      slug,
      originalLanguage: file.original_language,
      languages: [
        file.original_language,
        ...languages.filter((language) => language !== file.original_language),
      ],
      origin: origins[file.origin],
      aiModel: file.origin === 'human' ? null : (authorModel ?? null),
      authors: file.authors.map(({ name, github }) => ({ name, github: github ?? null })),
      categoryKeys: [...new Set(file.categories)],
      tags: file.tags ?? [],
      attribution: file.source?.attribution ?? null,
      url: file.source?.url ?? null,
      variants,
    },
  };
}

interface Structure {
  ingredients: Set<string>;
  steps: Set<string>;
  timers: Set<string>;
  groups: Set<string>;
}

function checkStructure(
  groups: RecipeFile['ingredient_groups'],
  steps: readonly FileStep[],
  problem: (path: string, message: string) => void,
  at = '',
  known?: Structure,
): Structure {
  const structure: Structure = known ?? {
    ingredients: new Set(),
    steps: new Set(),
    timers: new Set(),
    groups: new Set(),
  };
  const unique = (set: Set<string>, id: string, path: string) => {
    if (set.has(id)) problem(path, `"${id}" is used twice`);
    set.add(id);
  };
  for (const [g, group] of groups.entries()) {
    if (group.id) unique(structure.groups, group.id, `${at}ingredient_groups.${g}.id`);
    for (const [i, item] of group.items.entries()) {
      unique(structure.ingredients, item.id, `${at}ingredient_groups.${g}.items.${i}.id`);
    }
  }
  const earlier = new Set<string>();
  for (const [s, step] of steps.entries()) {
    const path = `${at}steps.${s}`;
    unique(structure.steps, step.id, `${path}.id`);
    for (const timer of step.timers ?? []) unique(structure.timers, timer.id, `${path}.timers`);
    checkStep(step, path, structure.ingredients, earlier, problem);
    earlier.add(step.id);
  }
  return structure;
}

function checkStep(
  step: FileStep,
  path: string,
  ingredients: ReadonlySet<string>,
  earlier: ReadonlySet<string>,
  problem: (path: string, message: string) => void,
) {
  for (const id of step.uses ?? []) {
    if (!ingredients.has(id)) problem(`${path}.uses`, `unknown ingredient "${id}"`);
  }
  for (const id of step.depends_on ?? []) {
    if (!earlier.has(id)) problem(`${path}.depends_on`, `"${id}" is not an earlier step`);
  }
  for (const timer of step.timers ?? []) {
    if (typeof timer.minutes !== 'number' && timer.minutes.min >= timer.minutes.max) {
      problem(`${path}.timers`, `range of "${timer.id}" must go up`);
    }
  }
  const temperature = step.temperature;
  if (temperature) {
    const [low, high] = temperatureLimits[temperature.unit];
    if (temperature.value < low || temperature.value > high) {
      problem(`${path}.temperature`, `${temperature.value} °${temperature.unit} is not plausible`);
    }
    if (temperature.oven_mode && !step.equipment?.includes('oven')) {
      problem(`${path}.equipment`, 'an oven mode needs the oven in equipment');
    }
  }
}

function checkTexts(
  file: RecipeFile,
  language: string,
  texts: Texts,
  structure: Structure,
  problem: (path: string, message: string) => void,
) {
  const at = `texts.${language}`;
  const original = file.texts[file.original_language];
  for (const field of ['description', 'notes', 'yield'] as const) {
    if (original?.[field] && !texts[field]) problem(`${at}.${field}`, 'is missing');
    if (!original?.[field] && texts[field]) problem(`${at}.${field}`, 'is not in the original');
  }
  const sets: [keyof Structure, Record<string, unknown> | undefined][] = [
    ['ingredients', texts.ingredients],
    ['steps', texts.steps],
    ['timers', texts.timers],
    ['groups', texts.groups],
  ];
  for (const [kind, given] of sets) {
    for (const id of structure[kind]) {
      if (!given?.[id]) problem(`${at}.${kind}.${id}`, 'is missing');
    }
    for (const id of Object.keys(given ?? {})) {
      if (!structure[kind].has(id)) problem(`${at}.${kind}.${id}`, 'refers to nothing');
    }
  }
  if (file.variants?.length && language !== file.original_language && !texts.variant) {
    const known = ['de', 'en'].includes(language);
    if (!known) problem(`${at}.variant`, 'needs the name of the main variant');
  }
}

/** Index null builds the recipe itself, otherwise the variant at that position. */
function buildVariant(
  file: RecipeFile,
  index: number | null,
  problem: (path: string, message: string) => void,
): CollectionVariant {
  const variant = index === null ? null : file.variants![index]!;
  const at = index === null ? '' : `variants.${index}.`;
  const languages = Object.keys(file.texts);
  let groups: (RecipeFile['ingredient_groups'][number] & { key?: string })[] =
    file.ingredient_groups.map((group) => ({ ...group, items: [...group.items] }));
  let steps: FileStep[] = [...file.steps];

  if (variant) {
    const known = new Set(groups.flatMap((group) => group.items.map((item) => item.id)));
    const added = new Set<string>();
    for (const [i, line] of (variant.ingredients ?? []).entries()) {
      const { group: groupId, ...item } = line;
      if (known.has(item.id)) {
        groups = groups.map((group) => ({
          ...group,
          items: group.items.map((old) => (old.id === item.id ? item : old)),
        }));
        continue;
      }
      added.add(item.id);
      const target = groupId
        ? groups.find((group) => group.id === groupId)
        : groups[groups.length - 1];
      if (!target) problem(`${at}ingredients.${i}.group`, `unknown group "${groupId}"`);
      else target.items.push(item);
    }
    for (const id of variant.remove_ingredients ?? []) {
      if (!known.has(id)) problem(`${at}remove_ingredients`, `unknown ingredient "${id}"`);
    }
    const removed = new Set(variant.remove_ingredients ?? []);
    groups = groups
      .map((group) => ({ ...group, items: group.items.filter((item) => !removed.has(item.id)) }))
      .filter((group) => group.items.length > 0);

    const knownSteps = new Set(steps.map((step) => step.id));
    const addedSteps = new Set<string>();
    for (const [i, change] of (variant.steps ?? []).entries()) {
      const { after, ...step } = change;
      if (knownSteps.has(step.id)) {
        steps = steps.map((old) => (old.id === step.id ? step : old));
        continue;
      }
      addedSteps.add(step.id);
      const position = after ? steps.findIndex((old) => old.id === after) : steps.length - 1;
      if (after && position < 0) problem(`${at}steps.${i}.after`, `unknown step "${after}"`);
      steps.splice(position + 1, 0, step);
    }
    for (const id of variant.remove_steps ?? []) {
      if (!knownSteps.has(id)) problem(`${at}remove_steps`, `unknown step "${id}"`);
    }
    const removedSteps = new Set(variant.remove_steps ?? []);
    steps = steps
      .filter((step) => !removedSteps.has(step.id))
      .map((step) => ({ ...step, uses: step.uses?.filter((id) => !removed.has(id)) }));
    const ingredientIds = new Set(groups.flatMap((group) => group.items.map((item) => item.id)));
    const earlier = new Set<string>();
    for (const [s, step] of steps.entries()) {
      checkStep(step, `${at}steps.${s}`, ingredientIds, earlier, problem);
      earlier.add(step.id);
    }

    for (const language of Object.keys(variant.texts)) {
      if (!file.texts[language]) {
        problem(`${at}texts.${language}`, 'is not a language of the recipe');
      }
    }
    for (const language of languages) {
      const texts = variant.texts[language];
      if (!texts) {
        problem(`${at}texts.${language}`, 'is missing');
        continue;
      }
      const need = (kind: 'ingredients' | 'steps', ids: Iterable<string>) => {
        for (const id of ids) {
          if (!texts[kind]?.[id]) problem(`${at}texts.${language}.${kind}.${id}`, 'is missing');
        }
      };
      need('ingredients', added);
      need('steps', addedSteps);
      const finalIngredients = new Set(groups.flatMap((g) => g.items.map((item) => item.id)));
      const finalSteps = new Set(steps.map((step) => step.id));
      for (const [kind, ids] of [
        ['ingredients', finalIngredients],
        ['steps', finalSteps],
      ] as const) {
        for (const id of Object.keys(texts[kind] ?? {})) {
          if (!ids.has(id)) problem(`${at}texts.${language}.${kind}.${id}`, 'refers to nothing');
        }
      }
      const changed = new Set((variant.steps ?? []).map((step) => step.id));
      for (const step of steps.filter((s) => changed.has(s.id))) {
        for (const timer of step.timers ?? []) {
          if (!texts.timers?.[timer.id] && !file.texts[language]?.timers?.[timer.id]) {
            problem(`${at}texts.${language}.timers.${timer.id}`, 'is missing');
          }
        }
      }
    }
  }

  const textsIn = (language: string) => {
    const base = file.texts[language]!;
    const own = variant?.texts[language];
    return {
      title: base.title,
      description: base.description ?? '',
      notes: own?.notes ?? base.notes ?? '',
      yieldText: base.yield ?? null,
      ingredients: { ...base.ingredients, ...own?.ingredients },
      steps: { ...base.steps, ...own?.steps },
      timers: { ...base.timers, ...own?.timers },
      groups: { ...base.groups, ...own?.groups },
    };
  };

  const original = textsIn(file.original_language);
  const line = (item: FileIngredient, texts: typeof original): IngredientLine => ({
    id: item.id,
    quantity: item.amount ?? null,
    unit: item.unit ?? null,
    ingredientId: null,
    ...textOf(texts.ingredients[item.id] ?? item.id),
    optional: item.optional ?? false,
  });
  const ingredientGroups: IngredientGroup[] = groups.map((group) => ({
    name: group.id ? (original.groups[group.id] ?? null) : null,
    items: group.items.map((item) => line(item, original)),
  }));
  const stepOf = (step: FileStep, texts: typeof original): Step => ({
    id: step.id,
    text: texts.steps[step.id] ?? '',
    ingredientLineIds: step.uses ?? [],
    mediaIds: [],
    timers: (step.timers ?? []).map((timer): StepTimer => ({
      id: timer.id,
      label: texts.timers[timer.id] ?? '',
      durationSec: Math.round(
        (typeof timer.minutes === 'number' ? timer.minutes : timer.minutes.min) * 60,
      ),
      maxDurationSec: typeof timer.minutes === 'number' ? null : Math.round(timer.minutes.max * 60),
      kind: timer.kind,
    })),
    temperature: step.temperature
      ? {
          value: step.temperature.value,
          unit: step.temperature.unit,
          ovenMode: step.temperature.oven_mode ?? null,
        }
      : null,
    dependsOnStepIds: step.depends_on ?? null,
    canHoldMin: step.can_hold_min ?? null,
    equipment: step.equipment ?? [],
  });

  const content: RecipeContent = {
    language: file.original_language,
    title: original.title,
    description: original.description,
    servings: variant?.servings ?? file.servings,
    yieldText: original.yieldText,
    difficulty: file.difficulty,
    times: {
      prepMin: file.times.prep_min ?? null,
      activeMin: file.times.active_min ?? null,
      passiveMin: file.times.passive_min ?? null,
      totalMin: file.times.total_min ?? null,
    },
    pan: file.pan ? panOf(file.pan) : null,
    ingredientGroups,
    steps: steps.map((step) => stepOf(step, original)),
    notes: original.notes,
  };

  const translations: Record<string, TranslatedTexts> = {};
  for (const language of languages) {
    if (language === file.original_language) continue;
    const texts = textsIn(language);
    translations[language] = {
      title: texts.title,
      description: texts.description,
      notes: texts.notes,
      yieldText: texts.yieldText,
      groups: Object.fromEntries(
        groups.flatMap((group, i) =>
          group.id && texts.groups[group.id] ? [[String(i), texts.groups[group.id]!]] : [],
        ),
      ),
      ingredients: Object.fromEntries(
        groups.flatMap((group) =>
          group.items.flatMap((item) => {
            const value = texts.ingredients[item.id];
            return value ? [[item.id, textOf(value)]] : [];
          }),
        ),
      ),
      steps: Object.fromEntries(
        steps.flatMap((step) => {
          const text = texts.steps[step.id];
          if (!text) return [];
          const timerLabels = Object.fromEntries(
            (step.timers ?? []).flatMap((timer) => {
              const label = texts.timers[timer.id];
              return label ? [[timer.id, label]] : [];
            }),
          );
          return [[step.id, { text, timerLabels }]];
        }),
      ),
    };
  }

  const names: CollectionVariant['names'] = {};
  for (const language of languages) {
    names[language] = variant
      ? {
          name: variant.texts[language]?.name ?? '',
          description: variant.texts[language]?.description ?? '',
        }
      : { name: file.texts[language]!.variant ?? FIRST_VARIANT, description: '' };
  }
  return {
    key: variant?.id ?? MAIN_VARIANT,
    dietTags: (variant ? variant.diet_tags : file.diet_tags) ?? [],
    excludedIngredients: variant?.excluded_ingredients ?? [],
    content,
    translations,
    names,
  };
}

function panOf(pan: NonNullable<RecipeFile['pan']>): Pan {
  switch (pan.shape) {
    case 'round':
      return { shape: 'round', diameterCm: pan.diameter_cm };
    case 'rect':
      return { shape: 'rect', widthCm: pan.width_cm, lengthCm: pan.length_cm };
    case 'square':
      return { shape: 'square', sideCm: pan.side_cm };
  }
}
