import type { Change, IngredientLine, Step } from '@kirja/contracts';
import { normalize, similarity } from '../text';
import type { RecipeContent } from './content';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
type Json = Change['from'];
const change = (
  fields: Omit<Change, 'from' | 'to' | 'reason'> & { from?: unknown; to?: unknown },
) =>
  ({
    ...fields,
    from: (fields.from ?? null) as Json,
    to: (fields.to ?? null) as Json,
    reason: null,
  }) satisfies Change;

/** What a change of an ingredient carries, enough to show it without the versions. */
export type IngredientSnapshot = Pick<
  IngredientLine,
  'displayName' | 'quantity' | 'unit' | 'preparation' | 'optional' | 'note'
> & { group: string | null };
export interface StepSnapshot {
  text: string;
  /** Counted from 1. */
  position: number;
}

/**
 * Everything that differs between two versions, in the order a cook reads a recipe. Lines are
 * matched by id. Imported recipes have new ids, there equal or similar texts are matched.
 */
export function diffContent(before: RecipeContent, after: RecipeContent): Change[] {
  return [
    ...diffField('title', before.title, after.title),
    ...diffField(
      'servings',
      { servings: before.servings, yieldText: before.yieldText },
      { servings: after.servings, yieldText: after.yieldText },
    ),
    ...diffField('pan', before.pan, after.pan),
    ...diffField('times', before.times, after.times),
    ...diffIngredients(before, after),
    ...diffSteps(before.steps, after.steps),
    ...diffField('notes', before.notes, after.notes),
  ];
}

function diffField(target: Change['target'], from: unknown, to: unknown): Change[] {
  if (same(from, to)) return [];
  return [change({ target, targetId: null, kind: 'changed', field: null, from, to })];
}

function match<T extends { id: string }>(
  before: readonly T[],
  after: readonly T[],
  text: (item: T) => string,
  minSimilarity: number,
): Map<T, T> {
  const pairs = new Map<T, T>();
  const open = new Set(before);
  const rules: ((a: T, b: T) => boolean)[] = [
    (a, b) => a.id === b.id,
    (a, b) => normalize(text(a)) === normalize(text(b)),
  ];
  for (const rule of rules) {
    for (const item of after) {
      if (pairs.has(item)) continue;
      const found = [...open].find((candidate) => rule(candidate, item));
      if (!found) continue;
      pairs.set(item, found);
      open.delete(found);
    }
  }
  // The most similar pairs first, so that a good match is not taken by a mediocre one.
  const scored = after
    .filter((item) => !pairs.has(item))
    .flatMap((b) => [...open].map((a) => ({ a, b, score: similarity(text(a), text(b)) })))
    .filter(({ score }) => score >= minSimilarity)
    .sort((x, y) => y.score - x.score);
  for (const { a, b } of scored) {
    if (pairs.has(b) || !open.has(a)) continue;
    pairs.set(b, a);
    open.delete(a);
  }
  return pairs;
}

type GroupedLine = IngredientLine & { group: string | null };
const grouped = (content: RecipeContent): GroupedLine[] =>
  content.ingredientGroups.flatMap(({ name, items }) =>
    items.map((item) => ({ ...item, group: name })),
  );
const snapshot = (line: GroupedLine): IngredientSnapshot => ({
  displayName: line.displayName,
  quantity: line.quantity,
  unit: line.unit,
  preparation: line.preparation,
  optional: line.optional,
  note: line.note,
  group: line.group,
});

const ingredientFields: [field: string, read: (line: GroupedLine) => unknown][] = [
  ['name', (line) => line.displayName],
  ['amount', (line) => [line.quantity, line.unit]],
  ['preparation', (line) => line.preparation],
  ['optional', (line) => line.optional],
  ['note', (line) => line.note],
  ['group', (line) => line.group],
];

function diffIngredients(before: RecipeContent, after: RecipeContent): Change[] {
  const oldLines = grouped(before);
  const pairs = match(oldLines, grouped(after), (line) => line.displayName, 0.7);
  const changes: Change[] = [];
  for (const line of grouped(after)) {
    const old = [...pairs].find(([item]) => item.id === line.id)?.[1];
    const base = { target: 'ingredient', targetId: line.id } as const;
    if (!old) {
      changes.push(change({ ...base, kind: 'added', field: null, to: snapshot(line) }));
      continue;
    }
    const [from, to] = [snapshot(old), snapshot(line)];
    for (const [field, read] of ingredientFields) {
      if (!same(read(old), read(line))) {
        changes.push(change({ ...base, kind: 'changed', field, from, to }));
      }
    }
  }
  const kept = new Set(pairs.values());
  for (const line of oldLines) {
    if (kept.has(line)) continue;
    const from = snapshot(line);
    changes.push(
      change({ target: 'ingredient', targetId: line.id, kind: 'removed', field: null, from }),
    );
  }
  return changes;
}

const stepFields = [
  'text',
  'timers',
  'temperature',
  'canHoldMin',
  'dependsOnStepIds',
  'equipment',
] as const;

function diffSteps(before: readonly Step[], after: readonly Step[]): Change[] {
  const pairs = match(before, after, (step) => step.text, 0.5);
  const position = new Map(before.map((step, i) => [step, i]));
  const stayed = longestRising(
    after.flatMap((step) => (pairs.has(step) ? [position.get(pairs.get(step)!)!] : [])),
  );
  const changes: Change[] = [];
  for (const [i, step] of after.entries()) {
    const old = pairs.get(step);
    const base = { target: 'step', targetId: step.id } as const;
    const to = { text: step.text, position: i + 1 };
    if (!old) {
      changes.push(change({ ...base, kind: 'added', field: null, to }));
      continue;
    }
    const oldPosition = position.get(old)!;
    const from = { text: old.text, position: oldPosition + 1 };
    if (!stayed.has(oldPosition)) {
      changes.push(change({ ...base, kind: 'moved', field: null, from, to }));
    }
    if (old.text !== step.text) {
      changes.push(change({ ...base, kind: 'changed', field: 'text', from, to }));
      continue;
    }
    // Timers and temperature usually change with the text, then the text shows it already.
    for (const field of stepFields.slice(1)) {
      if (!same(old[field], step[field])) {
        changes.push(
          change({
            ...base,
            kind: 'changed',
            field,
            from: { ...from, value: old[field] },
            to: { ...to, value: step[field] },
          }),
        );
      }
    }
  }
  const kept = new Set(pairs.values());
  for (const [i, step] of before.entries()) {
    if (kept.has(step)) continue;
    const from = { text: step.text, position: i + 1 };
    changes.push(change({ target: 'step', targetId: step.id, kind: 'removed', field: null, from }));
  }
  return changes;
}

/** The largest set of steps that kept their order. Only the others count as moved. */
function longestRising(values: readonly number[]): Set<number> {
  const best: number[][] = [];
  for (const value of values) {
    const before = best
      .filter((run) => run.at(-1)! < value)
      .reduce<number[]>((longest, run) => (run.length > longest.length ? run : longest), []);
    best.push([...before, value]);
  }
  return new Set(
    best.reduce<number[]>((longest, run) => (run.length > longest.length ? run : longest), []),
  );
}

export interface TextPart {
  text: string;
  kind: 'same' | 'added' | 'removed';
}

/** Compares two texts word by word. */
export function diffWords(before: string, after: string): TextPart[] {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      lengths[i]![j] =
        a[i] === b[j]
          ? lengths[i + 1]![j + 1]! + 1
          : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }
  const parts: TextPart[] = [];
  const push = (text: string, kind: TextPart['kind']) => {
    if (text === '') return;
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ text, kind });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push(a[i]!, 'same');
      i += 1;
      j += 1;
    } else if (j >= b.length || (i < a.length && lengths[i + 1]![j]! >= lengths[i]![j + 1]!)) {
      push(a[i]!, 'removed');
      i += 1;
    } else {
      push(b[j]!, 'added');
      j += 1;
    }
  }
  return groupChanges(parts);
}

/** Single spaces between changed words would cut a changed phrase into many small pieces. */
function groupChanges(parts: readonly TextPart[]): TextPart[] {
  const result: TextPart[] = [];
  let removed = '';
  let added = '';
  const flush = () => {
    if (removed.trim() || added.trim()) {
      if (removed) result.push({ text: removed, kind: 'removed' });
      if (added) result.push({ text: added, kind: 'added' });
    } else if (removed || added) {
      result.push({ text: added || removed, kind: 'same' });
    }
    removed = '';
    added = '';
  };
  for (const [index, part] of parts.entries()) {
    if (part.kind === 'removed') removed += part.text;
    else if (part.kind === 'added') added += part.text;
    else if (part.text.trim() === '' && index > 0 && index < parts.length - 1) {
      removed += part.text;
      added += part.text;
    } else {
      flush();
      result.push(part);
    }
  }
  flush();
  return result;
}
