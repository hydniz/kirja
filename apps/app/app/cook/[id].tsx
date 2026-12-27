import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { CookMode, newDraft } from '@/features/cook/CookMode';
import { draftOf } from '@/features/cook/draft';
import { useDrafts } from '@/features/cook/use-draft';
import { viewRecipe } from '@/features/recipes/queries';
import { Centered } from '@/features/recipes/RecipePage';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useSettings } from '@/features/settings/use-settings';
import { recipeTexts } from '@/i18n';
import { BackButton, Screen, Text } from '@/ui';

type Params = { id: string; version?: string; servings?: string; step?: string; at?: string };

export default withTour('cook', CookScreen);

function CookScreen() {
  const { t } = useTranslation();
  const { id, version, servings, step, at } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const settings = useSettings();
  // Coming back from a timer goes on with what cook mode stored since.
  const drafts = useDrafts(id);
  if (data === undefined || !settings || !drafts) return null;
  const row = version ? drafts.find((item) => item.versionId === version) : drafts[0];
  const previous = row ? draftOf(row) : null;
  const view =
    data &&
    viewRecipe(
      data,
      { versionId: version ?? previous?.versionId, language: previous?.language },
      settings.recipeLanguages,
    );
  if (!data || !view) {
    return (
      <Screen title="" before={<BackButton />}>
        <Centered>
          <Text color="inkMuted">{t('recipe.gone')}</Text>
        </Centered>
      </Screen>
    );
  }
  const wanted = Number(servings);
  const fresh = newDraft(view, wanted > 0 ? wanted : view.version.servings, previous);
  const stepIndex = step ? view.content.steps.findIndex((item) => item.id === step) : -1;
  const draft = stepIndex < 0 ? fresh : { ...fresh, step: stepIndex };
  return (
    <I18nextProvider i18n={recipeTexts(view.content.language)}>
      <CookMode
        key={`${draft.versionId}/${at ?? ''}`}
        data={data}
        view={view}
        initial={draft}
        basis={row?.hlc ?? null}
      />
    </I18nextProvider>
  );
}
