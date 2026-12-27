import type { Category } from '@kirja/contracts';
import { facets } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useActiveHousehold } from '@/features/household/use-household';
import { CategoryForm } from '@/features/library/CategoryForm';
import { useLibrary } from '@/features/library/LibraryProvider';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  Chip,
  IconButton,
  ListRow,
  Screen,
  Section,
  useSplitLayout,
} from '@/ui';

/** All categories with the number of recipes in the chosen library. */
export default function CategoriesScreen() {
  const { t } = useTranslation();
  const { db } = useApp();
  const split = useSplitLayout();
  const household = useActiveHousehold();
  const { categories, inLibrary, resetFilter, changeFilter } = useLibrary();
  const [isEditing, setEditing] = useState(false);
  const [form, setForm] = useState<Category | null | undefined>();
  const hidden = household?.hiddenCategoryKeys ?? [];
  const countOf = (id: string) =>
    inLibrary.filter((recipe) => recipe.categoryIds.includes(id)).length;

  function open(category: Category) {
    resetFilter();
    changeFilter({ categoryIds: [category.id] });
    if (!split) router.dismissTo('/');
  }
  const toggle = (key: string) =>
    household &&
    void db.write((tx) =>
      tx.update('households', household.id, {
        hiddenCategoryKeys: hidden.includes(key)
          ? hidden.filter((other) => other !== key)
          : [...hidden, key],
      }),
    );
  return (
    <Screen
      title={t('categories.title')}
      before={<BackButton />}
      actions={
        <Button
          kind={isEditing ? 'primary' : 'outline'}
          label={t(isEditing ? 'common.done' : 'common.edit')}
          onPress={() => setEditing(!isEditing)}
        />
      }
    >
      {isEditing ? (
        <View style={styles.start}>
          <Button icon="plus" label={t('categories.new')} onPress={() => setForm(null)} />
        </View>
      ) : null}
      {facets.map((facet) => {
        const own = (isEditing ? categories.all : categories.offered).filter(
          (category) => category.facet === facet,
        );
        if (own.length === 0) return null;
        return (
          <Section key={facet} title={t(`facet.${facet}`)}>
            <View>
              {own.map((category) => {
                const name = categories.nameOf(category);
                if (!isEditing) {
                  return (
                    <ListRow
                      key={category.id}
                      label={name}
                      value={countOf(category.id) > 0 ? String(countOf(category.id)) : undefined}
                      onPress={() => open(category)}
                    />
                  );
                }
                return (
                  <ListRow key={category.id} label={name}>
                    {category.householdId ? (
                      <IconButton
                        kind="quiet"
                        icon="edit"
                        label={`${t('common.edit')}, ${name}`}
                        caption={t('common.edit')}
                        onPress={() => setForm(category)}
                      />
                    ) : (
                      <Chip
                        label={t('categories.hide')}
                        selected={hidden.includes(category.key)}
                        onPress={() => toggle(category.key)}
                      />
                    )}
                  </ListRow>
                );
              })}
            </View>
          </Section>
        );
      })}
      <CategoryForm
        open={form !== undefined}
        category={form ?? null}
        onClose={() => setForm(undefined)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ start: { alignItems: 'flex-start', gap: space.md } });
