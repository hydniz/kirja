import type { AiResult, Energy, Price, Unit } from '@kirja/contracts';
import { energyOf, type Product } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { aiErrorKey } from '@/features/ai/error-codes';
import { PageList } from '@/features/imports/PageList';
import type { Page } from '@/features/imports/store';
import { UnitChips } from '@/features/pantry/UnitChips';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { readAmount } from '@/lib/amount';
import { isCurrency } from '@/lib/currency';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Button, Field, Input, Sheet, Tabs, Text } from '@/ui';
import { useFoodPhotos } from './food-photos';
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
const NUTRIENTS = ['proteinG', 'fatG', 'carbsG'] as const;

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
  const photos = useFoodPhotos(product.name);
  const found = photos.pending?.result ?? null;
  const written = (value: number | null | undefined, digits: number) =>
    value === undefined || value === null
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
    proteinG: written(product.energy?.nutrients?.proteinG, 1),
    fatG: written(product.energy?.nutrients?.fatG, 1),
    carbsG: written(product.energy?.nutrients?.carbsG, 1),
  }));
  type Draft = typeof first;
  /** What was typed counts more than what was read. */
  const [edits, setEdits] = useState<Partial<Draft>>({});
  const draft: Draft = { ...first, ...(found ? read(found) : {}), ...edits };
  const [busy, setBusy] = useState(false);
  const change = (changes: Partial<Draft>) => setEdits((current) => ({ ...current, ...changes }));

  /** A typical value of the model does not replace one from a label or a person. */
  function isBetter({ kcalPer100, fromLabel }: AiResult<'food_photo'>) {
    return kcalPer100 !== null && (fromLabel || !product.energy || product.energy.isEstimate);
  }

  function read(answer: AiResult<'food_photo'>): Partial<Draft> {
    const { packageAmount, packageUnit } = answer;
    return {
      ...(isBetter(answer)
        ? {
            kcal: written(answer.kcalPer100, 0),
            per: answer.per,
            proteinG: written(answer.proteinG, 1),
            fatG: written(answer.fatG, 1),
            carbsG: written(answer.carbsG, 1),
          }
        : {}),
      ...(packageAmount && packageUnit && !product.price
        ? { quantity: written(packageAmount, 3), unit: packageUnit }
        : {}),
    };
  }

  const paid = readPlain(draft.paid);
  const quantity = readPlain(draft.quantity);
  const kcal = readPlain(draft.kcal);
  const currency = draft.currency.trim().toUpperCase();
  const hasPrice = typeof paid === 'number';
  const badQuantity = hasPrice && !quantity;
  const badCurrency = hasPrice && !isCurrency(currency);
  const badKcal = kcal === undefined || (kcal !== null && kcal > 1000);
  const nutrients = {
    proteinG: readPlain(draft.proteinG),
    fatG: readPlain(draft.fatG),
    carbsG: readPlain(draft.carbsG),
  };
  const isBad = (value: number | null | undefined) =>
    value === undefined || (value !== null && value > 100);
  const badNutrient = NUTRIENTS.some((field) => isBad(nutrients[field]));
  const hasNutrients = NUTRIENTS.some((field) => draft[field] !== '' || edits[field] !== undefined);
  const isTyped = edits.kcal !== undefined || edits.per !== undefined;
  const isEstimate =
    !isTyped &&
    (found && isBetter(found) ? !found.fromLabel : (product.energy?.isEstimate ?? false));
  const has = (...fields: (keyof Draft)[]) => fields.some((field) => draft[field] !== first[field]);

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
      typeof kcal === 'number'
        ? {
            kcal,
            per: draft.per,
            isEstimate,
            ...(hasNutrients ? { nutrients: nutrients as Energy['nutrients'] } : {}),
          }
        : null;
    await saveFinds(db, shopper, product.name, {
      ...(has('paid', 'currency', 'quantity', 'unit') ? { price } : {}),
      ...(has('kcal', 'per', ...NUTRIENTS) ? { energy } : {}),
    });
    photos.done();
    onDone();
  }
  return (
    <View style={styles.form}>
      <Photos photos={photos} />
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
            label={t(isEstimate && draft.kcal ? 'totals.kcalEstimate' : 'totals.kcal')}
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
      {hasNutrients ? (
        <View style={styles.row}>
          {NUTRIENTS.map((field) => (
            <View key={field} style={styles.nutrient}>
              <Input
                label={t(`totals.${field}`)}
                value={draft[field]}
                inputMode="decimal"
                maxLength={5}
                error={isBad(nutrients[field]) ? t('pantry.badAmount') : undefined}
                onChangeText={(text) => change({ [field]: text })}
              />
            </View>
          ))}
        </View>
      ) : null}
      <Button
        size="large"
        kind="primary"
        label={t('common.save')}
        disabled={
          busy ||
          !shopper ||
          paid === undefined ||
          badQuantity ||
          badCurrency ||
          badKcal ||
          badNutrient
        }
        onPress={() => void save()}
      />
    </View>
  );
}

/** Photos of the package instead of typing. */
function Photos({ photos }: { photos: ReturnType<typeof useFoodPhotos> }) {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const [pages, setPages] = useState<Page[] | null>(null);
  const { pending } = photos;
  if (!features?.aiPhotoImport) return null;
  if (pages) {
    return (
      <View style={styles.photos}>
        <PageList
          isPhoto
          pages={pages}
          onChange={(update) => setPages((now) => update(now ?? []))}
        />
        <View style={styles.actions}>
          <Button label={t('common.cancel')} onPress={() => setPages(null)} />
          <Button
            kind="strong"
            label={t('pantry.read')}
            disabled={pages.length === 0}
            onPress={() => {
              photos.start(pages);
              setPages(null);
            }}
          />
        </View>
      </View>
    );
  }
  const { state } = pending ?? {};
  const isReading = state === 'waiting' || state === 'reading';
  const isEmpty = state === 'ready' && pending?.result?.kcalPer100 === null;
  return (
    <View style={styles.actions}>
      {state === 'failed' ? <Button label={t('common.retry')} onPress={photos.retry} /> : null}
      <Button
        icon="camera"
        label={t('pantry.fromPhotos')}
        disabled={isReading}
        onPress={() => setPages([])}
      />
      {isReading || isEmpty || state === 'failed' ? (
        <Text
          variant="small"
          color={isReading ? 'inkMuted' : 'accent'}
          role={isReading ? 'status' : 'alert'}
          style={styles.state}
        >
          {state === 'failed'
            ? t(aiErrorKey(pending!.error))
            : isEmpty
              ? t('totals.nothingRead')
              : t(state === 'waiting' ? 'import.uploading' : 'import.states.reading')}
        </Text>
      ) : null}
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
  nutrient: { flex: 1, minWidth: 90 },
  photos: { gap: space.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  state: { flexShrink: 1 },
  grow: { flex: 1, minWidth: 200 },
});
