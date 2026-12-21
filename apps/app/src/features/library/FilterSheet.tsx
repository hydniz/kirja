import { dietTags } from '@kirja/contracts';
import { formatDuration, recipeSorts, sourcesOf } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useActiveHousehold, useTasters } from '@/features/household/use-household';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, Sheet, Switch, Tabs } from '@/ui';
import { useLibrary } from './LibraryProvider';

const difficulties = ['easy', 'medium', 'hard'] as const;
const minutes = [15, 30, 60, 120] as const;
const ratings = [3, 4, 5] as const;

const toggle = <T,>(list: readonly T[], value: T): T[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
const toWords = (text: string) =>
  text
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);

export function FilterSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('filter.title')}>
      {open ? <Filters onClose={onClose} /> : null}
    </Sheet>
  );
}

function Filters({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const state = useLibrary();
  const { filter, changeFilter, inLibrary, recipes } = state;
  const household = useActiveHousehold();
  const tasters = useTasters(household?.id ?? '') ?? [];
  const tags = [...new Set(inLibrary.flatMap((recipe) => recipe.tags))].sort();
  const sources = sourcesOf(inLibrary);
  const [withText, setWithText] = useState(filter.withIngredients.join(', '));
  const [withoutText, setWithoutText] = useState(filter.withoutIngredients.join(', '));
  return (
    <View style={styles.form}>
      <Field label={t('filter.sort')}>
        <Tabs
          label={t('filter.sort')}
          value={state.sort}
          options={recipeSorts.map((value) => ({ value, label: t(`sort.${value}`) }))}
          onChange={state.setSort}
        />
      </Field>
      <Chips label={t('filter.time')}>
        {minutes.map((value) => (
          <Chip
            key={value}
            label={formatDuration(value * 60, i18n.language)}
            selected={filter.maxMinutes === value}
            onPress={() => changeFilter({ maxMinutes: filter.maxMinutes === value ? null : value })}
          />
        ))}
      </Chips>
      <Chips label={t('difficulty.title')}>
        {difficulties.map((value) => (
          <Chip
            key={value}
            label={t(`difficulty.${value}`)}
            selected={filter.difficulties.includes(value)}
            onPress={() => changeFilter({ difficulties: toggle(filter.difficulties, value) })}
          />
        ))}
      </Chips>
      <Chips label={t('filter.diet')}>
        {dietTags.map((value) => (
          <Chip
            key={value}
            label={t(`diet.${value}`)}
            selected={filter.dietTags.includes(value)}
            onPress={() => changeFilter({ dietTags: toggle(filter.dietTags, value) })}
          />
        ))}
      </Chips>
      <Input
        label={t('filter.with')}
        value={withText}
        autoCapitalize="none"
        onChangeText={(text) => {
          setWithText(text);
          changeFilter({ withIngredients: toWords(text) });
        }}
      />
      <Input
        label={t('filter.without')}
        value={withoutText}
        autoCapitalize="none"
        onChangeText={(text) => {
          setWithoutText(text);
          changeFilter({ withoutIngredients: toWords(text) });
        }}
      />
      <Chips label={t('filter.rating')}>
        {ratings.map((value) => (
          <Chip
            key={value}
            label={t('filter.ratingFrom', { rating: value })}
            selected={filter.minRating === value}
            onPress={() => changeFilter({ minRating: filter.minRating === value ? null : value })}
          />
        ))}
      </Chips>
      <Field label={t('filter.cooked')}>
        <Tabs
          label={t('filter.cooked')}
          value={filter.cooked}
          options={[
            { value: 'all', label: t('filter.any') },
            { value: 'never', label: t('filter.never') },
            { value: 'not_recently', label: t('filter.longAgo') },
          ]}
          onChange={(cooked) => changeFilter({ cooked })}
        />
      </Field>
      {tasters.length > 0 ? (
        <>
          <Chips label={t('filter.fitsFor')}>
            {tasters.map(({ id, name }) => (
              <Chip
                key={id}
                label={name}
                selected={filter.fitsFor.includes(id)}
                onPress={() =>
                  changeFilter({
                    fitsFor: filter.fitsFor.includes(id)
                      ? filter.fitsFor.filter((other) => other !== id)
                      : [...filter.fitsFor, id],
                  })
                }
              />
            ))}
          </Chips>
          <Chips label={t('filter.likedBy')}>
            {tasters.map(({ id, name }) => (
              <Chip
                key={id}
                label={name}
                selected={filter.likedBy === id}
                onPress={() => changeFilter({ likedBy: filter.likedBy === id ? null : id })}
              />
            ))}
          </Chips>
          <Chips label={t('filter.notDislikedBy')}>
            {tasters.map(({ id, name }) => (
              <Chip
                key={id}
                label={name}
                selected={filter.notDislikedBy === id}
                onPress={() =>
                  changeFilter({ notDislikedBy: filter.notDislikedBy === id ? null : id })
                }
              />
            ))}
          </Chips>
        </>
      ) : null}
      {sources.length > 0 ? (
        <Chips label={t('filter.source')}>
          {sources.map((source) => (
            <Chip
              key={source}
              label={source}
              selected={filter.sources.includes(source)}
              onPress={() => changeFilter({ sources: toggle(filter.sources, source) })}
            />
          ))}
        </Chips>
      ) : null}
      {tags.length > 0 ? (
        <Chips label={t('filter.tags')}>
          {tags.map((tag) => (
            <Chip
              key={tag}
              label={tag}
              selected={filter.tags.includes(tag)}
              onPress={() => changeFilter({ tags: toggle(filter.tags, tag) })}
            />
          ))}
        </Chips>
      ) : null}
      <Field label={t('filter.origin')}>
        <Tabs
          label={t('filter.origin')}
          value={filter.origin}
          options={[
            { value: 'all', label: t('filter.any') },
            { value: 'without_ai', label: t('filter.withoutAi') },
            { value: 'humans', label: t('filter.humans') },
          ]}
          onChange={(origin) => changeFilter({ origin })}
        />
      </Field>
      <Switch
        label={t('filter.allLanguages')}
        value={state.showAllLanguages}
        onChange={state.setShowAllLanguages}
      />
      <View style={styles.buttons}>
        <Button
          size="large"
          label={t('filter.reset')}
          onPress={() => {
            setWithText('');
            setWithoutText('');
            state.resetFilter();
            state.setShowAllLanguages(false);
          }}
        />
        <Button
          size="large"
          grow
          kind="strong"
          label={t('filter.show', { count: recipes.length })}
          onPress={onClose}
        />
      </View>
    </View>
  );
}

function Chips({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Field label={label}>
      <View style={styles.chips}>{children}</View>
    </Field>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  buttons: { flexDirection: 'row', gap: space.md },
});
