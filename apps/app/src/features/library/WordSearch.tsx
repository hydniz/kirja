import { api, type AiResult } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { aiErrorKey, startErrorCode, useAiJob } from '@/features/ai/use-ai-job';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';
import { useLibrary } from './LibraryProvider';
import { filterFrom, isSentence } from './word-search';

/** Turns a whole sentence in the search field into filters, which stay visible and changeable. */
export function WordSearch() {
  const { t, i18n } = useTranslation();
  const { api: client } = useApp();
  const features = useServerFeatures();
  const { filter, changeFilter, categories, inLibrary } = useLibrary();
  const [asked, setAsked] = useState<{ text: string; jobId: string | null } | null>(null);
  const [refused, setRefused] = useState<{ text: string; code: string } | null>(null);
  const text = filter.search.trim();
  // An answer to words that were changed meanwhile is of no use.
  const isCurrent = asked?.text === text;
  const state = useAiJob(isCurrent ? (asked?.jobId ?? null) : null);
  const answer = state?.status === 'done' ? (state.job.result as AiResult<'search_words'>) : null;

  const used = new Set(inLibrary.flatMap((recipe) => recipe.categoryIds));
  const offered = categories.offered.filter(({ id }) => used.has(id));

  useEffect(() => {
    if (!answer) return;
    changeFilter(filterFrom(answer, offered));
    setAsked(null);
    // Applied once per answer, the filter belongs to the person from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answer]);

  if (!features?.ai || !isSentence(text)) return null;

  async function ask() {
    setAsked({ text, jobId: null });
    setRefused(null);
    try {
      const { id } = await client.call(api.startAiJob, {
        body: {
          task: 'search_words',
          input: {
            text: text.slice(0, 300),
            categories: offered
              .slice(0, 200)
              .map((category) => ({ key: category.key, name: categories.nameOf(category) })),
            language: i18n.language,
          },
        },
      });
      setAsked({ text, jobId: id });
    } catch (error) {
      setAsked(null);
      setRefused({ text, code: startErrorCode(error) });
    }
  }
  const failed =
    state?.status === 'failed' ? state.error : refused?.text === text ? refused.code : null;
  const isAsking = isCurrent && !failed;
  return (
    <View style={styles.row}>
      <Button
        icon="filter"
        label={t(isAsking ? 'filter.reading' : 'filter.fromWords')}
        disabled={isAsking}
        onPress={() => void ask()}
      />
      {failed ? (
        <Text variant="small" color="accent" role="alert">
          {t(aiErrorKey(failed))}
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
