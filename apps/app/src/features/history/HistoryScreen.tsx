import { addDays, formatNumber } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLive } from '@/data/use-live';
import { useMembers, useTasters } from '@/features/household/use-household';
import { Photo } from '@/features/photos/Photo';
import { DishPicker } from '@/features/plan/DishPicker';
import { useShopper } from '@/features/plan/use-plan';
import { round } from '@/features/recipes/servings';
import { useCookable } from '@/features/recipes/use-recipe';
import { formatDayLong, formatMonth } from '@/lib/format';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Spot, BackButton, Button, Chip, Icon, IconButton, Screen, Sheet, Text } from '@/ui';
import { LogSheet } from './LogSheet';
import { eatenBy, loadHistory, type CookedMeal } from './queries';

const firstOf = (date: string) => `${date.slice(0, 7)}-01`;

/** What was really cooked and who ate it, one month at a time. */
export function HistoryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const today = useToday();
  const shopper = useShopper();
  const householdId = shopper?.householdId ?? '';
  const tasters = useTasters(householdId) ?? [];
  const members = useMembers(householdId) ?? [];
  const recipes = useCookable();
  const [chosen, setChosen] = useState<string | null>(null);
  const [eater, setEater] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const month = chosen ?? firstOf(today);
  const next = firstOf(addDays(month, 31));
  const all = useLive(
    ['history', householdId, shopper?.userId, shopper?.language, month, today],
    async (orm) => (shopper ? loadHistory(orm, shopper, month, next, today) : null),
  );
  const days = all ? eatenBy(all, eater) : null;
  const open = all?.flatMap((day) => day.cooked).find(({ session }) => session.id === openId);
  const cookOf = ({ session }: CookedMeal) =>
    members.length > 1
      ? members.find((member) => member.userId === session.userId)?.displayName
      : undefined;
  const log = (id: string, params: Record<string, string>) =>
    router.push({ pathname: '/recipe/[id]/log', params: { id, from: 'history', ...params } });
  return (
    <>
      <Screen
        title={t('history.title')}
        before={<BackButton fallback="/plan" />}
        actions={
          <Spot name="history.add">
            <Button icon="plus" label={t('history.add')} onPress={() => setAdding(true)} />
          </Spot>
        }
      >
        <View style={styles.month}>
          <IconButton
            icon="back"
            label={t('date.previousMonth')}
            onPress={() => setChosen(firstOf(addDays(month, -1)))}
          />
          <Text variant="bodyBold" aria-live="polite" style={styles.monthName}>
            {formatMonth(month)}
          </Text>
          <IconButton
            icon="forward"
            label={t('date.nextMonth')}
            disabled={next > today}
            onPress={() => setChosen(next)}
          />
        </View>
        {tasters.length > 1 ? (
          <Spot name="history.eaters">
            <View role="radiogroup" aria-label={t('cook.tasters')} style={styles.chips}>
              <Chip
                single
                label={t('history.everyone')}
                selected={eater === null}
                onPress={() => setEater(null)}
              />
              {tasters.map((taster) => (
                <Chip
                  key={taster.id}
                  single
                  label={taster.name}
                  selected={eater === taster.id}
                  onPress={() => setEater(taster.id)}
                />
              ))}
            </View>
          </Spot>
        ) : null}
        {days?.length === 0 ? <Text color="inkMuted">{t('history.empty')}</Text> : null}
        <View>
          {days?.map(({ date, cooked, onlyPlanned }) => (
            <View key={date} style={[styles.day, { borderTopColor: colors.line }]}>
              <Text
                variant="bodyBold"
                color={date === today ? 'accent' : 'ink'}
                role="heading"
                aria-level={2}
              >
                {formatDayLong(date)}
              </Text>
              {cooked.map((meal) => (
                <Cooked
                  key={meal.session.id}
                  meal={meal}
                  cook={cookOf(meal)}
                  onPress={() => setOpenId(meal.session.id)}
                />
              ))}
              {onlyPlanned.map((entry) => (
                <View key={entry.id} style={styles.row}>
                  <View style={styles.grow}>
                    <Text color="inkMuted">{entry.recipeTitle}</Text>
                    <Text variant="meta" color="inkMuted">
                      {t('history.onlyPlanned')}
                    </Text>
                  </View>
                  <Button
                    icon="check"
                    label={t('cook.cooked')}
                    onPress={() =>
                      log(entry.recipeId, {
                        date,
                        servings: String(entry.servings),
                        tasters: entry.tasterIds.join(','),
                        ...(entry.variantId ? { variant: entry.variantId } : {}),
                        ...(entry.versionId ? { version: entry.versionId } : {}),
                      })
                    }
                  />
                </View>
              ))}
            </View>
          ))}
        </View>
      </Screen>
      <LogSheet
        meal={open ?? null}
        cook={open && cookOf(open)}
        canRemove={open?.session.userId === shopper?.userId}
        onClose={() => setOpenId(null)}
      />
      <Sheet open={adding} onClose={() => setAdding(false)} title={t('history.add')}>
        <DishPicker
          recipes={recipes ?? []}
          onPick={(recipe) => {
            setAdding(false);
            log(recipe.id, { date: month === firstOf(today) ? today : addDays(next, -1) });
          }}
        />
      </Sheet>
    </>
  );
}

function Cooked({
  meal,
  cook,
  onPress,
}: {
  meal: CookedMeal;
  cook: string | undefined;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { session, title, eaters } = meal;
  const facts = [
    t('recipe.servings', {
      count: Math.ceil(session.servings),
      amount: formatNumber(round(session.servings), i18n.language, true),
    }),
    eaters.map((eater) => eater.name).join(', '),
    cook ? t('history.cookedBy', { name: cook }) : '',
  ].filter(Boolean);
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Photo
        mediaId={meal.photoIds[0] ?? meal.coverMediaId}
        size="320"
        title={title}
        letterSize={22}
        style={styles.photo}
      />
      <View style={styles.grow}>
        <Text variant="listTitle" numberOfLines={2}>
          {title}
        </Text>
        <View style={styles.facts}>
          {facts.map((fact) => (
            <Text key={fact} variant="meta" color="inkMuted">
              {fact}
            </Text>
          ))}
        </View>
        {session.notes ? (
          <Text variant="meta" color="inkMuted" numberOfLines={2}>
            {session.notes}
          </Text>
        ) : null}
      </View>
      {session.ratingOverall === null ? null : (
        <View
          role="img"
          aria-label={t('cook.stars', { count: session.ratingOverall })}
          style={styles.rating}
        >
          <Icon name="star" size={16} color="accent" />
          <Text variant="bodyBold">{session.ratingOverall}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 3 },
  month: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  monthName: { flex: 1, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  day: { borderTopWidth: 1, paddingTop: space.md, paddingBottom: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingVertical: space.sm,
  },
  pressed: { opacity: 0.6 },
  photo: { width: 56, height: 56, borderRadius: radius.control },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: 2 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
