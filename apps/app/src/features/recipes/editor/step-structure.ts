import { api, equipmentKinds, type AiResult } from '@kirja/contracts';
import type { RecipeContent } from '@kirja/core';
import { useEffect, useEffectEvent, useState } from 'react';
import { toRecipeText } from '@/features/ai/recipe-text';
import { startErrorCode } from '@/features/ai/error-codes';
import { useAiJob } from '@/features/ai/use-ai-job';
import { useApp } from '@/features/session/AppProvider';
import { setStep, type StepRow } from './draft';

type Found = AiResult<'infer_step_structure'>['steps'];

/** Asks AI which steps wait for which, how long results keep and what they occupy. */
export function useStepStructure(content: RecipeContent, onFound: (found: Found) => void) {
  const { api: client } = useApp();
  const [jobId, setJobId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const state = useAiJob(jobId);
  const found = useEffectEvent(onFound);

  useEffect(() => {
    if (state?.status === 'done') {
      found((state.job.result as AiResult<'infer_step_structure'>).steps);
    }
  }, [state]);

  async function find() {
    setProblem(null);
    try {
      const job = await client.call(api.startAiJob, {
        body: { task: 'infer_step_structure', input: { recipe: toRecipeText(content) } },
      });
      setJobId(job.id);
    } catch (error) {
      setProblem(startErrorCode(error));
    }
  }

  const failed = state?.status === 'failed' ? state.error : problem;
  return {
    find,
    busy: jobId !== null && state?.status !== 'done' && !failed,
    done: state?.status === 'done',
    problem: failed,
  };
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
