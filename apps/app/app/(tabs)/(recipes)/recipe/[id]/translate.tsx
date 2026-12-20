import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LanguagePicker } from '@/features/recipes/LanguagePicker';
import { languageName } from '@/features/recipes/languages';
import { viewRecipe, type RecipeData, type RecipeView } from '@/features/recipes/queries';
import { FIRST_VARIANT, saveTranslation, setVariantName } from '@/features/recipes/store';
import {
  finishTranslation,
  toTranslationDraft,
  TranslationEditor,
} from '@/features/recipes/TranslationEditor';
import { useAuthor, useRecipe } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { space } from '@/theme/tokens';
import { BackButton, Button, Confirm, DiscardDialog, Screen } from '@/ui';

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
          onClose={() => router.back()}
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
              await saveTranslation(db, author, version, language, texts);
              const name = draft.variantName.trim();
              if (showVariantName && name) await setVariantName(db, variant, language, name);
              void sync.run();
              leave(() => show(language));
            })()
          }
        />
      }
    >
      <TranslationEditor
        version={version}
        variant={variant}
        showVariantName={showVariantName}
        draft={draft}
        onChange={setDraft}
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

const styles = StyleSheet.create({
  known: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingTop: space.md },
});
