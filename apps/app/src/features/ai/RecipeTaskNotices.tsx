import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, IconButton, Spinner, Text } from '@/ui';
import { useIsSlow } from './AiProgress';
import { jobIdOf, useRecipeTasks, useRecipeTaskStore, type RecipeTask } from './recipe-tasks';
import { isStarting, useStartRecipeTask } from './start-recipe-task';
import { aiErrorKey } from './error-codes';
import { useAiJob } from './use-ai-job';

/** Variants and suggestions in the making, on the page of their recipe. */
export function RecipeTaskNotices({ recipeId }: { recipeId: string }) {
  const tasks = useRecipeTasks(recipeId);
  if (tasks.length === 0) return null;
  return (
    <View style={styles.list}>
      {tasks.map((task) => (
        <TaskNotice key={task.id} task={task} />
      ))}
    </View>
  );
}

function TaskNotice({ task }: { task: RecipeTask }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const store = useRecipeTaskStore();
  const jobId = jobIdOf(task);
  const state = useAiJob(jobId);
  const retry = useStartRecipeTask().retry(task);
  // Closed or reloaded before the server had it: nobody is working on it.
  const refused = jobId ? null : (task.error ?? (isStarting(task) ? null : 'ai_failed'));
  const failed = state?.status === 'failed' ? state.error : refused;
  const isBusy = !failed && state?.status !== 'done';
  const isSlow = useIsSlow(isBusy);
  const isOffline = state !== null && 'isOffline' in state && state.isOffline;
  const name = t(
    task.task === 'create_variant'
      ? 'ai.variantDraft'
      : task.task === 'tidy_recipe'
        ? 'ai.corrections'
        : 'ai.suggestions',
  );
  const status =
    state?.status === 'done'
      ? t('import.states.ready')
      : failed
        ? t(aiErrorKey(failed))
        : t(isOffline ? 'ai.waitsForServer' : isSlow ? 'ai.slow' : 'ai.writing');
  return (
    <View style={[styles.notice, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      {isBusy ? <Spinner /> : null}
      <View style={styles.grow}>
        <Text variant="bodyBold">{name}</Text>
        <Text
          variant="small"
          role={failed ? 'alert' : 'status'}
          color={failed ? 'accent' : isBusy ? 'inkMuted' : 'positive'}
        >
          {status}
        </Text>
      </View>
      {state?.status === 'done' ? (
        <Button
          kind="strong"
          label={t('import.check')}
          onPress={() =>
            router.push({
              pathname: '/recipe/[id]/draft',
              params: { id: task.recipeId, job: task.id },
            })
          }
        />
      ) : null}
      {failed && retry ? <Button label={t('common.retry')} onPress={retry} /> : null}
      <IconButton
        kind="quiet"
        icon="close"
        label={`${t('common.remove')} ${name}`}
        caption={t('common.remove')}
        onPress={() => store.remove(task.id)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  grow: { flex: 1 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.sheet,
    padding: space.md,
  },
});
