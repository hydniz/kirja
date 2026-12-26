import { api, type AiResult, type Ingredient } from '@kirja/contracts';
import { duplicatePairs, isBuiltIn, namesOf, type DuplicatePair } from '@kirja/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { aiErrorKey, startErrorCode } from '@/features/ai/error-codes';
import { useAiJob } from '@/features/ai/use-ai-job';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { readPreference, writePreference } from '@/lib/preferences';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Sheet, Text } from '@/ui';
import { mergeIngredients } from './store';

const SEPARATE = 'catalog:separate';
const MOST = 300;

export type TakeBack = () => Promise<void>;
type NameOf = (names: { de: string | null; en: string | null }) => string;

interface DuplicatesSheetProps {
  open: boolean;
  own: readonly Ingredient[];
  nameOf: NameOf;
  /** With what takes every merge back, the last one first. */
  onClose: (merges: TakeBack[]) => void;
}

/** Own ingredients that mean the same, each merged or left alone by a person. */
export function DuplicatesSheet({ open, own, nameOf, onClose }: DuplicatesSheetProps) {
  const { t } = useTranslation();
  const [merges, setMerges] = useState<TakeBack[]>([]);
  function close() {
    onClose(merges);
    setMerges([]);
  }
  return (
    <Sheet open={open} onClose={close} title={t('catalog.duplicates')}>
      {open ? (
        <Pairs
          own={own}
          nameOf={nameOf}
          onMerged={(takeBack) => setMerges((now) => [takeBack, ...now])}
        />
      ) : null}
      <Button size="large" kind="strong" label={t('common.done')} onPress={close} />
    </Sheet>
  );
}

/** Pairs somebody wants to keep apart, so that nobody is asked twice. */
function keptApart(): string[] {
  try {
    return JSON.parse(readPreference(SEPARATE) ?? '[]') as string[];
  } catch {
    return [];
  }
}
const keyOf = ({ from, into }: DuplicatePair) =>
  [from.id, isBuiltIn(into) ? into.key : into.id].sort().join(' ');

function Pairs({
  own,
  nameOf,
  onMerged,
}: Pick<DuplicatesSheetProps, 'own' | 'nameOf'> & { onMerged: (takeBack: TakeBack) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { api: client, db } = useApp();
  const shopper = useShopper();
  const features = useServerFeatures();
  const [asked] = useState(() => ({
    names: own
      .map((entry) => nameOf(entry.names).slice(0, 120))
      .filter(Boolean)
      .slice(0, MOST),
    language: shopper?.language ?? 'en',
  }));
  const [jobId, setJobId] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [apart, setApart] = useState(keptApart);
  const [busy, setBusy] = useState(false);
  const state = useAiJob(jobId);
  const isAsking = features?.ai === true && asked.names.length > 0;

  useEffect(() => {
    if (!isAsking) return;
    let stopped = false;
    client.call(api.startAiJob, { body: { task: 'find_duplicates', input: asked } }).then(
      (job) => !stopped && setJobId(job.id),
      (error: unknown) => !stopped && setRefused(startErrorCode(error)),
    );
    return () => {
      stopped = true;
    };
  }, [client, asked, isAsking]);

  const failed = refused ?? (state?.status === 'failed' ? state.error : null);
  const answer =
    state?.status === 'done' ? (state.job.result as AiResult<'find_duplicates'>).pairs : [];
  const isLoading = isAsking && !failed && state?.status !== 'done';
  const pairs = duplicatePairs(own, answer).filter((pair) => !apart.includes(keyOf(pair)));

  async function merge(pair: DuplicatePair) {
    if (!shopper) return;
    setBusy(true);
    try {
      onMerged(await mergeIngredients(db, shopper.householdId, shopper.language, pair));
    } finally {
      setBusy(false);
    }
  }
  function leave(pair: DuplicatePair) {
    const next = [...apart, keyOf(pair)];
    setApart(next);
    writePreference(SEPARATE, JSON.stringify(next));
  }
  return (
    <View>
      {pairs.map((pair) => {
        const name = nameOf(pair.from.names);
        const other = nameOf(namesOf(pair.into));
        return (
          <View key={pair.from.id} style={[styles.row, { borderTopColor: colors.line }]}>
            <View style={styles.text}>
              <Text>{name}</Text>
              <Text variant="small" color="inkMuted">
                {t('catalog.sameAs', { name: other })}
              </Text>
            </View>
            <View style={styles.buttons}>
              <Button
                kind="strong"
                label={t('catalog.merge')}
                aria-label={`${name}: ${t('catalog.merge')}`}
                disabled={busy}
                onPress={() => void merge(pair)}
              />
              <Button
                label={t('catalog.keepApart')}
                aria-label={`${name}: ${t('catalog.keepApart')}`}
                onPress={() => leave(pair)}
              />
            </View>
          </View>
        );
      })}
      {isLoading ? (
        <Text color="inkMuted" role="status">
          {t('catalog.searching')}
        </Text>
      ) : failed ? (
        <Text color="accent" role="alert">
          {t(aiErrorKey(failed))}
        </Text>
      ) : pairs.length === 0 ? (
        <Text color="inkMuted">{t('catalog.noDuplicates')}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 64,
    paddingVertical: space.sm,
    borderTopWidth: 1,
  },
  text: { flexGrow: 1, flexBasis: 150, gap: 2 },
  buttons: { flexDirection: 'row', gap: space.sm },
});
