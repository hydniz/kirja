import type { AiResult, RecipeVersion } from '@kirja/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/go-back';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { AiButton, AiStatus } from '@/features/ai/AiProgress';
import { useAiTask } from '@/features/ai/use-ai-task';
import { LanguagePicker } from '@/features/recipes/LanguagePicker';
import { languageName } from '@/features/recipes/languages';
import { viewRecipe, type RecipeData, type RecipeView } from '@/features/recipes/queries';
import { FIRST_VARIANT, saveTranslation, setVariantName } from '@/features/recipes/store';
import {
  finishTranslation,
  toTranslationDraft,
  TranslationEditor,
  type TranslationDraft,
} from '@/features/recipes/TranslationEditor';
import { useAuthor, useRecipe } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { space } from '@/theme/tokens';
import { BackButton, Button, Confirm, DiscardDialog, Screen, Tag } from '@/ui';

type Params = { id: string; version?: string; language?: string };

export default function TranslateScreen() {
  const { t, i18n } = useTranslation();
  const { id, version, language } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const view = data && viewRecipe(data, { versionId: version }, []);
  if (!data || !view) return null;
  if (!language || language === view.version.language) {
    const known = view.languages.filter((code) => code !== view.version.language);
    return (
      <Screen title={t('translate.title')} before={<BackButton fallback={`/recipe/${id}`} />}>
        <View style={styles.known}>
          {known.map((code) => (
            <Button
              key={code}
              label={languageName(code, i18n.language)}
              onPress={() => router.setParams({ language: code })}
            />
          ))}
        </View>
        <LanguagePicker
          open
          title={t('translate.to')}
          except={[view.version.language]}
          onClose={() => goBack(`/recipe/${id}`)}
          onPick={(code) => router.setParams({ language: code })}
        />
      </Screen>
    );
  }
  return <Translate key={language} data={data} view={view} language={language} />;
}

function Translate({
  data,
  view,
  language,
}: {
  data: RecipeData;
  view: RecipeView;
  language: string;
}) {
  const { t, i18n } = useTranslation();
  const { db, sync } = useApp();
  const author = useAuthor();
  const { recipe } = data;
  const { variant, version } = view;
  const existing = data.translations.find(
    (row) => row.versionId === version.id && row.language === language,
  );
  const [initial] = useState(() =>
    toTranslationDraft(
      existing ?? null,
      data.variantTranslations.find(
        (row) => row.variantId === variant.id && row.language === language,
      )?.name ?? '',
    ),
  );
  const [draft, setDraft] = useState(initial);
  const [ai, setAi] = useState<{ model: string | null; edited: boolean } | null>(null);
  const features = useServerFeatures();
  const task = useAiTask('translate_recipe');
  const [filled, setFilled] = useState<string | null>(null);
  if (task.result && filled !== task.jobId) {
    // Only empty fields are filled, what the person typed stays.
    setFilled(task.jobId);
    setDraft(fillMissing(draft, version, task.result));
    setAi({ model: task.model, edited: false });
  }

  const [deleting, setDeleting] = useState(false);
  const { leave, ...guard } = useLeaveGuard(draft !== initial);

  const show = (code: string | undefined) =>
    router.dismissTo({
      pathname: '/recipe/[id]',
      params: { id: recipe.id, variant: variant.id, ...(code ? { language: code } : {}) },
    });
  const showVariantName = variant.name !== FIRST_VARIANT;
  return (
    <Screen
      title={languageName(language, i18n.language)}
      before={<BackButton fallback={`/recipe/${recipe.id}`} />}
      actions={
        <Button
          kind="primary"
          label={t('common.save')}
          onPress={() =>
            void (async () => {
              const texts = finishTranslation(draft, version, language);
              await saveTranslation(db, author, version, language, texts, ai ?? undefined);
              const name = draft.variantName.trim();
              if (showVariantName && name) await setVariantName(db, variant, language, name);
              void sync.run();
              leave(() => show(language));
            })()
          }
        />
      }
    >
      {features?.can.translate ? (
        <View style={styles.known}>
          <AiButton
            task={task}
            label={t('translate.fill')}
            busyLabel={t('translate.filling')}
            onPress={() => void task.start({ source: sourceOf(version), target: language })}
          />
          {ai ? <Tag kind="quiet" label={t('ai.draft')} /> : null}
          <AiStatus task={task} done={task.isDone ? t('translate.filled') : null} />
        </View>
      ) : null}
      <TranslationEditor
        version={version}
        variant={variant}
        showVariantName={showVariantName}
        draft={draft}
        onChange={(next) => {
          setDraft(next);
          if (ai && !ai.edited) setAi({ ...ai, edited: true });
        }}
      />
      {existing ? (
        <View style={styles.known}>
          <Button label={t('translate.delete')} onPress={() => setDeleting(true)} />
          <Confirm
            open={deleting}
            onClose={() => setDeleting(false)}
            title={t('translate.delete')}
            text={t('translate.deleteText')}
            action={t('common.delete')}
            onConfirm={async () => {
              await db.write((tx) => tx.remove('recipeTranslations', existing.id));
              leave(() => show(undefined));
            }}
          />
        </View>
      ) : null}
      <DiscardDialog {...guard} />
    </Screen>
  );
}

/** The original texts as the server sends them to the model. */
function sourceOf(version: RecipeVersion) {
  return {
    language: version.language,
    title: version.title,
    description: version.description,
    yieldText: version.yieldText ?? '',
    groups: version.ingredientGroups.map((group) => group.name ?? ''),
    ingredients: version.ingredientGroups
      .flatMap((group) => group.items)
      .map((item) => ({
        id: item.id,
        displayName: item.displayName,
        preparation: item.preparation,
        note: item.note,
      })),
    steps: version.steps.map((step) => ({ id: step.id, text: step.text })),
    notes: version.notes,
  };
}

function fillMissing(
  draft: TranslationDraft,
  version: RecipeVersion,
  answer: AiResult<'translate_recipe'>,
): TranslationDraft {
  const { texts } = draft;
  const keep = (typed: string | null | undefined, offered: string | null) =>
    typed?.trim() ? typed : (offered ?? '');
  const ingredients = { ...texts.ingredients };
  const known = new Set(
    version.ingredientGroups.flatMap((group) => group.items.map((item) => item.id)),
  );
  for (const item of answer.ingredients) {
    if (!known.has(item.id)) continue;
    const typed = ingredients[item.id];
    if (typed?.displayName.trim()) continue;
    ingredients[item.id] = {
      displayName: item.displayName.slice(0, 200),
      preparation: item.preparation?.slice(0, 200) || null,
      note: item.note?.slice(0, 200) || null,
    };
  }
  const steps = { ...texts.steps };
  const stepIds = new Set(version.steps.map((step) => step.id));
  for (const step of answer.steps) {
    if (!stepIds.has(step.id) || steps[step.id]?.text.trim()) continue;
    steps[step.id] = { text: step.text.slice(0, 4000), timerLabels: {} };
  }
  const groups = { ...texts.groups };
  version.ingredientGroups.forEach((group, index) => {
    const offered = answer.groups[index];
    if (group.name && offered && !groups[index]?.trim()) groups[index] = offered.slice(0, 120);
  });
  return {
    ...draft,
    texts: {
      title: keep(texts.title, answer.title).slice(0, 200),
      description: version.description ? keep(texts.description, answer.description) : '',
      notes: version.notes ? keep(texts.notes, answer.notes) : '',
      yieldText: version.yieldText ? keep(texts.yieldText, answer.yieldText).slice(0, 80) : null,
      groups,
      ingredients,
      steps,
    },
  };
}

const styles = StyleSheet.create({
  known: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingTop: space.md },
});
