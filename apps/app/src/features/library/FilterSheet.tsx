import { dietTags } from '@kirja/contracts';
import { formatDuration, minuteStops, recipeSorts, sourcesOf, timeHistogram } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { useActiveHousehold, useTasters } from '@/features/household/use-household';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, RangeSlider, Select, Sheet, Switch, Tabs } from '@/ui';
import { useLibrary } from './LibraryProvider';

const difficulties = ['easy', 'medium', 'hard'] as const;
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

/** Completes the last of several names with commas in between. */
function LastWordSuggestions({ text, onPick }: { text: string; onPick: (text: string) => void }) {
  const start = text.lastIndexOf(',') + 1;
  return (
    <IngredientSuggestions
      onlyUsed
      text={text.slice(start).trim()}
      onPick={(name) => onPick(`${text.slice(0, start)}${start > 0 ? ' ' : ''}${name}`)}
    />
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
  const last = minuteStops.length - 1;
  const stopIndex = (value: number | null, fallback: number) => {
    const index = value === null ? -1 : minuteStops.findIndex((stop) => stop >= value);
    return index < 0 ? fallback : index;
  };
  const low = stopIndex(filter.minMinutes, 0);
  const high = Math.max(low + 1, stopIndex(filter.maxMinutes, last));
  const duration = (stop: number) => formatDuration(minuteStops[stop]! * 60, i18n.language);
  const stopText = (stop: number) =>
    stop === 0
      ? t('filter.noTime')
      : stop === last
        ? t('filter.orLonger', { time: duration(stop) })
        : duration(stop);
  const timeText =
    low === 0 && high === last
      ? t('filter.any')
      : low === 0
        ? t('filter.upTo', { time: duration(high) })
        : high === last
          ? t('filter.from', { time: duration(low) })
          : t('filter.between', { from: duration(low), to: duration(high) });
  return (
    <View style={styles.form}>
      <Select
        label={t('filter.sort')}
        value={state.sort}
        options={recipeSorts.map((value) => ({ value, label: t(`sort.${value}`) }))}
        onChange={state.setSort}
      />
      <Field label={`${t('filter.time')}: ${timeText}`}>
        <RangeSlider
          label={t('filter.time')}
          stops={minuteStops.length}
          low={low}
          high={high}
          counts={timeHistogram(inLibrary)}
          textOf={stopText}
          onChange={(from, to) =>
            changeFilter({
              minMinutes: from === 0 ? null : minuteStops[from]!,
              maxMinutes: to === minuteStops.length - 1 ? null : minuteStops[to]!,
            })
          }
        />
      </Field>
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
      <Switch
        label={t('filter.inSeason')}
        value={filter.inSeason}
        onChange={(inSeason) => changeFilter({ inSeason })}
      />
      <Input
        label={t('filter.with')}
        value={withText}
        autoCapitalize="none"
        onChangeText={(text) => {
          setWithText(text);
          changeFilter({ withIngredients: toWords(text) });
        }}
      />
      <LastWordSuggestions
        text={withText}
        onPick={(text) => {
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
      <LastWordSuggestions
        text={withoutText}
        onPick={(text) => {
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
          kind="primary"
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
