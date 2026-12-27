import type { RecipeChange, RecipeField } from '@kirja/contracts';
import { formatDuration } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useCategories } from '@/features/library/use-libraries';
import { viewRecipe, type RecipeData } from '@/features/recipes/queries';
import { addCategories, createVariant, saveVersion } from '@/features/recipes/store';
import { useAuthor } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { goBack } from '@/lib/go-back';
import { platform } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { BackButton, Button, Icon, Input, Screen, Tag, Text } from '@/ui';
import { applyChanges, currentText } from './apply-changes';
import { applyFields, usableFields, type FieldProposal } from './recipe-fields';
import type { RecipeTask } from './recipe-tasks';
import { useRecipeTaskStore } from './recipe-tasks';

interface ChangeReviewProps {
  data: RecipeData;
  task: RecipeTask;
  changes: RecipeChange[];
  /** Missing times, difficulty and categories. */
  fields: RecipeField[];
  /** Proposed name of a variant. */
  name: string;
  model: string | null;
}

const timeLabels = {
  prepMin: 'recipe.prep',
  activeMin: 'recipe.active',
  passiveMin: 'recipe.passive',
  totalMin: 'edit.total',
} as const;

/** Every change with its reason, accepted or left out one by one before anything is saved. */
export function ChangeReview(props: ChangeReviewProps) {
  const { data, task, changes, name: proposed, model } = props;
  const { t, i18n } = useTranslation();
  const categories = useCategories();
  const { db, sync } = useApp();
  const author = useAuthor();
  const store = useRecipeTaskStore();
  // In a translation the result becomes a version written in that language. Its old original turns
  // into a translation where the changed lines are missing, instead of quietly being out of date.
  const base =
    viewRecipe(data, { versionId: task.versionId, language: task.language }, [])?.content ?? null;
  const fields = base
    ? usableFields(props.fields, base, data.categories, categories?.offered ?? [])
    : [];
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());
  const [name, setName] = useState(proposed);
  const [saving, setSaving] = useState(false);
  const isVariant = task.task === 'create_variant';
  const title = t(
    isVariant
      ? 'ai.variantDraft'
      : task.task === 'tidy_recipe'
        ? 'ai.corrections'
        : 'ai.suggestions',
  );

  if (!base) {
    return (
      <Screen title={title} before={<BackButton />}>
        <Text color="inkMuted">{t('import.gone')}</Text>
      </Screen>
    );
  }
  const chosen = changes.filter((_, index) => !refused.has(`change ${index}`));
  const chosenFields = fields.filter((proposal) => !refused.has(keyOf(proposal)));
  const toggle = (key: string) =>
    setRefused((now) => {
      const next = new Set(now);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const minutes = (value: number | null) =>
    value === null ? '' : formatDuration(value * 60, i18n.language);
  const describe = (proposal: FieldProposal) => {
    if (proposal.field === 'category') {
      const { category } = proposal;
      return {
        where: t('categories.title'),
        before: '',
        after: categories?.nameOf(category) ?? category.key,
      };
    }
    if (proposal.field === 'difficulty') {
      return {
        where: t('difficulty.title'),
        before: base.difficulty ? t(`difficulty.${base.difficulty}`) : '',
        after: t(`difficulty.${proposal.difficulty}`),
      };
    }
    return {
      where: t(timeLabels[proposal.field]),
      before: minutes(base.times[proposal.field]),
      after: minutes(proposal.minutes),
    };
  };

  async function save() {
    if (!base) return;
    setSaving(true);
    try {
      const content = applyFields(applyChanges(base, chosen, platform.newId), chosenFields);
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
        const isChanged =
          chosen.length > 0 || chosenFields.some(({ field }) => field !== 'category');
        versionId = isChanged
          ? await saveVersion(db, author, base.id, {
              content,
              isMinor: false,
              changeNote: null,
              ai,
            })
          : null;
        const added = chosenFields.flatMap((proposal) =>
          proposal.field === 'category' ? [proposal.category.id] : [],
        );
        if (added.length > 0) await addCategories(db, data.recipe.id, added);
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
      title={title}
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
      {changes.length + fields.length === 0 ? (
        <Text color="inkMuted">{t('ai.noChanges')}</Text>
      ) : null}
      {fields.map((proposal) => (
        <ChangeRow
          key={keyOf(proposal)}
          {...describe(proposal)}
          reason={proposal.reason}
          accepted={!refused.has(keyOf(proposal))}
          onToggle={() => toggle(keyOf(proposal))}
        />
      ))}
      {changes.map((change, index) => {
        const stepNumber = base.steps.findIndex((step) => step.id === change.targetId) + 1;
        const where =
          change.target === 'step'
            ? stepNumber > 0
              ? t('edit.stepNumber', { number: stepNumber })
              : t('edit.step')
            : t(`ai.targets.${change.target}`);
        return (
          <ChangeRow
            key={`${change.target}-${change.targetId}-${index}`}
            where={where}
            before={change.action === 'add' ? '' : currentText(base, change)}
            after={change.action === 'remove' ? '' : change.text}
            reason={change.reason}
            accepted={!refused.has(`change ${index}`)}
            onToggle={() => toggle(`change ${index}`)}
          />
        );
      })}
      <View style={styles.buttons}>
        <Button
          label={t('ai.discard')}
          onPress={() => {
            store.remove(task.id);
            goBack({ pathname: '/recipe/[id]', params: { id: data.recipe.id } });
          }}
        />
        <Button
          kind="primary"
          grow
          label={t(isVariant ? 'ai.saveVariant' : 'ai.saveVersion')}
          disabled={
            saving || chosen.length + chosenFields.length === 0 || (isVariant && name.trim() === '')
          }
          onPress={() => void save()}
        />
      </View>
    </Screen>
  );
}

const keyOf = (proposal: FieldProposal) =>
  proposal.field === 'category' ? `category ${proposal.category.id}` : proposal.field;

interface ChangeRowProps {
  /** The part of the recipe. */
  where: string;
  /** Empty for something new. */
  before: string;
  /** Empty for something that goes away. */
  after: string;
  reason: string;
  accepted: boolean;
  onToggle: () => void;
}

function ChangeRow({ where, before, after, reason, accepted, onToggle }: ChangeRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={accepted}
      aria-label={`${where}: ${reason}`}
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
        {before ? (
          <Text color="inkMuted" style={styles.struck}>
            {before}
          </Text>
        ) : null}
        {after ? <Text>{after}</Text> : null}
        <Text variant="small" color="inkMuted">
          {reason}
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
