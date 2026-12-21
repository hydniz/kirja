import { api } from '@kirja/contracts';
import type { AiJobs } from '../ai/jobs';
import type { RouteDeps } from './deps';

export function aiRoutes({ handle }: RouteDeps, jobs: AiJobs) {
  handle(api.startAiJob, ({ userId, body }) => jobs.start(userId, body.task, body.input));
  handle(api.aiUsage, ({ userId }) => jobs.usage(userId));
  handle(api.aiJob, ({ userId, params }) => jobs.get(userId, params.id));
}
