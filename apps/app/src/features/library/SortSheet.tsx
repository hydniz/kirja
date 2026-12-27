import { facets, normalize } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { sortRecipes, type Sorting } from '@/features/recipes/store';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, Sheet, Text } from '@/ui';
import { CategoryForm } from './CategoryForm';
import { useLibrary } from './LibraryProvider';

interface SortSheetProps {
  open: boolean;
  onClose: () => void;
  /** Recipes that can be changed. */
  ids: readonly string[];
  onDone: () => void;
}

/** Gives all chosen recipes categories and tags at once. */
export function SortSheet({ open, onClose, ids, onDone }: SortSheetProps) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  return (
    <>
      <Sheet
        open={open && !creating}
        onClose={onClose}
        title={t('recipes.sortTitle', { count: ids.length })}
      >
        {open ? (
          <Choice key={created} ids={ids} onDone={onDone} onCreate={() => setCreating(true)} />
        ) : null}
      </Sheet>
      <CategoryForm
        open={open && creating}
        category={null}
        initialName=""
        onClose={() => setCreating(false)}
        onCreated={setCreated}
      />
    </>
  );
}

type Kind = keyof Sorting;

function Choice({
  ids,
  onDone,
  onCreate,
}: {
  ids: readonly string[];
  onDone: () => void;
  onCreate: () => void;
}) {
  const { t } = useTranslation();
  const { db } = useApp();
  const { all, archived, categories, setUndo } = useLibrary();
  const chosen = [...all, ...archived].filter((recipe) => ids.includes(recipe.id));
  const [search, setSearch] = useState('');
  const [newTag, setNewTag] = useState('');
  /** What was tapped: true gives it to all, false takes it from all. */
  const [changes, setChanges] = useState<Record<Kind, ReadonlyMap<string, boolean>>>({
    categoryIds: new Map(),
    tags: new Map(),
  });

  const countOf = (kind: Kind, value: string) =>
    chosen.filter((recipe) => recipe[kind].includes(value)).length;
  const isOn = (kind: Kind, value: string) =>
    changes[kind].get(value) ?? countOf(kind, value) === chosen.length;
  const change = (kind: Kind, value: string, on: boolean) =>
    setChanges((current) => ({ ...current, [kind]: new Map(current[kind]).set(value, on) }));
  const chip = (kind: Kind, value: string, name: string) => {
    const count = countOf(kind, value);
    const isPartly = count > 0 && count < chosen.length && !changes[kind].has(value);
    return (
      <Chip
        key={value}
        label={isPartly ? t('recipes.sortSome', { name, count }) : name}
        selected={isOn(kind, value)}
        onPress={() => change(kind, value, !isOn(kind, value))}
      />
    );
  };

  const wanted = normalize(search);
  const offered = categories.offered.filter(
    ({ id, names }) =>
      [names.de, names.en].some((name) => normalize(name).includes(wanted)) ||
      changes.categoryIds.has(id),
  );
  const tags = [...new Set([...all.flatMap((recipe) => recipe.tags), ...changes.tags.keys()])].sort(
    (a, b) => a.localeCompare(b),
  );
  const typed = newTag.trim().slice(0, 60);
  const addTag = () => {
    if (typed === '') return;
    // "schnell" and "Schnell" are the same tag for a reader.
    const known = tags.find((tag) => normalize(tag) === normalize(typed));
    change('tags', known ?? typed, true);
    setNewTag('');
  };

  async function save() {
    const pick = (on: boolean): Sorting => ({
      categoryIds: [...changes.categoryIds].filter(([, is]) => is === on).map(([id]) => id),
      tags: [
        ...[...changes.tags].filter(([, is]) => is === on).map(([tag]) => tag),
        ...(on && typed !== '' ? [typed] : []),
      ],
    });
    const takeBack = await sortRecipes(db, ids, pick(true), pick(false));
    setUndo({
      message: t('recipes.sorted', { count: ids.length }),
      undo: () => void takeBack(),
    });
    onDone();
  }

  const isChanged = changes.categoryIds.size + changes.tags.size > 0 || typed !== '';
  return (
    <View style={styles.content}>
      <Text variant="small" color="inkMuted">
        {t('recipes.sortHint')}
      </Text>
      <Input
        label={t('recipes.search')}
        hideLabel
        icon="search"
        value={search}
        onChangeText={setSearch}
        autoCorrect={false}
      />
      {facets.map((facet) => {
        const own = offered.filter((category) => category.facet === facet);
        if (own.length === 0) return null;
        return (
          <Field key={facet} label={t(`facet.${facet}`)}>
            <View style={styles.chips}>
              {own.map((category) => chip('categoryIds', category.id, categories.nameOf(category)))}
            </View>
          </Field>
        );
      })}
      <Field label={t('filter.tags')}>
        <View style={styles.chips}>{tags.map((tag) => chip('tags', tag, tag))}</View>
      </Field>
      <View style={styles.newTag}>
        <View style={styles.grow}>
          <Input
            label={t('recipes.newTag')}
            value={newTag}
            onChangeText={setNewTag}
            onSubmitEditing={addTag}
            autoCapitalize="none"
          />
        </View>
        <Button size="large" label={t('common.add')} disabled={typed === ''} onPress={addTag} />
      </View>
      <View style={styles.buttons}>
        <Button size="large" icon="plus" label={t('categories.add')} onPress={onCreate} />
        <Button
          size="large"
          grow
          kind="primary"
          label={t('common.save')}
          disabled={!isChanged}
          onPress={() => void save()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  newTag: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  grow: { flex: 1 },
  buttons: { flexDirection: 'row', gap: space.md },
});
