import type { EntityKey } from '@kirja/contracts';
import { desc } from 'drizzle-orm';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { rejectedChanges } from '@/data/schema';
import { useLive } from '@/data/use-live';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Notice, Sheet, Text } from '@/ui';
import { useApp } from './AppProvider';

type Area =
  | 'recipe'
  | 'photo'
  | 'ingredient'
  | 'cooking'
  | 'plan'
  | 'shopping'
  | 'pantry'
  | 'household'
  | 'settings';

const areas: Record<EntityKey, Area> = {
  households: 'household',
  householdMembers: 'household',
  libraries: 'household',
  userSettings: 'settings',
  tasters: 'household',
  categories: 'recipe',
  recipes: 'recipe',
  recipeVariants: 'recipe',
  recipeVersions: 'recipe',
  recipeTranslations: 'recipe',
  variantTranslations: 'recipe',
  recipeCategories: 'recipe',
  versionNutrition: 'recipe',
  media: 'photo',
  recipeMedia: 'photo',
  ingredients: 'ingredient',
  cookSessions: 'cooking',
  tasterFeedback: 'cooking',
  sessionMedia: 'photo',
  timers: 'cooking',
  bookmarks: 'recipe',
  cookDrafts: 'cooking',
  menus: 'plan',
  mealPlanEntries: 'plan',
  mealWishes: 'plan',
  shoppingLists: 'shopping',
  shoppingItems: 'shopping',
  pantryItems: 'pantry',
  stores: 'shopping',
};

const reasons = ['forbidden', 'not_found', 'conflict', 'validation_failed'] as const;

/** What a person called the thing, when it has a name. */
function nameOf(row: Record<string, unknown>): string | null {
  const name = [row.title, row.name, row.text].find((value) => typeof value === 'string' && value);
  return (name as string | undefined) ?? null;
}

/** Changes the server refused: what they were about and why. */
export function RejectedChanges() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const [open, setOpen] = useState(false);
  const rejected = useLive(['rejected'], (orm) =>
    orm.select().from(rejectedChanges).orderBy(desc(rejectedChanges.id)),
  );
  if (!rejected || rejected.length === 0) return null;

  const dismiss = () => {
    setOpen(false);
    void db.write(async (tx) => {
      await tx.orm.delete(rejectedChanges);
      tx.touch('rejected_changes');
    });
  };
  return (
    <Notice text={t('sync.rejected', { count: rejected.length })}>
      <Button label={t('sync.show')} onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={t('sync.rejectedTitle')}>
        <View style={styles.sheet}>
          <Text color="inkMuted">{t('sync.rejectedText')}</Text>
          <View>
            {rejected.map(({ id, entity, row, code }) => {
              const area = t(`sync.areas.${areas[entity as EntityKey]}`);
              const name = nameOf(row);
              const reason = reasons.find((known) => known === code) ?? 'other';
              return (
                <View key={id} style={[styles.row, { borderBottomColor: colors.rowLine }]}>
                  <Text variant="bodyBold">{name ? `${area}: ${name}` : area}</Text>
                  <Text variant="small" color="inkMuted">
                    {t(`sync.reasons.${reason}`)}
                  </Text>
                </View>
              );
            })}
          </View>
          <Button size="large" kind="primary" label={t('common.ok')} onPress={dismiss} />
        </View>
      </Sheet>
    </Notice>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.md, paddingTop: space.xs },
  row: { gap: space.xs, paddingVertical: space.sm, borderBottomWidth: 1 },
});
