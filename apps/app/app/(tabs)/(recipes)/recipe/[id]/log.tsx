import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { CookLogForm } from '@/features/cook/CookLogForm';
import { readDraft } from '@/features/cook/draft';
import { viewRecipe } from '@/features/recipes/queries';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useSettings } from '@/features/settings/use-settings';

type Params = {
  id: string;
  version?: string;
  variant?: string;
  cooked?: string;
  /** What the plan or the history knows already. */
  date?: string;
  servings?: string;
  tasters?: string;
  from?: 'history';
};

/** Logs a cooked dish, from cook mode or afterwards. */
export default withTour('log', LogScreen);

function LogScreen() {
  const { id, version, variant, cooked, date, servings, tasters, from } =
    useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const settings = useSettings();
  const [draft] = useState(() => (cooked ? readDraft(id) : null));
  if (!data || !settings) return null;
  const view = viewRecipe(
    data,
    {
      variantId: variant,
      versionId: version ?? draft?.versionId,
      language: draft?.language,
    },
    settings.recipeLanguages,
  );
  if (!view) return null;
  return (
    <CookLogForm
      data={data}
      view={view}
      draft={draft}
      known={{
        date,
        servings: Number(servings) || undefined,
        tasterIds: tasters?.split(',').filter(Boolean),
      }}
      backToHistory={from === 'history'}
    />
  );
}
