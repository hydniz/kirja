import type { ServerProblem, ServerProblemKind } from '@kirja/contracts';

/** What went wrong since the start, only as kind, count and time. Details are in the log. */
const problems = new Map<ServerProblemKind, ServerProblem>();
/** Not yet part of the report of the month. */
let uncounted = new Map<ServerProblemKind, number>();

export function noteProblem(kind: ServerProblemKind, at = Date.now()): void {
  const count = (problems.get(kind)?.count ?? 0) + 1;
  // Taken out first, so that the newest ends up last.
  problems.delete(kind);
  problems.set(kind, { kind, count, lastAt: at });
  uncounted.set(kind, (uncounted.get(kind) ?? 0) + 1);
}

/** The newest first. */
export const recentProblems = (): ServerProblem[] => [...problems.values()].reverse();

export function takeUncounted(): Map<ServerProblemKind, number> {
  const taken = uncounted;
  uncounted = new Map();
  return taken;
}

/** One failure can be bad luck, a wrong key is not. */
const FAILURES_IN_A_ROW = 3;
let aiFailures: string[] = [];

/** Every answer of the AI provider, with the code of the error or null when it worked. */
export function noteAi(code: string | null): void {
  if (code === null) aiFailures = [];
  if (code !== 'ai_key' && code !== 'ai_unavailable') return;
  noteProblem(code);
  aiFailures = [...aiFailures.slice(1 - FAILURES_IN_A_ROW), code];
}

/** Whether AI currently does not work for anyone. */
export const isAiBroken = () =>
  aiFailures.at(-1) === 'ai_key' || aiFailures.length >= FAILURES_IN_A_ROW;
