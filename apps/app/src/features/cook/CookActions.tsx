import { applyDeviations, repeatedDeviations } from '@kirja/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { RecipeData, RecipeView } from '@/features/recipes/queries';
import { contentOf, saveVersion } from '@/features/recipes/store';
import { useAuthor } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Notice, Text } from '@/ui';
import { describeDeviation } from './describe';

/** Start cooking, log a dish cooked without the app, and changes made again and again. */
export function CookActions({ data, view }: { data: RecipeData; view: RecipeView }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const author = useAuthor();
  const { recipe, library } = data;
  const { version } = view;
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
      <View style={styles.row}>
        <Button
          size="large"
          grow
          kind="strong"
          icon="forward"
          label={t('cook.start')}
          onPress={() =>
            router.push({ pathname: '/cook/[id]', params: { id: recipe.id, version: version.id } })
          }
        />
        <Button
          size="large"
          grow
          label={t('cook.cooked')}
          onPress={() =>
            router.push({
              pathname: '/recipe/[id]/log',
              params: { id: recipe.id, version: version.id },
            })
          }
        />
      </View>
      {repeated.length > 0 ? (
        <Notice text={t('cook.repeated')}>
          {repeated.map(({ deviation, count }) => (
            <Text key={deviation.id} variant="small" color="warningSoftInk">
              {`${describeDeviation(deviation, t, view.content.language)} (${count}x)`}
            </Text>
          ))}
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
