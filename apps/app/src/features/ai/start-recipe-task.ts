import { api, type DietTag } from '@kirja/contracts';
import type { RecipeContent } from '@kirja/core';
import type { Category, CookSession } from '@kirja/contracts';
import { useApp } from '@/features/session/AppProvider';
import { toRecipeText } from './recipe-text';
import { useRecipeTaskStore } from './recipe-tasks';
import { startErrorCode } from './error-codes';

interface Target {
  recipeId: string;
  versionId: string;
  content: RecipeContent;
}

/** Starts a variant, suggestions or a check on the server. Returns an error code or null. */
export function useStartRecipeTask() {
  const { api: client } = useApp();
  const store = useRecipeTaskStore();

  async function variant(
    target: Target,
    constraints: { dietTags: DietTag[]; without: string[]; wish: string },
  ): Promise<string | null> {
    try {
      const job = await client.call(api.startAiJob, {
        body: {
          task: 'create_variant',
          input: { recipe: toRecipeText(target.content), ...constraints },
        },
      });
      store.add({
        id: job.id,
        task: 'create_variant',
        recipeId: target.recipeId,
        versionId: target.versionId,
        language: target.content.language,
        createdAt: Date.now(),
        dietTags: constraints.dietTags,
        without: constraints.without,
      });
      return null;
    } catch (error) {
      return startErrorCode(error);
    }
  }

  async function improvements(
    target: Target,
    sessions: readonly CookSession[],
    describe: (session: CookSession) => string[],
  ): Promise<string | null> {
    try {
      const job = await client.call(api.startAiJob, {
        body: {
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
        },
      });
      store.add({
        id: job.id,
        task: 'suggest_improvements',
        recipeId: target.recipeId,
        versionId: target.versionId,
        language: target.content.language,
        createdAt: Date.now(),
        dietTags: [],
        without: [],
      });
      return null;
    } catch (error) {
      return startErrorCode(error);
    }
  }

  /** Looks for gaps and mistakes. */
  async function tidy(target: Target, categories: readonly Category[]): Promise<string | null> {
    const { recipeId, versionId, content } = target;
    const { times, difficulty, language } = content;
    try {
      const job = await client.call(api.startAiJob, {
        body: {
          task: 'tidy_recipe',
          input: {
            recipe: toRecipeText(content),
            times,
            difficulty,
            categories: categories.map((category) => category.key).slice(0, 60),
          },
        },
      });
      store.add({
        id: job.id,
        task: 'tidy_recipe',
        recipeId,
        versionId,
        language,
        createdAt: Date.now(),
        dietTags: [],
        without: [],
      });
      return null;
    } catch (error) {
      return startErrorCode(error);
    }
  }

  return { variant, improvements, tidy };
}
