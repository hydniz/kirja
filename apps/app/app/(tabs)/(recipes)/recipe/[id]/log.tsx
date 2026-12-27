import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { CookLogForm } from '@/features/cook/CookLogForm';
import { draftOf, loadDrafts, type CookDraft } from '@/features/cook/draft';
import { viewRecipe } from '@/features/recipes/queries';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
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
  const { db } = useApp();
  // Read once: saving the log removes it while this page is still there.
  const [draft, setDraft] = useState<CookDraft | null | undefined>(cooked ? undefined : null);
  useEffect(() => {
    if (!cooked) return;
    void loadDrafts(db.orm, id).then((rows) => {
      const row = rows.find((item) => !version || item.versionId === version);
      setDraft(row ? draftOf(row) : null);
    });
  }, [db, id, version, cooked]);
  if (!data || !settings || draft === undefined) return null;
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
