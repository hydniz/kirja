import type { RecipeChange } from '@kirja/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { viewRecipe, type RecipeData } from '@/features/recipes/queries';
import { createVariant, saveVersion } from '@/features/recipes/store';
import { useAuthor } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { BackButton, Button, Icon, Input, Screen, Tag, Text } from '@/ui';
import { applyChanges, currentText } from './apply-changes';
import type { RecipeTask } from './recipe-tasks';
import { useRecipeTaskStore } from './recipe-tasks';

interface ChangeReviewProps {
  data: RecipeData;
  task: RecipeTask;
  changes: RecipeChange[];
  /** Proposed name of a variant. */
  name: string;
  model: string | null;
}

/** Every change with its reason, accepted or left out one by one before anything is saved. */
export function ChangeReview({ data, task, changes, name: proposed, model }: ChangeReviewProps) {
  const { t } = useTranslation();
  const { db, sync } = useApp();
  const author = useAuthor();
  const store = useRecipeTaskStore();
  // In a translation the result becomes a version written in that language. Its old original turns
  // into a translation where the changed lines are missing, instead of quietly being out of date.
  const base =
    viewRecipe(data, { versionId: task.versionId, language: task.language }, [])?.content ?? null;
  const [accepted, setAccepted] = useState(() => changes.map(() => true));
  const [name, setName] = useState(proposed);
  const [saving, setSaving] = useState(false);
  const isVariant = task.task === 'create_variant';

  if (!base) {
    return (
      <Screen title={t('ai.suggestions')} before={<BackButton />}>
        <Text color="inkMuted">{t('import.gone')}</Text>
      </Screen>
    );
  }
  const chosen = changes.filter((_, index) => accepted[index]);

  async function save() {
    if (!base) return;
    setSaving(true);
    try {
      const content = applyChanges(base, chosen, platform.newId);
      const ai = { model: model ?? '', task: task.task };
      let versionId: string | null;
      if (isVariant) {
        ({ versionId } = await createVariant(db, author, base.id, {
          name: name.trim().slice(0, 120),
          description: '',
          dietTags: task.dietTags,
          excludedIngredients: task.without,
          drafted: { content, ...ai },
        }));
      } else {
        versionId = await saveVersion(db, author, base.id, {
          content,
          isMinor: false,
          changeNote: null,
          ai,
        });
      }
      store.remove(task.id);
      void sync.run();
      router.replace({
        pathname: '/recipe/[id]',
        params: {
          id: data.recipe.id,
          version: versionId ?? base.id,
          language: base.language,
        },
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      title={t(isVariant ? 'ai.variantDraft' : 'ai.suggestions')}
      before={<BackButton />}
      actions={<Tag kind="quiet" label={t('ai.draft')} />}
    >
      {isVariant ? (
        <Input
          label={t('common.name')}
          need="required"
          value={name}
          maxLength={120}
          onChangeText={setName}
        />
      ) : null}
      {changes.length === 0 ? <Text color="inkMuted">{t('ai.noChanges')}</Text> : null}
      {changes.map((change, index) => (
        <ChangeRow
          key={`${change.target}-${change.targetId}-${index}`}
          change={change}
          before={currentText(base, change)}
          stepNumber={base.steps.findIndex((step) => step.id === change.targetId) + 1}
          accepted={accepted[index] ?? false}
          onToggle={() =>
            setAccepted((now) => now.map((value, at) => (at === index ? !value : value)))
          }
        />
      ))}
      <View style={styles.buttons}>
        <Button
          label={t('ai.discard')}
          onPress={() => {
            store.remove(task.id);
            router.back();
          }}
        />
        <Button
          kind="primary"
          grow
          label={t(isVariant ? 'ai.saveVariant' : 'ai.saveVersion')}
          disabled={saving || chosen.length === 0 || (isVariant && name.trim() === '')}
          onPress={() => void save()}
        />
      </View>
    </Screen>
  );
}

function ChangeRow({
  change,
  before,
  stepNumber,
  accepted,
  onToggle,
}: {
  change: RecipeChange;
  before: string;
  stepNumber: number;
  accepted: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const where =
    change.target === 'step'
      ? stepNumber > 0
        ? t('edit.stepNumber', { number: stepNumber })
        : t('edit.step')
      : t(`ai.targets.${change.target}`);
  return (
    <Pressable
      role="checkbox"
      aria-checked={accepted}
      aria-label={`${where}: ${change.reason}`}
      onPress={onToggle}
      style={[
        styles.row,
        { borderColor: accepted ? colors.ink : colors.line, opacity: accepted ? 1 : 0.6 },
      ]}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: accepted ? colors.ink : colors.line,
            backgroundColor: accepted ? colors.ink : 'transparent',
          },
        ]}
      >
        {accepted ? <Icon name="check" size={16} color="surface" /> : null}
      </View>
      <View style={styles.grow}>
        <Text variant="meta" color="inkMuted">
          {where}
        </Text>
        {change.action !== 'add' && before ? (
          <Text color="inkMuted" style={styles.struck}>
            {before}
          </Text>
        ) : null}
        {change.action !== 'remove' && change.text ? <Text>{change.text}</Text> : null}
        <Text variant="small" color="inkMuted">
          {change.reason}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 2 },
  row: {
    flexDirection: 'row',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.sheet,
    padding: space.md,
  },
  box: {
    width: 22,
    height: 22,
    borderWidth: 2,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  struck: { textDecorationLine: 'line-through' },
  buttons: { flexDirection: 'row', gap: space.md, marginTop: space.md },
});
