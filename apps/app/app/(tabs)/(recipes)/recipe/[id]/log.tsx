import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { CookLogForm } from '@/features/cook/CookLogForm';
import { readDraft } from '@/features/cook/draft';
import { viewRecipe } from '@/features/recipes/queries';
import { useRecipe } from '@/features/recipes/use-recipe';
import { useSettings } from '@/features/settings/use-settings';

type Params = { id: string; version?: string; cooked?: string };

/** Logs a cooked dish, from cook mode or afterwards. */
export default function LogScreen() {
  const { id, version, cooked } = useLocalSearchParams<Params>();
  const data = useRecipe(id);
  const settings = useSettings();
  const [draft] = useState(() => (cooked ? readDraft(id) : null));
  if (!data || !settings) return null;
  const view = viewRecipe(
    data,
    { versionId: version ?? draft?.versionId, language: draft?.language },
    settings.recipeLanguages,
  );
  if (!view) return null;
  return <CookLogForm data={data} view={view} draft={draft} />;
}
