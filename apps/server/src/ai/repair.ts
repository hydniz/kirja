import type { AiInput, AiResult, AiTask } from '@kirja/contracts';

/** Small mistakes real models make although their answer fits the schema. */
export function repair(task: AiTask, input: AiInput<AiTask>, value: unknown): unknown {
  const answer = withoutBrackets(value);
  if (task === 'search_words') {
    return repairSearch(
      (input as AiInput<'search_words'>).text,
      answer as AiResult<'search_words'>,
    );
  }
  if (task === 'infer_step_structure') {
    return repairStructure(answer as AiResult<'infer_step_structure'>);
  }
  if (task === 'receipt_photo') {
    const receipt = answer as AiResult<'receipt_photo'>;
    return { ...receipt, items: receipt.items.filter(({ printed }) => !DEPOSIT.test(printed)) };
  }
  if (task === 'pantry_photo') {
    const { items } = answer as AiResult<'pantry_photo'>;
    return { items: items.map((item) => ({ ...item, expiresOn: readDate(item.expiresOn) })) };
  }
  return answer;
}

/** Canned food keeps for years, but not for decades. A date far off was misread. */
const YEARS = 10;

function readDate(text: string | null): string | null {
  const day = /^\d{4}-\d\d-\d\d$/.test(text ?? '') ? Date.parse(text!) : NaN;
  const distance = Math.abs(day - Date.now()) / (365 * 24 * 60 * 60 * 1000);
  // "2027-02-31" would become a day in March.
  return distance < YEARS && new Date(day).toISOString().startsWith(text!) ? text : null;
}

/** Models list the deposit for bottles as if it could be eaten. */
const DEPOSIT = /\b(pfand|einwegpfand|mehrwegpfand|leergut|deposit)\b/i;

const ID_FIELDS = new Set(['id', 'targetId', 'dependsOn']);

/** The prompt shows ids as "[id]", and some models copy the brackets. */
function withoutBrackets(value: unknown, isId = false): unknown {
  if (typeof value === 'string') return isId ? value.trim().replace(/^\[(.*)\]$/, '$1') : value;
  if (Array.isArray(value)) return value.map((item) => withoutBrackets(item, isId));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, withoutBrackets(item, ID_FIELDS.has(key))]),
  );
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** No recipe is called like a whole sentence. As words to look for it would hide every recipe. */
function repairSearch(text: string, answer: AiResult<'search_words'>): AiResult<'search_words'> {
  const isSentence = words(answer.search).length > 2;
  const isEverything = words(answer.search).join(' ') === words(text).join(' ');
  return isSentence && isEverything ? { ...answer, search: '' } : answer;
}

type Structure = AiResult<'infer_step_structure'>;

/** One entry per step: when a step was split into work and waiting, the longer part counts. */
function repairStructure({ steps }: Structure): Structure {
  const byId = new Map<string, Structure['steps'][number]>();
  for (const step of steps) {
    const known = byId.get(step.id);
    const longer = known && (known.minutes ?? 0) >= (step.minutes ?? 0) ? known : step;
    byId.set(step.id, {
      ...longer,
      dependsOn: [...new Set([...(known?.dependsOn ?? []), ...step.dependsOn])].filter(
        (id) => id !== step.id,
      ),
      equipment: [...new Set([...(known?.equipment ?? []), ...step.equipment])],
    });
  }
  return { steps: [...byId.values()] };
}
