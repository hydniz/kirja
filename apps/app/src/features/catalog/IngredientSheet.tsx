import {
  api,
  ingredientFlags,
  type AiResult,
  type Ingredient,
  type IngredientFlag,
  type Unit,
} from '@kirja/contracts';
import type { Product } from '@kirja/core';
import {
  aisles,
  energyOf,
  formatNumber,
  textLanguage,
  unitName,
  type BaseIngredient,
} from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { aiErrorKey, startErrorCode } from '@/features/ai/error-codes';
import { useAiJob } from '@/features/ai/use-ai-job';
import { useActiveHousehold } from '@/features/household/use-household';
import { UnitChips } from '@/features/pantry/UnitChips';
import { useApp } from '@/features/session/AppProvider';
import { useCatalog } from '@/features/plan/use-plan';
import { formatAmountPrice } from './format-finds';
import { readAmount } from '@/lib/amount';
import { space } from '@/theme/tokens';
import { Button, Chip, Field, Input, ListRow, Sheet, Tabs, Tag, Text } from '@/ui';
import {
  addIngredient,
  changeIngredient,
  findDuplicate,
  valuesOfBase,
  type IngredientValues,
} from './store';

export type CatalogTarget =
  | { kind: 'own'; entry: Ingredient }
  | { kind: 'builtIn'; entry: BaseIngredient }
  /** `from` is the built-in entry it starts as a copy of. */
  | { kind: 'new'; name: string; from: BaseIngredient | null };

const perishabilities = ['low', 'medium', 'high'] as const;

interface IngredientSheetProps {
  target: CatalogTarget | null;
  own: readonly Ingredient[];
  nameOf: (names: { de: string | null; en: string | null }) => string;
  onChange: (target: CatalogTarget | null) => void;
  onRemove: (entry: Ingredient) => void;
  /** Asks for the price and the energy. */
  onFinds: (name: string) => void;
}

export function IngredientSheet({
  target,
  own,
  nameOf,
  onChange,
  onRemove,
  onFinds,
}: IngredientSheetProps) {
  const { t } = useTranslation();
  const catalog = useCatalog();
  const close = () => onChange(null);
  const title =
    target?.kind === 'own'
      ? nameOf(target.entry.names)
      : target?.kind === 'builtIn'
        ? nameOf(target.entry)
        : t('catalog.new');
  return (
    <Sheet
      open={target !== null}
      onClose={close}
      title={title}
      action={
        target?.kind === 'builtIn' ? (
          <Tag kind="quiet" label={t('catalog.builtInTag')} />
        ) : undefined
      }
    >
      {target?.kind === 'builtIn' ? (
        <Details
          entry={target.entry}
          aliases={catalog?.lookup(nameOf(target.entry)).own?.names.aliases ?? target.entry.aliases}
          product={catalog?.find(nameOf(target.entry)) ?? null}
          onFinds={() => onFinds(nameOf(target.entry))}
          onCopy={() => onChange({ kind: 'new', name: '', from: target.entry })}
        />
      ) : target ? (
        <Form
          key={target.kind === 'own' ? target.entry.id : (target.from?.key ?? 'new')}
          target={target}
          own={own}
          onDone={close}
          onRemove={onRemove}
          onFinds={onFinds}
        />
      ) : null}
    </Sheet>
  );
}

/** A built-in entry. It cannot be changed, but an own one can take its place. */
function Details({
  entry,
  aliases,
  product,
  onCopy,
  onFinds,
}: {
  entry: BaseIngredient;
  /** With the names of own ingredients that became a part of it. */
  aliases: readonly string[];
  /** With what the household found out about it. */
  product: Product | null;
  onCopy: () => void;
  onFinds: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { language } = i18n;
  const energy = product && energyOf(product);
  const grams = (value: number | null | undefined) =>
    typeof value === 'number' ? `${formatNumber(value, language, false)} g` : '';
  const rows = [
    [t('catalog.nameDe'), entry.de],
    [t('catalog.nameEn'), entry.en],
    [t('catalog.aliases'), aliases.join(', ')],
    [t('shopping.aisle'), t(`aisles.${entry.aisle}`)],
    [t('catalog.flags'), entry.flags.map((flag) => t(`reason.flags.${flag}`)).join(', ')],
    [t('catalog.perishability'), t(`catalog.keeps.${entry.perishability}`)],
    [t('pantry.unit'), entry.defaultUnit ? unitName(entry.defaultUnit, 1, language) : ''],
    [
      t('catalog.density'),
      entry.densityGPerMl === null ? '' : formatNumber(entry.densityGPerMl, language, false),
    ],
    [
      t('catalog.pieceWeight'),
      entry.pieceWeightG === null ? '' : formatNumber(entry.pieceWeightG, language, true),
    ],
    [t('totals.price'), product?.price ? formatAmountPrice(product.price, language) : ''],
    [
      t(energy?.isEstimate ? 'totals.kcalTypical' : 'totals.kcalPer', { unit: energy?.per ?? 'g' }),
      energy ? formatNumber(Math.round(energy.kcal), language, false) : '',
    ],
    ...(['proteinG', 'fatG', 'carbsG'] as const).map(
      (field) => [t(`nutrition.${field}`), grams(energy?.nutrients?.[field])] as const,
    ),
  ] as const;
  return (
    <View style={styles.form}>
      <View>
        {rows
          .filter(([, value]) => value !== '')
          .map(([label, value]) => (
            <ListRow key={label} label={label} value={value} />
          ))}
      </View>
      <View style={styles.buttons}>
        <Button size="large" grow icon="copy" label={t('catalog.replace')} onPress={onCopy} />
        <Button size="large" grow icon="edit" label={t('totals.fill')} onPress={onFinds} />
      </View>
    </View>
  );
}

interface Draft {
  de: string;
  en: string;
  aliases: string;
  aisle: string;
  flags: readonly IngredientFlag[];
  perishability: Ingredient['perishability'];
  density: string;
  pieceWeight: string;
  defaultUnit: Unit | null;
}

const describing = ['aisle', 'flags', 'perishability', 'density', 'pieceWeight'] as const;

function draftOf(values: IngredientValues, language: string): Draft {
  const written = (value: number | null) =>
    value === null
      ? ''
      : new Intl.NumberFormat(language, { maximumFractionDigits: 3, useGrouping: false }).format(
          value,
        );
  return {
    de: values.names.de ?? '',
    en: values.names.en ?? '',
    aliases: values.names.aliases.join(', '),
    aisle: values.aisle,
    flags: values.flags,
    perishability: values.perishability,
    density: written(values.densityGPerMl),
    pieceWeight: written(values.pieceWeightG),
    defaultUnit: values.defaultUnit,
  };
}

function valuesFor(target: Exclude<CatalogTarget, { kind: 'builtIn' }>, isGerman: boolean) {
  if (target.kind === 'own') return target.entry;
  if (target.from) return valuesOfBase(target.from);
  const name = target.name.trim() || null;
  return {
    names: { de: isGerman ? name : null, en: isGerman ? null : name, aliases: [] },
    aisle: 'other',
    flags: [],
    perishability: 'medium',
    densityGPerMl: null,
    pieceWeightG: null,
    defaultUnit: null,
    origin: 'user',
  } satisfies IngredientValues;
}

/** A positive number, null for nothing, undefined for anything else. */
function readNumber(text: string): number | null | undefined {
  const amount = readAmount(text);
  if (!amount || amount.unit !== null || amount.quantity === 0) return undefined;
  return amount.quantity;
}

interface FormProps {
  target: Exclude<CatalogTarget, { kind: 'builtIn' }>;
  own: readonly Ingredient[];
  onDone: () => void;
  onRemove: (entry: Ingredient) => void;
  onFinds: (name: string) => void;
}

function Form({ target, own, onDone, onRemove, onFinds }: FormProps) {
  const { t, i18n } = useTranslation();
  const { language } = i18n;
  const isGerman = textLanguage(language) === 'de';
  const { db, api: client } = useApp();
  const householdId = useActiveHousehold()?.id;
  const features = useServerFeatures();
  const [initial] = useState(() => valuesFor(target, isGerman));
  const [base, setBase] = useState(() => draftOf(initial, language));
  /** What was changed since the last answer of AI, it counts more. */
  const [edits, setEdits] = useState<Partial<Draft>>({});
  const [jobId, setJobId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const state = useAiJob(jobId);

  const found =
    state?.status === 'done' ? (state.job.result as AiResult<'enrich_ingredient'>) : null;
  const drafted: Partial<Draft> = found ? draftFrom(found, base, language) : {};
  const draft: Draft = { ...base, ...drafted, ...edits };
  const change = (changes: Partial<Draft>) => setEdits((current) => ({ ...current, ...changes }));

  const de = draft.de.trim() || null;
  const en = draft.en.trim() || null;
  const name = isGerman ? (de ?? en) : (en ?? de);
  const density = readNumber(draft.density);
  const pieceWeight = readNumber(draft.pieceWeight);
  const duplicate = findDuplicate(own, { de, en }, target.kind === 'own' ? target.entry.id : null);
  const isFilling = starting || (jobId !== null && !found && state?.status !== 'failed');
  const failed = state?.status === 'failed' ? state.error : problem;

  async function fill() {
    if (!name) return;
    setBase(draft);
    setEdits({});
    setJobId(null);
    setProblem(null);
    setStarting(true);
    try {
      const job = await client.call(api.startAiJob, {
        body: {
          task: 'enrich_ingredient',
          input: { name: name.slice(0, 120), language: name === de ? 'de' : 'en' },
        },
      });
      setJobId(job.id);
    } catch (error) {
      setProblem(startErrorCode(error));
    }
    setStarting(false);
  }

  async function save() {
    if (!householdId || density === undefined || pieceWeight === undefined) return;
    setBusy(true);
    const isChanged = describing.some((field) => edits[field] !== undefined);
    const wasAi = initial.origin === 'ai' || initial.origin === 'ai_edited';
    const values: IngredientValues = {
      names: {
        de,
        en,
        aliases: draft.aliases
          .split(',')
          .map((alias) => alias.trim().slice(0, 120))
          .filter(Boolean),
      },
      aisle: draft.aisle,
      flags: [...draft.flags],
      perishability: draft.perishability,
      densityGPerMl: density,
      pieceWeightG: pieceWeight,
      defaultUnit: draft.defaultUnit,
      origin: found
        ? isChanged
          ? 'ai_edited'
          : 'ai'
        : !wasAi
          ? 'user'
          : isChanged
            ? 'ai_edited'
            : initial.origin,
    };
    if (target.kind === 'own') await changeIngredient(db, target.entry.id, values);
    else await addIngredient(db, householdId, values);
    onDone();
  }

  const names = [
    { field: 'de', label: t('catalog.nameDe') },
    { field: 'en', label: t('catalog.nameEn') },
  ] as const;
  return (
    <View style={styles.form}>
      {(isGerman ? names : [...names].reverse()).map(({ field, label }, index) => (
        <Input
          key={field}
          label={label}
          need={index === 0 && !name ? 'required' : index === 1 ? 'optional' : undefined}
          value={draft[field]}
          maxLength={120}
          error={index === 0 && duplicate ? t('catalog.duplicate') : undefined}
          onChangeText={(text) => change({ [field]: text })}
        />
      ))}
      <Input
        label={t('catalog.aliases')}
        need="optional"
        value={draft.aliases}
        maxLength={500}
        onChangeText={(aliases) => change({ aliases })}
      />
      {features?.ai ? (
        <View style={styles.row}>
          <Button
            label={t(isFilling ? 'catalog.filling' : 'catalog.fill')}
            disabled={!name || isFilling}
            onPress={() => void fill()}
          />
          {found ? (
            <>
              <Tag kind="quiet" label={t('ai.draft')} />
              <Tag kind="quiet" label={t('origin.ai')} />
            </>
          ) : null}
        </View>
      ) : null}
      {failed ? (
        <Text variant="small" color="accent" role="alert">
          {t(aiErrorKey(failed))}
        </Text>
      ) : null}
      <Field label={t('shopping.aisle')}>
        <View role="radiogroup" aria-label={t('shopping.aisle')} style={styles.row}>
          {aisles.map((aisle) => (
            <Chip
              key={aisle}
              single
              label={t(`aisles.${aisle}`)}
              selected={aisle === draft.aisle}
              onPress={() => change({ aisle })}
            />
          ))}
        </View>
      </Field>
      <Field label={t('catalog.flags')}>
        <View style={styles.row}>
          {ingredientFlags.map((flag) => {
            const selected = draft.flags.includes(flag);
            return (
              <Chip
                key={flag}
                label={t(`reason.flags.${flag}`)}
                selected={selected}
                onPress={() =>
                  change({
                    flags: selected
                      ? draft.flags.filter((other) => other !== flag)
                      : [...draft.flags, flag],
                  })
                }
              />
            );
          })}
        </View>
      </Field>
      <Field label={t('catalog.perishability')}>
        <Tabs
          label={t('catalog.perishability')}
          value={draft.perishability}
          options={perishabilities.map((value) => ({ value, label: t(`catalog.keeps.${value}`) }))}
          onChange={(perishability) => change({ perishability })}
        />
      </Field>
      <Field label={t('pantry.unit')}>
        <UnitChips
          value={draft.defaultUnit}
          onChange={(unit) => change({ defaultUnit: unit === draft.defaultUnit ? null : unit })}
        />
      </Field>
      <View style={styles.numbers}>
        <View style={styles.number}>
          <Input
            label={t('catalog.density')}
            need="optional"
            inputMode="decimal"
            maxLength={8}
            value={draft.density}
            error={density === undefined ? t('pantry.badAmount') : undefined}
            onChangeText={(text) => change({ density: text })}
          />
        </View>
        <View style={styles.number}>
          <Input
            label={t('catalog.pieceWeight')}
            need="optional"
            inputMode="decimal"
            maxLength={8}
            value={draft.pieceWeight}
            error={pieceWeight === undefined ? t('pantry.badAmount') : undefined}
            onChangeText={(text) => change({ pieceWeight: text })}
          />
        </View>
      </View>
      {target.kind === 'own' && name && Object.keys(edits).length === 0 ? (
        <View style={styles.row}>
          <Button icon="edit" label={t('totals.title')} onPress={() => onFinds(name)} />
        </View>
      ) : null}
      <View style={styles.buttons}>
        {target.kind === 'own' ? (
          <Button
            size="large"
            grow
            icon="trash"
            label={t('common.remove')}
            onPress={() => onRemove(target.entry)}
          />
        ) : null}
        <Button
          size="large"
          grow
          kind="primary"
          label={t('common.save')}
          disabled={
            busy ||
            isFilling ||
            !householdId ||
            !name ||
            duplicate !== undefined ||
            density === undefined ||
            pieceWeight === undefined
          }
          onPress={() => void save()}
        />
      </View>
    </View>
  );
}

/** The answer of AI as fields. Amounts it does not know stay as they were. */
function draftFrom(
  { aisle, flags, perishability, densityGPerMl, pieceWeightG }: AiResult<'enrich_ingredient'>,
  before: Draft,
  language: string,
): Partial<Draft> {
  const known = (value: number | null) => (value !== null && value > 0 ? value : null);
  const { density, pieceWeight } = draftOf(
    {
      names: { de: null, en: null, aliases: [] },
      aisle,
      flags,
      perishability,
      densityGPerMl: known(densityGPerMl),
      pieceWeightG: known(pieceWeightG),
      defaultUnit: null,
      origin: 'ai',
    },
    language,
  );
  return {
    aisle,
    flags: [...new Set(flags)],
    perishability,
    density: density || before.density,
    pieceWeight: pieceWeight || before.pieceWeight,
  };
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  numbers: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  number: { flex: 1, minWidth: 160 },
  buttons: { flexDirection: 'row', gap: space.sm },
});
