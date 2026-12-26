import type { AiResult } from '@kirja/contracts';
import { parseIngredient } from '@kirja/core';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { readPlain } from '@/features/catalog/FindsSheet';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { ReadPages } from '@/features/imports/ReadPages';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { useCurrency } from '@/features/totals/use-money';
import { isCurrency } from '@/lib/currency';
import { formatDateOnly, formatMoney } from '@/lib/format';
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
  ListRow,
  Screen,
  Sheet,
  Tabs,
  Tag,
  Text,
} from '@/ui';
import { useScanStore, type PendingScan } from './scans';
import { applyReceipt, locations, removeScanPhotos, type Location } from './store';
import { usePantry } from './use-pantry';

/** So long after it was checked off a list, something is probably on this receipt. */
const RECENT_MS = 3 * 24 * 60 * 60 * 1000;

interface Line {
  id: string;
  text: string;
  printed: string;
  price: string;
  place: Location;
  unsure: boolean;
  /** Null as long as nobody chose. */
  isNew: boolean | null;
}

interface ReceiptReviewProps {
  scan: PendingScan;
  receipt: AiResult<'receipt_photo'>;
}

/** What was read on a receipt, checked by a person before it goes into the pantry. */
export function ReceiptReview({ scan, receipt }: ReceiptReviewProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const store = useScanStore();
  const shopper = useShopper();
  const catalog = useCatalog();
  const amountText = useAmountText();
  const pantry = usePantry();
  const today = useToday();
  const usualCurrency = useCurrency();
  const [since] = useState(() => Date.now() - RECENT_MS);
  const { shoppingItems } = tables;
  const checkedOff = useLive(['checkedOff', scan.householdId], (orm) =>
    orm
      .select({ pantryItemId: shoppingItems.pantryItemId })
      .from(shoppingItems)
      .where(
        and(
          eq(shoppingItems.householdId, scan.householdId),
          gt(shoppingItems.checkedAt, since),
          isNull(shoppingItems.deletedAt),
        ),
      ),
  );
  const [first] = useState(() =>
    receipt.items
      .filter((item) => item.text.trim() !== '')
      .map((item): Line => ({
        id: platform.newId(),
        text: item.text.trim(),
        printed: item.printed.trim(),
        price:
          item.price === null || item.price < 0
            ? ''
            : new Intl.NumberFormat(i18n.language, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
                useGrouping: false,
              }).format(item.price),
        place: item.place,
        unsure: item.confidence === 'low',
        isNew: null,
      })),
  );
  const [lines, setLines] = useState(first);
  const [placing, setPlacing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { leave, ...guard } = useLeaveGuard(lines !== first);
  if (!pantry || !catalog || !checkedOff) return null;

  const read = receipt.currency?.trim().toUpperCase() ?? '';
  const currency = isCurrency(read) ? read : usualCurrency;
  // A misread date must not make the prices look newer than all others.
  const paidOn =
    receipt.paidOn && /^\d{4}-\d\d-\d\d$/.test(receipt.paidOn) && receipt.paidOn <= today
      ? receipt.paidOn
      : today;

  const bought = new Set(checkedOff.map((row) => row.pantryItemId));
  const matched = lines.map((line) => {
    const { name } = parseIngredient(line.text, scan.language);
    const { key } = catalog.find(name || line.text);
    const same = pantry.filter(({ product }) => product.key === key).map(({ item }) => item);
    const existing = same.find((item) => bought.has(item.id)) ?? same[0] ?? null;
    return {
      ...line,
      existing,
      isNew: line.isNew ?? !(existing && bought.has(existing.id)),
      paid: readPlain(line.price),
    };
  });
  const sum = matched.reduce((total, line) => total + (line.paid ?? 0), 0);
  const change = (id: string, changes: Partial<Line>) =>
    setLines(lines.map((line) => (line.id === id ? { ...line, ...changes } : line)));

  async function apply() {
    setBusy(true);
    await applyReceipt(
      db,
      { householdId: scan.householdId, language: scan.language },
      matched.map(({ text, place, isNew, paid }) => ({ text, place, isNew, price: paid ?? null })),
      { currency, paidOn },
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
      title={t('pantry.receipt')}
      before={<BackButton fallback="/pantry" />}
      actions={
        <Button
          kind="primary"
          label={t('pantry.apply')}
          disabled={
            busy ||
            !shopper ||
            lines.length === 0 ||
            matched.some((line) => line.paid === undefined)
          }
          onPress={() => void apply()}
        />
      }
    >
      <View style={styles.tags}>
        <Tag kind="quiet" label={t('origin.ai')} />
        <Tag label={t('ai.draft')} />
        <Text variant="small" color="inkMuted">
          {formatDateOnly(paidOn)}
        </Text>
      </View>
      <ReadPages pages={scan.pages} style={{ height: 320 }} />
      {receipt.items.length === 0 ? <Text color="inkMuted">{t('pantry.nothingSeen')}</Text> : null}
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
              <View style={styles.price}>
                <Input
                  label={`${t('totals.price')} ${line.text}`}
                  alignEnd
                  hideLabel
                  placeholder={t('totals.price')}
                  value={line.price}
                  inputMode="decimal"
                  maxLength={10}
                  error={line.paid === undefined ? t('pantry.badAmount') : undefined}
                  onChangeText={(price) => change(line.id, { price })}
                />
              </View>
              <IconButton
                size="field"
                kind="quiet"
                icon="trash"
                label={`${t('common.remove')} ${line.text}`}
                onPress={() => setLines(lines.filter((other) => other.id !== line.id))}
              />
            </View>
            <View style={styles.under}>
              <Text variant="meta" color="inkMuted" style={styles.grow}>
                {line.printed}
              </Text>
              {line.isNew ? (
                <Button
                  label={t(`pantry.places.${line.place}`)}
                  aria-label={`${t('pantry.place')} ${line.text}: ${t(`pantry.places.${line.place}`)}`}
                  onPress={() => setPlacing(line.id)}
                />
              ) : null}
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
                printed: '',
                price: '',
                place: 'pantry',
                unsure: false,
                isNew: null,
              },
            ])
          }
        />
        <View style={styles.grow} />
        <Text color="inkMuted">{t('totals.sum')}</Text>
        <Text variant="bodyBold">{formatMoney(sum, currency)}</Text>
      </View>
      <Sheet
        open={placing !== null}
        onClose={() => setPlacing(null)}
        title={lines.find((line) => line.id === placing)?.text || t('pantry.place')}
      >
        {locations.map((place) => (
          <ListRow
            key={place}
            label={t(`pantry.places.${place}`)}
            selected={lines.find((line) => line.id === placing)?.place === place}
            onPress={() => {
              if (placing) change(placing, { place });
              setPlacing(null);
            }}
          />
        ))}
      </Sheet>
      <DiscardDialog {...guard} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  line: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  grow: { flex: 1 },
  price: { width: 92 },
  under: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  existing: { gap: space.xs },
});
