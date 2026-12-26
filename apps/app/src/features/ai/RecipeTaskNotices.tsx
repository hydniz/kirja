import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, IconButton, Text } from '@/ui';
import { useRecipeTasks, useRecipeTaskStore, type RecipeTask } from './recipe-tasks';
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
  const state = useAiJob(task.id);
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
      : state?.status === 'failed'
        ? t(aiErrorKey(state.error))
        : t('ai.writing');
  return (
    <View style={[styles.notice, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      <View style={styles.grow}>
        <Text variant="bodyBold">{name}</Text>
        <Text variant="small" color={state?.status === 'failed' ? 'accent' : 'inkMuted'}>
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
      <IconButton
        kind="quiet"
        icon="close"
        label={`${t('common.remove')} ${name}`}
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
