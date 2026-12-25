import type { Energy, Price, Unit } from '@kirja/contracts';
import { energyOf, type Product } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { UnitChips } from '@/features/pantry/UnitChips';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { readAmount } from '@/lib/amount';
import { isCurrency } from '@/lib/currency';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Button, Field, Input, Sheet, Tabs } from '@/ui';
import { saveFinds } from './store';
import { useUsualCurrency } from './use-usual-currency';

interface FindsSheetProps {
  /** Name of the ingredient, null while closed. */
  name: string | null;
  onClose: () => void;
}

/** What an ingredient costs and how much energy it has, typed in by hand. */
export function FindsSheet({ name, onClose }: FindsSheetProps) {
  const catalog = useCatalog();
  const currency = useUsualCurrency();
  const product = name !== null && catalog ? catalog.find(name) : null;
  return (
    <Sheet open={name !== null} onClose={onClose} title={product?.name ?? name ?? ''}>
      {product ? (
        <Form key={product.key} product={product} usualCurrency={currency} onDone={onClose} />
      ) : null}
    </Sheet>
  );
}

const PER = ['g', 'ml'] as const;

function Form({
  product,
  usualCurrency,
  onDone,
}: {
  product: Product;
  usualCurrency: string;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const today = useToday();
  const written = (value: number | undefined, digits: number) =>
    value === undefined
      ? ''
      : new Intl.NumberFormat(i18n.language, {
          maximumFractionDigits: digits,
          useGrouping: false,
        }).format(value);
  const [first] = useState(() => ({
    paid: written(product.price?.amount, 2),
    currency: product.price?.currency ?? usualCurrency,
    quantity: written(product.price?.quantity ?? 1, 3),
    unit: (product.price ? (product.price.unit ?? 'piece') : usualUnit(product)) as Unit,
    kcal: written(product.energy?.kcal, 0),
    per: energyOf(product)?.per ?? (product.isLiquid ? ('ml' as const) : ('g' as const)),
  }));
  const [draft, setDraft] = useState(first);
  const [busy, setBusy] = useState(false);
  const change = (changes: Partial<typeof first>) =>
    setDraft((current) => ({ ...current, ...changes }));

  const paid = readPlain(draft.paid);
  const quantity = readPlain(draft.quantity);
  const kcal = readPlain(draft.kcal);
  const currency = draft.currency.trim().toUpperCase();
  const hasPrice = typeof paid === 'number';
  const badQuantity = hasPrice && !quantity;
  const badCurrency = hasPrice && !isCurrency(currency);
  const badKcal = kcal === undefined || (kcal !== null && kcal > 1000);
  const has = (...fields: (keyof typeof first)[]) =>
    fields.some((field) => draft[field] !== first[field]);

  async function save() {
    if (!shopper) return;
    setBusy(true);
    const price: Price | null = hasPrice
      ? {
          amount: paid,
          currency,
          quantity: quantity!,
          unit: draft.unit === 'piece' ? null : draft.unit,
          paidOn: today,
        }
      : null;
    const energy: Energy | null =
      typeof kcal === 'number' ? { kcal, per: draft.per, isEstimate: false } : null;
    await saveFinds(db, shopper, product.name, {
      ...(has('paid', 'currency', 'quantity', 'unit') ? { price } : {}),
      ...(has('kcal', 'per') ? { energy } : {}),
    });
    onDone();
  }
  return (
    <View style={styles.form}>
      <View style={styles.row}>
        <View style={styles.number}>
          <Input
            label={t('totals.price')}
            need="optional"
            value={draft.paid}
            inputMode="decimal"
            maxLength={10}
            error={paid === undefined ? t('pantry.badAmount') : undefined}
            onChangeText={(text) => change({ paid: text })}
          />
        </View>
        <View style={styles.number}>
          <Input
            label={t('totals.currency')}
            value={draft.currency}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={3}
            error={badCurrency ? t('totals.badCurrency') : undefined}
            onChangeText={(text) => change({ currency: text })}
          />
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.number}>
          <Input
            label={t('totals.forAmount')}
            value={draft.quantity}
            inputMode="decimal"
            maxLength={10}
            selectTextOnFocus
            error={badQuantity ? t('pantry.badAmount') : undefined}
            onChangeText={(text) => change({ quantity: text })}
          />
        </View>
        <View style={styles.grow}>
          <Field label={t('pantry.unit')}>
            <UnitChips value={draft.unit} onChange={(unit) => change({ unit })} />
          </Field>
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.number}>
          <Input
            label={t('totals.kcal')}
            need="optional"
            // The typical value counts until someone enters a better one.
            placeholder={written(product.typicalEnergy?.kcal, 0)}
            value={draft.kcal}
            inputMode="decimal"
            maxLength={6}
            error={badKcal ? t('pantry.badAmount') : undefined}
            onChangeText={(text) => change({ kcal: text })}
          />
        </View>
        <View style={styles.grow}>
          <Field label={t('totals.per')}>
            <Tabs
              label={t('totals.per')}
              value={draft.per}
              options={PER.map((value) => ({ value, label: `100 ${value}` }))}
              onChange={(per) => change({ per })}
            />
          </Field>
        </View>
      </View>
      <Button
        size="large"
        kind="primary"
        label={t('common.save')}
        disabled={busy || !shopper || paid === undefined || badQuantity || badCurrency || badKcal}
        onPress={() => void save()}
      />
    </View>
  );
}

const usualUnit = (product: Product): Unit =>
  product.defaultUnit === 'g'
    ? 'kg'
    : product.defaultUnit === 'ml'
      ? 'l'
      : (product.defaultUnit ?? 'piece');

/** A number without a unit, null for nothing, undefined for anything else. */
export function readPlain(text: string): number | null | undefined {
  const amount = readAmount(text);
  return amount && amount.unit === null ? amount.quantity : undefined;
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  number: { width: 120 },
  grow: { flex: 1, minWidth: 200 },
});
