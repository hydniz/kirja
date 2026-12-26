import { api, type Category, type CookSession, type DietTag } from '@kirja/contracts';
import type { RecipeContent } from '@kirja/core';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';
import { startErrorCode } from './error-codes';
import { toRecipeText } from './recipe-text';
import { useRecipeTaskStore, type RecipeRequest, type RecipeTask } from './recipe-tasks';

interface Target {
  recipeId: string;
  versionId: string;
  content: RecipeContent;
}

/** Tasks this app is handing to the server right now. After a restart there are none. */
const starting = new Set<string>();
export const isStarting = (task: RecipeTask) => starting.has(task.id);

/**
 * Starts a variant, suggestions or a check. The page of the recipe shows it from the first moment,
 * also when the server does not take it.
 */
export function useStartRecipeTask() {
  const { api: client } = useApp();
  const store = useRecipeTaskStore();

  async function send(id: string, body: RecipeRequest) {
    starting.add(id);
    store.update(id, { jobId: null, error: null });
    try {
      const job = await client.call(api.startAiJob, { body });
      starting.delete(id);
      store.update(id, { jobId: job.id });
    } catch (error) {
      starting.delete(id);
      store.update(id, { error: startErrorCode(error) });
    }
  }

  function begin(
    { recipeId, versionId, content }: Target,
    request: RecipeRequest,
    kept: Pick<RecipeTask, 'dietTags' | 'without'> = { dietTags: [], without: [] },
  ) {
    const id = platform.newId();
    store.add({
      id,
      jobId: null,
      error: null,
      request,
      task: request.task,
      recipeId,
      versionId,
      language: content.language,
      createdAt: Date.now(),
      ...kept,
    });
    void send(id, request);
  }

  function variant(
    target: Target,
    constraints: { dietTags: DietTag[]; without: string[]; wish: string },
  ) {
    const { dietTags, without } = constraints;
    const input = { recipe: toRecipeText(target.content), ...constraints };
    begin(target, { task: 'create_variant', input }, { dietTags, without });
  }

  function improvements(
    target: Target,
    sessions: readonly CookSession[],
    describe: (session: CookSession) => string[],
  ) {
    begin(target, {
      task: 'suggest_improvements',
      input: {
        recipe: toRecipeText(target.content),
        sessions: sessions.slice(0, 10).map((session) => ({
          date: new Date(session.finishedAt).toISOString().slice(0, 10),
          rating: session.ratingOverall,
          notes: [
            session.notes,
            session.effort ? `Effort: ${session.effort}` : '',
            session.result ? `Result: ${session.result}` : '',
            session.cookAgain ? `Cook again: ${session.cookAgain}` : '',
          ]
            .filter(Boolean)
            .join('\n')
            .slice(0, 4000),
          changes: describe(session).slice(0, 50),
          tasters: [],
        })),
      },
    });
  }

  /** Looks for gaps and mistakes. */
  function tidy(target: Target, categories: readonly Category[]) {
    const { times, difficulty } = target.content;
    begin(target, {
      task: 'tidy_recipe',
      input: {
        recipe: toRecipeText(target.content),
        times,
        difficulty,
        categories: categories.map((category) => category.key).slice(0, 60),
      },
    });
  }

  return {
    variant,
    improvements,
    tidy,
    /** Null when it is not known anymore what was asked for. */
    retry: ({ id, request }: RecipeTask) => (request ? () => void send(id, request) : null),
  };
}
