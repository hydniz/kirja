import type { AiResult, Energy } from '@kirja/contracts';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ReadPages } from '@/features/imports/ReadPages';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { platform } from '@/lib/platform';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { useToday } from '@/lib/week';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  DiscardDialog,
  IconButton,
  Input,
  Screen,
  Tabs,
  Tag,
  Text,
} from '@/ui';
import { useCurrency } from '@/features/totals/use-money';
import { ExpiryButton } from './ExpiryButton';
import { PlaceButton } from './PlaceButton';
import { useScanStore, type PendingScan } from './scans';
import { applyPurchase, removeScanPhotos, type Location } from './store';
import { useJustBought } from './use-just-bought';

interface Line {
  id: string;
  text: string;
  unsure: boolean;
  place: Location;
  expiresOn: string | null;
  energy: Energy | null;
  /** Null as long as nobody chose. */
  isNew: boolean | null;
}

interface PurchaseReviewProps {
  scan: PendingScan;
  seen: AiResult<'pantry_photo'>['items'];
}

/** What was seen in photos of a purchase, checked by a person before it goes into the pantry. */
export function PurchaseReview({ scan, seen }: PurchaseReviewProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const store = useScanStore();
  const shopper = useShopper();
  const amountText = useAmountText();
  const today = useToday();
  const currency = useCurrency();
  const knownOf = useJustBought(scan.householdId, scan.language);
  const [first] = useState(() =>
    seen
      .filter((item) => item.text.trim() !== '')
      .map((item): Line => ({
        id: platform.newId(),
        text: item.text.trim(),
        unsure: item.confidence === 'low',
        place: item.place,
        expiresOn: item.expiresOn,
        energy:
          item.kcalPer100 === null || item.kcalPer100 > 1000
            ? null
            : {
                kcal: Math.round(item.kcalPer100),
                per: item.kcalPer,
                isEstimate: !item.kcalFromLabel,
              },
        isNew: null,
      })),
  );
  const [lines, setLines] = useState(first);
  const [busy, setBusy] = useState(false);
  const { leave, ...guard } = useLeaveGuard(lines !== first);
  if (!knownOf) return null;

  const matched = lines.map((line) => {
    const { existing, isThere } = knownOf(line.text);
    return { ...line, existing, isNew: line.isNew ?? !isThere };
  });
  const change = (id: string, changes: Partial<Line>) =>
    setLines(lines.map((line) => (line.id === id ? { ...line, ...changes } : line)));

  async function apply() {
    setBusy(true);
    await applyPurchase(
      db,
      { householdId: scan.householdId, language: scan.language },
      matched.map(({ text, place, isNew, existing, energy, expiresOn }) => ({
        text,
        place,
        existing: isNew ? null : existing,
        price: null,
        energy,
        expiresOn,
      })),
      { currency, paidOn: today },
    );
    store.remove(scan.id);
    await removeScanPhotos(
      db,
      scan.pages.map((page) => page.mediaId),
    );
    leave(() => router.dismissTo('/pantry'));
  }
  return (
    <Screen
      title={t('pantry.bought')}
      before={<BackButton fallback="/pantry" />}
      actions={
        <Button
          kind="primary"
          label={t('pantry.apply')}
          disabled={busy || !shopper || lines.length === 0}
          onPress={() => void apply()}
        />
      }
    >
      <View style={styles.tags}>
        <Tag kind="quiet" label={t('origin.ai')} />
        <Tag label={t('ai.draft')} />
      </View>
      <ReadPages pages={scan.pages} style={{ height: 280 }} />
      <Text color="inkMuted">
        {t(seen.length === 0 ? 'pantry.nothingSeen' : 'pantry.datesHint')}
      </Text>
      <View>
        {matched.map((line) => (
          <View key={line.id} style={[styles.line, { borderBottomColor: colors.line }]}>
            <View style={styles.row}>
              <View style={styles.grow}>
                <Input
                  label={t('pantry.newLine')}
                  hideLabel
                  value={line.text}
                  check={line.unsure}
                  maxLength={200}
                  onChangeText={(text) => change(line.id, { text, unsure: false })}
                />
              </View>
              <IconButton
                size="field"
                kind="quiet"
                icon="trash"
                label={`${t('common.remove')} ${line.text}`}
                caption={t('common.remove')}
                onPress={() => setLines(lines.filter((other) => other.id !== line.id))}
              />
            </View>
            <View style={styles.choices}>
              {line.isNew ? (
                <PlaceButton
                  name={line.text}
                  value={line.place}
                  onChange={(place) => change(line.id, { place })}
                />
              ) : null}
              <ExpiryButton
                name={line.text}
                value={line.expiresOn}
                onChange={(expiresOn) => change(line.id, { expiresOn })}
              />
            </View>
            {line.existing ? (
              <View style={styles.existing}>
                <Text variant="small" color="inkMuted">
                  {t('pantry.already', {
                    amount: amountText(line.existing) || t('pantry.uncounted'),
                  })}
                </Text>
                <Tabs
                  label={line.text}
                  value={line.isNew ? 'add' : 'there'}
                  options={[
                    { value: 'add', label: t('pantry.addAmount') },
                    { value: 'there', label: t('pantry.isThere') },
                  ]}
                  onChange={(value) => change(line.id, { isNew: value === 'add' })}
                />
              </View>
            ) : null}
          </View>
        ))}
      </View>
      <View style={styles.row}>
        <Button
          icon="plus"
          label={t('common.add')}
          onPress={() =>
            setLines([
              ...lines,
              {
                id: platform.newId(),
                text: '',
                unsure: false,
                place: 'pantry',
                expiresOn: null,
                energy: null,
                isNew: null,
              },
            ])
          }
        />
      </View>
      <DiscardDialog {...guard} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', gap: space.sm },
  line: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grow: { flex: 1 },
  existing: { gap: space.xs },
});
