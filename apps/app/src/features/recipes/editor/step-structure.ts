import { equipmentKinds, type AiResult } from '@kirja/contracts';
import { useEffect, useEffectEvent } from 'react';
import { useAiTask } from '@/features/ai/use-ai-task';
import { setStep, type StepRow } from './draft';

type Found = AiResult<'infer_step_structure'>['steps'];

/** Asks AI which steps wait for which, how long results keep and what they occupy. */
export function useStepStructure(onFound: (found: Found) => void) {
  const task = useAiTask('infer_step_structure');
  const { result } = task;
  const found = useEffectEvent(onFound);
  useEffect(() => {
    if (result) found(result.steps);
  }, [result]);
  return task;
}

/** Takes what was found into a step, the way the step sheet would set it by hand. */
export function applyStructure(row: StepRow, found: Found): StepRow {
  const entry = found.find((item) => item.id === row.id);
  if (!entry) return row;
  const known = new Set(found.map((item) => item.id));
  const before = entry.dependsOn.filter((id) => id !== row.id && known.has(id));
  return setStep(row, {
    dependsOnStepIds: before.length > 0 ? before : null,
    canHoldMin:
      entry.canHoldMin === null ? row.step.canHoldMin : Math.max(0, Math.round(entry.canHoldMin)),
    equipment: entry.equipment.filter((kind) => equipmentKinds.includes(kind)).slice(0, 6),
    timers: row.step.timers.map((timer) => ({ ...timer, kind: entry.kind })),
  });
}
