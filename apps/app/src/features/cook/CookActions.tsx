import { applyDeviations, repeatedDeviations } from '@kirja/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { RecipeData, RecipeView } from '@/features/recipes/queries';
import { contentOf, saveVersion } from '@/features/recipes/store';
import { useAuthor } from '@/features/recipes/use-recipe';
import { useApp, useUser } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';
import { useSimpleView } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Notice, Spot } from '@/ui';
import { describeDeviation } from './describe';
import { draftOf, saveDraft } from './draft';
import { useDrafts } from './use-draft';

/** Start cooking, log a dish cooked without the app, and changes made again and again. */
export function CookActions({
  data,
  view,
  servings,
}: {
  data: RecipeData;
  view: RecipeView;
  /** As chosen on the page, null as long as nobody changed them. */
  servings: number | null;
}) {
  const { t } = useTranslation();
  const { db } = useApp();
  const author = useAuthor();
  const isSimple = useSimpleView();
  const { recipe, library } = data;
  const { version } = view;
  const { id: userId } = useUser();
  const begun = useDrafts(recipe.id)?.find((draft) => draft.versionId === version.id);
  const params = {
    id: recipe.id,
    version: version.id,
    ...(servings === null ? {} : { servings: String(servings) }),
  };
  async function cook() {
    // Cook mode goes on with what it stored, so another amount has to be in there.
    if (begun && servings !== null) {
      await saveDraft(db, userId, { ...draftOf(begun), servings }, true);
    }
    router.push({ pathname: '/cook/[id]', params });
  }
  const repeated =
    library.kind === 'collection'
      ? []
      : repeatedDeviations(
          data.sessions
            .filter((session) => session.versionId === version.id)
            .sort((a, b) => b.finishedAt - a.finishedAt)
            .map((session) => session.deviations),
        );
  return (
    <View style={styles.box}>
      <Spot name="recipe.cook" style={styles.row}>
        <Button
          size="large"
          grow
          kind="primary"
          icon="forward"
          label={t(begun ? 'cook.goOn' : 'cook.start')}
          onPress={() => void cook()}
        />
        {isSimple ? null : (
          <Button
            size="large"
            grow
            label={t('cook.cooked')}
            onPress={() => router.push({ pathname: '/recipe/[id]/log', params })}
          />
        )}
      </Spot>
      {repeated.length > 0 && !isSimple ? (
        <Notice
          text={[
            t('cook.repeated'),
            ...repeated.map(
              ({ deviation, count }) =>
                `${describeDeviation(deviation, t, view.content.language)} (${count}x)`,
            ),
          ].join('\n')}
        >
          <Button
            label={t('cook.repeatedDraft')}
            onPress={async () => {
              const id = await saveVersion(db, author, version.id, {
                content: applyDeviations(
                  contentOf(version),
                  repeated.map(({ deviation }) => deviation),
                  platform.newId,
                ),
                isMinor: false,
                changeNote: null,
              });
              if (id) router.setParams({ version: id });
            }}
          />
        </Notice>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
