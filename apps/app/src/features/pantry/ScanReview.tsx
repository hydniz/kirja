import type { AiResult, Energy, PantryItem } from '@kirja/contracts';
import { parseIngredient } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { readPlain } from '@/features/catalog/FindsSheet';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { ReadPages } from '@/features/imports/ReadPages';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { platform } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  DiscardDialog,
  Field,
  IconButton,
  Input,
  Screen,
  Tabs,
  Tag,
  Text,
} from '@/ui';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { useScanStore, type PendingScan } from './scans';
import { ExpiryButton } from './ExpiryButton';
import { PurchaseReview } from './PurchaseReview';
import { ReceiptReview } from './ReceiptReview';
import { applyScan, removeScanPhotos, type Location, type ScannedLine } from './store';
import { usePantry } from './use-pantry';

interface Line {
  id: string;
  text: string;
  unsure: boolean;
  mode: ScannedLine['mode'];
  kcal: string;
  per: Energy['per'];
  /** Neither read from a label nor typed in. */
  isEstimate: boolean;
  /** Printed on the package. */
  expiresOn: string | null;
}

/** What was seen in the photos, checked by a person before anything changes. */
export function ScanReview({ id }: { id: string }) {
  const { t } = useTranslation();
  const store = useScanStore();
  const [scan] = useState(() => store.get(id));
  if (!scan?.result) {
    return (
      <Screen title={t('pantry.check')} before={<BackButton fallback="/pantry" />}>
        <Text color="inkMuted">{t('pantry.scanGone')}</Text>
      </Screen>
    );
  }
  const { place, result } = scan;
  if (place === 'receipt') {
    return <ReceiptReview scan={scan} receipt={result as AiResult<'receipt_photo'>} />;
  }
  const { items } = result as AiResult<'pantry_photo'>;
  // Answers from before an update have no dates and no places yet.
  const seen = items.map((item) => ({
    ...item,
    place: item.place ?? 'pantry',
    expiresOn: item.expiresOn ?? null,
  }));
  if (place === 'bought') return <PurchaseReview scan={scan} seen={seen} />;
  return <Review scan={scan} place={place} seen={seen} />;
}

function Review({
  scan,
  place,
  seen,
}: {
  scan: PendingScan;
  place: Location;
  seen: AiResult<'pantry_photo'>['items'];
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const store = useScanStore();
  const shopper = useShopper();
  const catalog = useCatalog();
  const amountText = useAmountText();
  const pantry = usePantry();
  const [whole, setWhole] = useState<'add' | 'replace'>('add');
  const [first] = useState(() =>
    seen
      .filter((item) => item.text.trim() !== '')
      .map((item): Line => ({
        id: platform.newId(),
        text: item.text.trim(),
        unsure: item.confidence === 'low',
        mode: 'replace',
        kcal: item.kcalPer100 ? String(Math.round(item.kcalPer100)) : '',
        per: item.kcalPer,
        isEstimate: !item.kcalFromLabel,
        expiresOn: item.expiresOn,
      })),
  );
  const [lines, setLines] = useState(first);
  const [busy, setBusy] = useState(false);
  const { leave, ...guard } = useLeaveGuard(lines !== first);
  if (!pantry || !catalog) return null;

  // The place in the photos belongs to the household it was taken in.
  const here = pantry.filter(({ item }) => item.location === place);
  const taken = new Set<string>();
  const matched = lines.map(
    (line): Line & { existing: PantryItem | null; energy: number | null | undefined } => {
      const { name } = parseIngredient(line.text, scan.language);
      const { key } = catalog.find(name || line.text);
      const match = here.find(({ item, product }) => product.key === key && !taken.has(item.id));
      if (match) taken.add(match.item.id);
      const kcal = readPlain(line.kcal);
      return {
        ...line,
        existing: match?.item ?? null,
        energy: kcal && kcal > 1000 ? undefined : kcal,
      };
    },
  );
  const leaving = whole === 'replace' ? here.filter(({ item }) => !taken.has(item.id)) : [];
  const change = (id: string, changes: Partial<Line>) =>
    setLines(lines.map((line) => (line.id === id ? { ...line, ...changes } : line)));

  async function apply() {
    if (!shopper) return;
    setBusy(true);
    await applyScan(
      db,
      { householdId: scan.householdId, language: scan.language },
      place,
      matched.map(({ text, existing, mode, energy, per, isEstimate, expiresOn }) => ({
        text,
        existing,
        mode,
        expiresOn,
        energy: typeof energy === 'number' ? { kcal: energy, per, isEstimate } : null,
      })),
      whole === 'replace',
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
      title={t(`pantry.places.${place}`)}
      before={<BackButton fallback="/pantry" />}
      actions={
        <Button
          kind="primary"
          label={t('pantry.apply')}
          disabled={
            busy ||
            (lines.length === 0 && whole === 'add') ||
            matched.some((line) => line.energy === undefined)
          }
          onPress={() => void apply()}
        />
      }
    >
      <View style={styles.tags}>
        <Tag kind="quiet" label={t('origin.ai')} />
        <Tag label={t('ai.draft')} />
      </View>
      <Field label={t('pantry.mode')}>
        <Tabs
          label={t('pantry.mode')}
          value={whole}
          options={[
            { value: 'add', label: t('pantry.addAll') },
            { value: 'replace', label: t('pantry.replaceAll') },
          ]}
          onChange={setWhole}
        />
      </Field>
      <ReadPages pages={scan.pages} style={{ height: 280 }} />
      {seen.length === 0 ? <Text color="inkMuted">{t('pantry.nothingSeen')}</Text> : null}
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
            <View style={styles.row}>
              <Text variant="small" color="inkMuted" style={styles.grow}>
                {t(line.isEstimate && line.kcal ? 'totals.kcalTypical' : 'totals.kcalPer', {
                  unit: line.per,
                })}
              </Text>
              <View style={styles.kcal}>
                <Input
                  label={`${t('totals.kcal')} ${line.text}`}
                  hideLabel
                  alignEnd
                  placeholder={t('totals.kcal')}
                  value={line.kcal}
                  inputMode="decimal"
                  maxLength={6}
                  error={line.energy === undefined ? t('pantry.badAmount') : undefined}
                  onChangeText={(kcal) => change(line.id, { kcal, isEstimate: false })}
                />
              </View>
            </View>
            <View style={styles.row}>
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
                  value={line.mode}
                  options={[
                    { value: 'replace', label: t('pantry.replaceAmount') },
                    { value: 'add', label: t('pantry.addAmount') },
                  ]}
                  onChange={(mode) => change(line.id, { mode })}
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
                mode: 'replace',
                kcal: '',
                per: 'g',
                isEstimate: false,
                expiresOn: null,
              },
            ])
          }
        />
      </View>
      {leaving.length > 0 ? (
        <Text color="danger">
          {t('pantry.leaves', { names: leaving.map(({ item }) => item.text).join(', ') })}
        </Text>
      ) : null}
      <DiscardDialog {...guard} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', gap: space.sm },
  line: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  existing: { gap: space.xs },
  kcal: { width: 92 },
});
