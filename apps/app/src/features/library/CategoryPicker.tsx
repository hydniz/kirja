import { facets, normalize } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, Sheet } from '@/ui';
import { CategoryForm } from './CategoryForm';
import { useCategories } from './use-libraries';

interface CategoryPickerProps {
  open: boolean;
  onClose: () => void;
  selected: readonly string[];
  onChange: (ids: string[]) => void;
}

/** Chooses categories, grouped by facet. New ones can be added on the way. */
export function CategoryPicker({ open, onClose, selected, onChange }: CategoryPickerProps) {
  const { t } = useTranslation();
  const categories = useCategories();
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const wanted = normalize(search);
  const matching = (categories?.offered ?? []).filter(({ id, names }) =>
    wanted === ''
      ? true
      : [names.de, names.en].some((name) => normalize(name).includes(wanted)) ||
        selected.includes(id),
  );
  return (
    <>
      <Sheet open={open && !creating} onClose={onClose} title={t('categories.title')}>
        <View style={styles.content}>
          <Input
            label={t('recipes.search')}
            hideLabel
            icon="search"
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />
          {facets.map((facet) => {
            const own = matching.filter((category) => category.facet === facet);
            if (own.length === 0) return null;
            return (
              <Field key={facet} label={t(`facet.${facet}`)}>
                <View style={styles.chips}>
                  {own.map((category) => {
                    const isSelected = selected.includes(category.id);
                    return (
                      <Chip
                        key={category.id}
                        label={categories!.nameOf(category)}
                        selected={isSelected}
                        onPress={() =>
                          onChange(
                            isSelected
                              ? selected.filter((id) => id !== category.id)
                              : [...selected, category.id],
                          )
                        }
                      />
                    );
                  })}
                </View>
              </Field>
            );
          })}
          <View style={styles.buttons}>
            <Button
              size="large"
              icon="plus"
              label={t('recipes.new')}
              onPress={() => setCreating(true)}
            />
            <Button size="large" grow kind="primary" label={t('common.done')} onPress={onClose} />
          </View>
        </View>
      </Sheet>
      <CategoryForm
        open={open && creating}
        category={null}
        initialName={search.trim()}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setSearch('');
          onChange([...selected, id]);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  buttons: { flexDirection: 'row', gap: space.md },
});
