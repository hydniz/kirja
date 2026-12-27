import { withTour } from '@/features/tour/Tour';
import type { RecipeVersion } from '@kirja/contracts';
import { shownVersion } from '@kirja/core';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { OriginTag } from '@/features/library/RecipeRow';
import { isWritable } from '@/features/library/use-libraries';
import { changesBetween } from '@/features/recipes/changes';
import { ChangeList } from '@/features/recipes/ChangeList';
import { setBestVersion } from '@/features/recipes/store';
import { useRecipe, useVariantName } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { formatDate } from '@/lib/format';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Spot, BackButton, Button, Chip, IconButton, Screen, Tag, Text } from '@/ui';

export default withTour('versions', VersionsScreen);

function VersionsScreen() {
  const { t } = useTranslation();
  const { db } = useApp();
  const { id, variant: variantId } = useLocalSearchParams<{ id: string; variant?: string }>();
  const data = useRecipe(id);
  const nameOf = useVariantName(data);
  const languages = useSettings()?.recipeLanguages ?? [];
  const variant =
    data?.variants.find((row) => row.id === variantId) ??
    data?.variants.find((row) => row.id === data.recipe.defaultVariantId);
  if (!data || !variant) return null;
  const versions = data.versions.filter((row) => row.variantId === variant.id);
  const best = shownVersion(variant, versions);
  const changesOf = (version: RecipeVersion) => {
    const parent = data.versions.find((row) => row.id === version.parentVersionId);
    return parent
      ? changesBetween(data, parent, version, languages)
      : { changes: version.changeSummary, language: version.language };
  };
  return (
    <Screen
      title={t('recipe.versions')}
      before={<BackButton fallback={`/recipe/${id}`} />}
      actions={
        data.versions.length > 1 ? (
          <Spot name="versions.compare">
            <Button
              label={t('compare.title')}
              onPress={() =>
                router.push({
                  pathname: '/recipe/[id]/compare',
                  params: { id, from: versions[1]?.id ?? best?.id, to: versions[0]?.id },
                })
              }
            />
          </Spot>
        ) : null
      }
    >
      {data.variants.length > 1 ? (
        <View role="radiogroup" aria-label={t('recipe.variants')} style={styles.variants}>
          {data.variants.map((row) => (
            <Chip
              key={row.id}
              single
              label={nameOf(row)}
              selected={row.id === variant.id}
              onPress={() => router.setParams({ variant: row.id })}
            />
          ))}
        </View>
      ) : null}
      <View>
        {versions.map((version, index) => (
          <VersionRow
            key={version.id}
            isFirst={index === 0}
            version={version}
            changed={changesOf(version)}
            isBest={version.id === best?.id}
            onOpen={() =>
              router.dismissTo({
                pathname: '/recipe/[id]',
                params: { id, variant: variant.id, version: version.id },
              })
            }
            onPin={
              isWritable(data.library)
                ? () => void setBestVersion(db, variant, version.id)
                : undefined
            }
          />
        ))}
      </View>
    </Screen>
  );
}

function VersionRow({
  isFirst,
  version,
  changed,
  isBest,
  onOpen,
  onPin,
}: {
  isFirst: boolean;
  version: RecipeVersion;
  changed: ReturnType<typeof changesBetween>;
  isBest: boolean;
  onOpen: () => void;
  onPin?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const star = (
    <IconButton
      icon={isBest ? 'star' : 'starOutline'}
      kind={isBest ? 'selected' : 'quiet'}
      label={t(isBest ? 'recipe.best' : 'recipe.makeBest')}
      aria-pressed={isBest}
      disabled={!onPin}
      onPress={onPin}
    />
  );
  return (
    <View style={[styles.row, { borderBottomColor: colors.rowLine }]}>
      <Pressable role="link" onPress={onOpen} style={styles.main}>
        <View style={styles.head}>
          <Text variant="listTitle">{t('recipe.version', { number: version.number })}</Text>
          <Text variant="meta" color="inkMuted">
            {formatDate(version.createdAt)}
          </Text>
          {version.isMinor ? <Tag kind="quiet" label={t('compare.minor')} /> : null}
          <OriginTag origin={version.origin} />
        </View>
        {version.changeNote ? <Text color="inkMuted">{version.changeNote}</Text> : null}
        {changed.changes.length > 0 ? (
          <ChangeList {...changed} />
        ) : version.parentVersionId === null ? (
          <Text color="inkMuted">{t('compare.first')}</Text>
        ) : null}
      </Pressable>
      {isFirst && onPin ? <Spot name="versions.best">{star}</Spot> : star}
    </View>
  );
}

const styles = StyleSheet.create({
  variants: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', gap: space.md, paddingVertical: space.lg, borderBottomWidth: 1 },
  main: { flex: 1, gap: space.sm },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
});
