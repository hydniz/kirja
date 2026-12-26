import type { ServerProblem, ServerProblemKind } from '@kirja/contracts';

/** What went wrong since the start, only as kind, count and time. Details are in the log. */
const problems = new Map<ServerProblemKind, ServerProblem>();

export function noteProblem(kind: ServerProblemKind, at = Date.now()): void {
  const count = (problems.get(kind)?.count ?? 0) + 1;
  // Taken out first, so that the newest ends up last.
  problems.delete(kind);
  problems.set(kind, { kind, count, lastAt: at });
}

/** The newest first. */
export const recentProblems = (): ServerProblem[] => [...problems.values()].reverse();
