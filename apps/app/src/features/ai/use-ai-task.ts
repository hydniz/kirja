import { api, type AiInput, type AiResult, type AiTask } from '@kirja/contracts';
import { useRef, useState } from 'react';
import { useApp } from '@/features/session/AppProvider';
import { startErrorCode } from './error-codes';
import { useAiJob } from './use-ai-job';

/** What a button and the line below it need to know about a task. */
export interface AiProgress {
  isBusy: boolean;
  /** The server cannot be reached while the task runs there. */
  isOffline: boolean;
  isDone: boolean;
  /** An error code of `aiErrorCodes`. */
  error: string | null;
  /** Stops waiting for the answer. */
  stop: () => void;
}

export interface AiTaskState<T extends AiTask> extends AiProgress {
  start: (input: AiInput<T>) => Promise<void>;
  jobId: string | null;
  result: AiResult<T> | null;
  model: string | null;
}

/** One AI task behind one button, from the tap until the answer or the reason why there is none. */
export function useAiTask<T extends AiTask>(task: T): AiTaskState<T> {
  const { api: client } = useApp();
  const [jobId, setJobId] = useState<string | null>(null);
  const [isStarting, setStarting] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const round = useRef(0);
  const state = useAiJob(jobId);

  function reset() {
    round.current += 1;
    setJobId(null);
    setRefused(null);
    setStarting(false);
  }

  async function start(input: AiInput<T>) {
    reset();
    const own = round.current;
    setStarting(true);
    try {
      const { id } = await client.call(api.startAiJob, { body: { task, input } });
      if (round.current === own) setJobId(id);
    } catch (error) {
      if (round.current === own) setRefused(startErrorCode(error));
    }
    if (round.current === own) setStarting(false);
  }

  const isWaiting = state?.status === 'queued' || state?.status === 'running';
  const job = state?.status === 'done' ? state.job : null;
  return {
    start,
    stop: reset,
    jobId,
    isBusy: isStarting || isWaiting,
    isOffline: isWaiting && state.isOffline === true,
    isDone: job !== null,
    error: state?.status === 'failed' ? state.error : refused,
    result: (job?.result as AiResult<T> | undefined) ?? null,
    model: job?.model ?? null,
  };
}
