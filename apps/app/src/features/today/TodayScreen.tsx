import { addDays, bySlot, formatNumber } from '@kirja/core';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTasters } from '@/features/household/use-household';
import { useCookingElsewhere } from '@/features/cook/use-draft';
import { Photo } from '@/features/photos/Photo';
import { Conflicts } from '@/features/plan/Conflicts';
import { conflictsOf, useMeals, useShopper, type PlannedMeal } from '@/features/plan/use-plan';
import { round } from '@/features/recipes/servings';
import { useCookable, useIngredientFacts } from '@/features/recipes/use-recipe';
import { AheadHint } from '@/features/reminders/AheadHint';
import { useShopping } from '@/features/shopping/use-shopping';
import { formatDayLong } from '@/lib/format';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Button, ListRow, Notice, Screen, Section, Text } from '@/ui';
import { markStarted } from './start';

const NOTHING = {};

/** The first page of the simple view: what there is to eat, large, and the two ways on. */
export function TodayScreen() {
  const { t } = useTranslation();
  const today = useToday();
  const tomorrow = addDays(today, 1);
  const meals = useMeals(today, tomorrow);
  const shopping = useShopping(null, NOTHING);
  const elsewhere = useCookingElsewhere();
  useEffect(markStarted, []);
  if (!meals) return null;
  const on = (date: string) =>
    meals.filter(({ entry }) => entry.date === date).sort((a, b) => bySlot(a.entry, b.entry));
  const now = on(today);
  const next = on(tomorrow);
  const open = shopping?.groups.reduce((sum, { items }) => sum + items.length, 0);
  return (
    <Screen
      title={t('nav.today')}
      help={t('today.help')}
      actions={
        <Button icon="person" label={t('nav.settings')} onPress={() => router.push('/settings')} />
      }
    >
      <Text color="inkMuted">{formatDayLong(today)}</Text>
      {elsewhere ? (
        <Notice text={t('cook.elsewhere', { title: elsewhere.title })}>
          <Button
            label={t('cook.goOn')}
            onPress={() =>
              router.push({
                pathname: '/cook/[id]',
                params: { id: elsewhere.recipeId, version: elsewhere.versionId },
              })
            }
          />
        </Notice>
      ) : null}
      {now.length === 0 ? (
        <View style={styles.empty}>
          <Text variant="heading" role="none">
            {t('today.nothing')}
          </Text>
          <Button
            size="large"
            kind="primary"
            label={t('today.find')}
            onPress={() => router.navigate('/')}
          />
        </View>
      ) : (
        now.map((meal) => <Dish key={meal.entry.id} meal={meal} />)
      )}
      <AheadHint />
      {next.length > 0 ? (
        <Section title={t('today.tomorrow')}>
          <View>
            {next.map(({ entry, version }) => (
              <ListRow
                key={entry.id}
                label={version?.title ?? entry.recipeTitle}
                detail={t(`plan.slots.${entry.slot}`)}
                onPress={version ? () => router.push(`/recipe/${entry.recipeId}`) : undefined}
              />
            ))}
          </View>
        </Section>
      ) : null}
      <View>
        <ListRow icon="recipes" label={t('nav.recipes')} onPress={() => router.navigate('/')} />
        <ListRow
          icon="shopping"
          label={t('nav.shopping')}
          detail={
            open === undefined
              ? undefined
              : open > 0
                ? t('today.open', { count: open })
                : t('today.nothingToBuy')
          }
          onPress={() => router.navigate('/shopping')}
        />
      </View>
    </Screen>
  );
}

function Dish({ meal }: { meal: PlannedMeal }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const tasters = useTasters(useShopper()?.householdId ?? '') ?? [];
  const factsOf = useIngredientFacts();
  const recipes = useCookable();
  const { entry, version, coverMediaId } = meal;
  const title = version?.title ?? entry.recipeTitle;
  const dislikedBy = recipes?.find(({ id }) => id === entry.recipeId)?.dislikedBy ?? [];
  const look = () =>
    router.push({
      pathname: '/recipe/[id]',
      params: { id: entry.recipeId, ...(version ? { version: version.id } : {}) },
    });
  return (
    <View style={[styles.dish, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <Pressable role="link" aria-label={title} disabled={!version} onPress={look}>
        <Photo
          mediaId={coverMediaId}
          size="960"
          title={title}
          letterSize={64}
          style={styles.photo}
        />
      </Pressable>
      <View style={styles.text}>
        <Text variant="title" role="heading" aria-level={2}>
          {title}
        </Text>
        <Text color="inkMuted">
          {[
            t(`plan.slots.${entry.slot}`),
            t('recipe.servings', {
              count: Math.ceil(entry.servings),
              amount: formatNumber(round(entry.servings), i18n.language, true),
            }),
            entry.isLeftoverMeal ? t('plan.leftover') : '',
          ]
            .filter(Boolean)
            .join(', ')}
        </Text>
        {entry.note ? <Text>{entry.note}</Text> : null}
        <Conflicts
          conflicts={conflictsOf(version, tasters, entry.tasterIds, dislikedBy, factsOf)}
        />
        {version ? (
          <View style={styles.buttons}>
            {entry.isLeftoverMeal ? null : (
              <Button
                size="large"
                kind="primary"
                label={t('today.cook')}
                onPress={() =>
                  router.push({
                    pathname: '/cook/[id]',
                    params: {
                      id: entry.recipeId,
                      version: version.id,
                      servings: String(entry.servings),
                    },
                  })
                }
              />
            )}
            <Button size="large" label={t('today.look')} onPress={look} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'flex-start', gap: space.lg, paddingVertical: space.lg },
  dish: { borderWidth: 1, borderRadius: radius.sheet, overflow: 'hidden' },
  photo: { width: '100%', height: 200 },
  text: { gap: space.md, padding: space.lg },
  buttons: { gap: space.sm },
});
