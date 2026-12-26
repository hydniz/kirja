import { api, type AiJob } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { RequestError } from '@/data/api-client';
import { useApp } from '@/features/session/AppProvider';

/** Short answers are there soon, long ones take their time. */
const WAITS_MS = [600, 900, 1500, 2500] as const;

export type JobState =
  | { status: 'queued' | 'running'; isOffline?: boolean }
  | { status: 'done'; job: AiJob }
  | { status: 'failed'; error: string };

/** Asks for the state of an AI task until it is done. Null while there is no task. */
export function useAiJob(jobId: string | null): JobState | null {
  const { api: client } = useApp();
  const [state, setState] = useState<{ id: string; value: JobState } | null>(null);

  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asked = 0;
    const ask = async () => {
      try {
        const job = await client.call(api.aiJob, { params: { id: jobId } });
        if (stopped) return;
        if (job.status === 'done') return setState({ id: jobId, value: { status: 'done', job } });
        if (job.status === 'failed') {
          return setState({
            id: jobId,
            value: { status: 'failed', error: job.error ?? 'ai_failed' },
          });
        }
        setState({ id: jobId, value: { status: job.status } });
      } catch (error) {
        if (stopped) return;
        if (error instanceof RequestError && error.code === 'not_found') {
          return setState({ id: jobId, value: { status: 'failed', error: 'ai_failed' } });
        }
        setState({ id: jobId, value: { status: 'running', isOffline: true } });
      }
      timer = setTimeout(() => void ask(), WAITS_MS[asked] ?? WAITS_MS[3]);
      asked += 1;
    };
    void ask();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [client, jobId]);

  if (!jobId) return null;
  return state?.id === jobId ? state.value : { status: 'queued' };
}
