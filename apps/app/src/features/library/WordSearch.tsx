import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ask, AskError } from '@/features/ai/ask';
import { useServerFeatures } from '@/features/ai/features';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';
import { useLibrary } from './LibraryProvider';
import { filterFrom, isSentence } from './word-search';

type State = { text: string; status: 'asking' } | { text: string; status: 'failed'; code: string };

/** Turns a whole sentence in the search field into filters, which stay visible and changeable. */
export function WordSearch() {
  const { t, i18n } = useTranslation();
  const { api: client } = useApp();
  const features = useServerFeatures();
  const { filter, changeFilter, categories, inLibrary } = useLibrary();
  const [state, setState] = useState<State | null>(null);
  const latest = useRef('');
  const text = filter.search.trim();
  if (!features?.ai || !isSentence(text)) return null;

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
      changeFilter((now) => (now.search.trim() === text ? filterFrom(answer, offered) : {}));
      setState(null);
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
        disabled={isAsking}
        onPress={() => void translate()}
      />
      {current?.status === 'failed' ? (
        <Text variant="small" color="accent" role="alert">
          {t(aiErrorKey(current.code))}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.xl,
  },
});
