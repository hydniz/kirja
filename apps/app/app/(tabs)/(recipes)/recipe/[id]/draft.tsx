import type { AiResult } from '@kirja/contracts';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChangeReview } from '@/features/ai/ChangeReview';
import { jobIdOf, useRecipeTaskStore } from '@/features/ai/recipe-tasks';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useAiJob } from '@/features/ai/use-ai-job';
import { useRecipe } from '@/features/recipes/use-recipe';
import { BackButton, Screen, Text } from '@/ui';

const NO_FIELDS: AiResult<'tidy_recipe'>['fields'] = [];

type Params = { id: string; job: string };

/** The review of a variant, of suggestions or of corrections drafted by AI. */
export default function DraftScreen() {
  const { t } = useTranslation();
  const { id, job } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const task = useRecipeTaskStore().get(job);
  const state = useAiJob(task && jobIdOf(task));
  if (!data) return null;
  if (!task || !state || state.status !== 'done') {
    const text = !task
      ? t('import.gone')
      : state?.status === 'failed'
        ? t(aiErrorKey(state.error))
        : t('ai.writing');
    return (
      <Screen title={t('ai.suggestions')} before={<BackButton />}>
        <Text color="inkMuted">{text}</Text>
      </Screen>
    );
  }
  const result = state.job.result as
    AiResult<'create_variant'> | AiResult<'suggest_improvements'> | AiResult<'tidy_recipe'>;
  return (
    <ChangeReview
      data={data}
      task={task}
      changes={result.changes}
      fields={'fields' in result ? result.fields : NO_FIELDS}
      name={'name' in result ? result.name : ''}
      model={state.job.model}
    />
  );
}
