import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { aiErrorKey } from '@/features/ai/error-codes';
import { PageList } from '@/features/imports/PageList';
import type { Page } from '@/features/imports/store';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { platform } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  Spot,
  BackButton,
  Chip,
  Button,
  Field,
  IconButton,
  Screen,
  Section,
  Spinner,
  Text,
} from '@/ui';
import { subjectKey, useScans, useScanStore, type PendingScan, type ScanSubject } from './scans';
import { locations, removeScanPhotos } from './store';

const subjects = [...locations, 'bought', 'receipt'] as const satisfies readonly ScanSubject[];

/** Takes photos of a place food is kept in, or of a receipt, and has them read. */
export function ScanScreen() {
  const { t } = useTranslation();
  const { sync } = useApp();
  const shopper = useShopper();
  const store = useScanStore();
  const { place: wanted } = useLocalSearchParams<{ place?: string }>();
  const [place, setPlace] = useState<ScanSubject>(
    () => subjects.find((value) => value === wanted) ?? 'fridge',
  );
  const [pages, setPages] = useState<Page[]>([]);
  return (
    <Screen title={t('pantry.scan')} before={<BackButton fallback="/pantry" />}>
      <Spot name="scan.subject">
        <Field label={t('pantry.subject')}>
          <View role="radiogroup" aria-label={t('pantry.subject')} style={styles.subjects}>
            {subjects.map((value) => (
              <Chip
                key={value}
                single
                label={t(subjectKey(value))}
                selected={value === place}
                onPress={() => setPlace(value)}
              />
            ))}
          </View>
        </Field>
      </Spot>
      <Spot name="scan.photos">
        <PageList pages={pages} onChange={setPages} />
      </Spot>
      <View style={styles.start}>
        <Button
          kind="primary"
          label={t('pantry.read')}
          disabled={pages.length === 0 || !shopper}
          onPress={() => {
            if (!shopper) return;
            store.add({
              id: platform.newId(),
              createdAt: Date.now(),
              householdId: shopper.householdId,
              place,
              language: shopper.language,
              pages,
              jobId: null,
              state: 'waiting',
              error: null,
              result: null,
            });
            setPages([]);
            // Photos and their rows go to the server with the next sync.
            void sync.run();
          }}
        />
      </View>
      <ScanList />
    </Screen>
  );
}

function ScanList() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db, media } = useApp();
  const store = useScanStore();
  const scans = useScans();
  if (scans.length === 0) return null;

  function stateText({ state, error, result }: PendingScan) {
    if (state === 'failed') return t(aiErrorKey(error));
    if (state === 'waiting') return t('import.uploading');
    if (state === 'ready') return t('pantry.found', { count: result?.items.length ?? 0 });
    return t('import.states.reading');
  }
  return (
    <Section title={t('pantry.check')}>
      {scans.map((scan) => (
        <View key={scan.id} style={[styles.item, { borderColor: colors.line }]}>
          {scan.state === 'waiting' || scan.state === 'reading' ? <Spinner /> : null}
          <View style={styles.grow}>
            <Text variant="bodyBold">{t(subjectKey(scan.place))}</Text>
            <Text
              variant="small"
              color={
                scan.state === 'failed'
                  ? 'accent'
                  : scan.state === 'ready'
                    ? 'positive'
                    : 'inkMuted'
              }
            >
              {stateText(scan)}
            </Text>
          </View>
          {scan.state === 'ready' ? (
            <Button
              kind="strong"
              label={t('import.check')}
              onPress={() => router.push(`/pantry/scan/${scan.id}`)}
            />
          ) : null}
          {scan.state === 'failed' ? (
            <Button
              label={t('common.retry')}
              onPress={() =>
                void media
                  .retry(scan.pages.map((page) => page.mediaId))
                  .then(() => store.update(scan.id, { state: 'waiting', error: null, jobId: null }))
              }
            />
          ) : null}
          <IconButton
            kind="quiet"
            icon="trash"
            label={`${t('common.remove')} ${t(subjectKey(scan.place))}`}
            caption={t('common.remove')}
            onPress={() => {
              store.remove(scan.id);
              void removeScanPhotos(
                db,
                scan.pages.map((page) => page.mediaId),
              );
            }}
          />
        </View>
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  subjects: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  start: { flexDirection: 'row', justifyContent: 'flex-end' },
  grow: { flex: 1 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderBottomWidth: 1,
    paddingVertical: space.sm,
  },
});
