import { formatDuration, type RecipeFilter } from '@kirja/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ask, AskError } from '@/features/ai/ask';
import { useServerFeatures } from '@/features/ai/features';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';
import { describeFilter, type FilterWords } from './describe-filter';
import { useLibrary } from './LibraryProvider';
import { filterFrom, isSentence } from './word-search';

type State =
  | { status: 'asking' | 'nothing'; text: string }
  | { status: 'failed'; text: string; code: string }
  /** What was set, until someone changes the filter. */
  | { status: 'done'; text: string; filter: RecipeFilter };

/** Turns a whole sentence in the search field into filters, which stay visible and changeable. */
export function WordSearch() {
  const { t, i18n } = useTranslation();
  const { api: client } = useApp();
  const features = useServerFeatures();
  const { filter, changeFilter, resetFilter, categories, inLibrary } = useLibrary();
  const wordsFor = useFilterWords();
  const [state, setState] = useState<State | null>(null);
  const latest = useRef('');
  const text = filter.search.trim();
  if (state?.status === 'done' && isSame(state.filter, filter)) {
    return (
      <View style={styles.row}>
        <Text variant="small" color="positive" role="status" style={styles.text}>
          {t('filter.set', { what: describeFilter(filter, wordsFor).join(', ') })}
        </Text>
        <Button label={t('filter.reset')} onPress={resetFilter} />
      </View>
    );
  }
  if (!features?.can.search || !isSentence(text)) return null;

  async function translate() {
    const used = new Set(inLibrary.flatMap((recipe) => recipe.categoryIds));
    const offered = categories.offered.filter(({ id }) => used.has(id)).slice(0, 200);
    latest.current = text;
    setState({ text, status: 'asking' });
    try {
      const answer = await ask(client, 'search_words', {
        text: text.slice(0, 300),
        categories: offered.map((category) => ({
          key: category.key,
          name: categories.nameOf(category),
        })),
        language: i18n.language,
      });
      // Asked for something else meanwhile, or the words were changed by hand.
      if (latest.current !== text) return;
      const found = filterFrom(answer, offered);
      // Nothing understood: the words stay, so that they can be changed.
      if (describeFilter(found, wordsFor).length === 0)
        return setState({ text, status: 'nothing' });
      changeFilter((now) => (now.search.trim() === text ? found : {}));
      setState({ text, status: 'done', filter: found });
    } catch (error) {
      const code = error instanceof AskError ? error.code : 'ai_failed';
      if (latest.current === text) setState({ text, status: 'failed', code });
    }
  }
  const current = state?.text === text ? state : null;
  const isAsking = current?.status === 'asking';
  return (
    <View style={styles.row}>
      <Button
        icon="filter"
        label={t(isAsking ? 'filter.reading' : 'filter.fromWords')}
        busy={isAsking}
        onPress={() => void translate()}
      />
      {current?.status === 'failed' ? (
        <Text variant="small" color="danger" role="alert">
          {t(aiErrorKey(current.code))}
        </Text>
      ) : current?.status === 'nothing' ? (
        <Text variant="small" color="inkMuted" role="status" style={styles.text}>
          {t('filter.nothingFound')}
        </Text>
      ) : null}
    </View>
  );
}

const isSame = (a: RecipeFilter, b: RecipeFilter) => JSON.stringify(a) === JSON.stringify(b);

function useFilterWords(): FilterWords {
  const { t, i18n } = useTranslation();
  const { categories } = useLibrary();
  const duration = (minutes: number) => formatDuration(minutes * 60, i18n.language);
  return {
    time: (from, to) =>
      from === null
        ? t('filter.upTo', { time: duration(to!) })
        : to === null
          ? t('filter.from', { time: duration(from) })
          : t('filter.between', { from: duration(from), to: duration(to) }),
    diet: (tag) => t(`diet.${tag}`),
    difficulty: (value) => t(`difficulty.${value}`),
    category: (id) => {
      const category = categories.offered.find((entry) => entry.id === id);
      return category ? categories.nameOf(category) : null;
    },
    rating: (from) => `${t('filter.rating')} ${t('filter.ratingFrom', { rating: from })}`,
    with: t('filter.with'),
    without: t('filter.without'),
    never: t('filter.never'),
    longAgo: t('filter.longAgo'),
    inSeason: t('filter.inSeason'),
  };
}

const styles = StyleSheet.create({
  text: { flexShrink: 1 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
  },
});
