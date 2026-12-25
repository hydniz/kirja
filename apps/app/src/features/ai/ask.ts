import { api, type AiInput, type AiResult, type AiTask } from '@kirja/contracts';
import type { ApiClient } from '@/data/api-client';
import { startErrorCode } from './use-ai-job';

/** Short answers are there soon. After the last wait it is repeated until time is up. */
const WAITS_MS = [500, 700, 1000, 1500, 2500];
const PATIENCE_MS = 90_000;

/** An error code of `aiErrorCodes`. */
export class AskError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

/** Asks for something short that someone is waiting for. Longer tasks keep the id of their job. */
export async function ask<T extends AiTask>(
  client: ApiClient,
  task: T,
  input: AiInput<T>,
): Promise<AiResult<T>> {
  const until = Date.now() + PATIENCE_MS;
  try {
    const { id } = await client.call(api.startAiJob, { body: { task, input } });
    for (let round = 0; Date.now() < until; round += 1) {
      const wait = WAITS_MS[Math.min(round, WAITS_MS.length - 1)];
      await new Promise((resolve) => setTimeout(resolve, wait));
      const job = await client.call(api.aiJob, { params: { id } });
      if (job.status === 'done') return job.result as AiResult<T>;
      if (job.status === 'failed') throw new AskError(job.error ?? 'ai_failed');
    }
  } catch (error) {
    throw error instanceof AskError ? error : new AskError(startErrorCode(error));
  }
  throw new AskError('ai_failed');
}
