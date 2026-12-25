import type { PantryItem, Unit } from '@kirja/contracts';
import { addDays, parseIngredient, upperEnd } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { readAmount } from '@/lib/amount';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Button, Chip, DateField, Field, Input, Sheet, Switch, Tabs } from '@/ui';
import type { ScanSubject } from './scans';
import { setStaple } from './staples';
import { UnitChips } from './UnitChips';
import {
  addToPantry,
  changePantryItem,
  locations,
  usualLocation,
  type Location,
  type PantryValues,
} from './store';

const periods = [
  { key: 'days', count: 3, days: 3 },
  { key: 'weeks', count: 1, days: 7 },
  { key: 'weeks', count: 2, days: 14 },
  { key: 'months', count: 1, days: 30 },
] as const;

/** Something new, for a place if one was chosen, or an item to change. */
export type PantryTarget =
  { kind: 'new'; location: Location | null } | { kind: 'item'; item: PantryItem };

interface PantrySheetProps {
  target: PantryTarget | null;
  onClose: () => void;
  onRemove: () => void;
  /** Asks for the price and the energy. */
  onFinds: (name: string) => void;
}

export function PantrySheet({ target, onClose, onRemove, onFinds }: PantrySheetProps) {
  const { t } = useTranslation();
  const [round, setRound] = useState(0);
  const features = useServerFeatures();
  const isNew = target?.kind === 'new';

  function openScan(place: ScanSubject | null) {
    onClose();
    router.push({ pathname: '/pantry/scan', params: place ? { place } : {} });
  }
  return (
    <Sheet
      open={target !== null}
      onClose={onClose}
      title={target?.kind === 'item' ? target.item.text : t('pantry.new')}
    >
      {target ? (
        <Form
          key={target.kind === 'item' ? target.item.id : round}
          target={target}
          onSaved={onClose}
          onNext={isNew ? () => setRound(round + 1) : undefined}
          onPhotos={isNew && features?.aiPhotoImport ? openScan : undefined}
          onRemove={onRemove}
          onFinds={onFinds}
        />
      ) : null}
    </Sheet>
  );
}

interface Draft {
  text: string;
  amount: string;
  /** Null as long as nobody chose one. */
  unit: Unit | null;
  location: Location | null;
  expiresOn: string | null;
  openedOn: string | null;
  /** Undefined as long as nobody changed it. */
  isStaple?: boolean;
}

function draftOf(target: PantryTarget, language: string): Draft {
  if (target.kind === 'new') {
    return {
      text: '',
      amount: '',
      unit: null,
      location: target.location,
      expiresOn: null,
      openedOn: null,
    };
  }
  const { text, quantity, unit, location, expiresOn, openedOn } = target.item;
  const amount =
    quantity === null
      ? ''
      : new Intl.NumberFormat(language, { maximumFractionDigits: 3, useGrouping: false }).format(
          quantity,
        );
  return { text, amount, unit, location, expiresOn, openedOn };
}

interface FormProps {
  target: PantryTarget;
  onSaved: () => void;
  /** Saves and starts the next one. */
  onNext?: () => void;
  /** Reads photos of the chosen place instead. */
  onPhotos?: (place: ScanSubject | null) => void;
  onRemove: () => void;
  onFinds: (name: string) => void;
}

function Form({ target, onSaved, onNext, onPhotos, onRemove, onFinds }: FormProps) {
  const { t, i18n } = useTranslation();
  const { language } = i18n;
  const { db } = useApp();
  const shopper = useShopper();
  const catalog = useCatalog();
  const today = useToday();
  const [draft, setDraft] = useState(() => draftOf(target, language));
  const [busy, setBusy] = useState(false);
  const change = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));

  // "500 g Mehl" in the name fills in the amount too.
  const typed = draft.amount.trim() === '' ? parseIngredient(draft.text, language) : null;
  const inName = typed && typed.quantity !== null && typed.name ? typed : null;
  const name = (inName?.name ?? draft.text).trim();
  const amount = readAmount(draft.amount);
  const product = name ? catalog?.find(name) : undefined;
  const unit =
    draft.unit ??
    inName?.unit ??
    amount?.unit ??
    (target.kind === 'new' ? product?.defaultUnit : null);
  const shownUnit = unit ?? 'piece';
  const wasStaple = Boolean(product?.staple);
  const location = draft.location ?? (product ? usualLocation(product) : 'pantry');

  function takeName() {
    if (!inName) return;
    change({
      text: inName.name,
      amount: String(upperEnd(inName.quantity!)),
      unit: inName.unit ?? draft.unit,
    });
  }

  async function save(next: () => void) {
    if (!shopper || !name || !amount) return;
    setBusy(true);
    const quantity = inName ? upperEnd(inName.quantity!) : amount.quantity;
    const values: PantryValues = {
      text: name.slice(0, 200),
      quantity,
      unit: quantity === null ? null : (unit ?? null),
      location,
      expiresOn: draft.expiresOn,
      openedOn: draft.openedOn,
    };
    if (target.kind === 'item') await changePantryItem(db, shopper, target.item.id, values);
    else await addToPantry(db, shopper, values);
    if (draft.isStaple !== undefined && draft.isStaple !== wasStaple) {
      await setStaple(
        db,
        shopper,
        values.text.slice(0, 120),
        draft.isStaple ? { quantity: null, unit: null } : null,
      );
    }
    next();
  }
  const disabled = busy || !shopper || !name || !amount;
  return (
    <View style={styles.form}>
      {onPhotos ? (
        <View style={styles.buttons}>
          <Button
            icon="camera"
            label={t('pantry.fromPhotos')}
            onPress={() => onPhotos(draft.location)}
          />
          <Button icon="document" label={t('pantry.receipt')} onPress={() => onPhotos('receipt')} />
        </View>
      ) : null}
      <View style={styles.name}>
        <Input
          label={t('pantry.name')}
          need="required"
          value={draft.text}
          autoFocus={target.kind === 'new'}
          maxLength={200}
          onChangeText={(text) => change({ text })}
          onBlur={takeName}
        />
        <IngredientSuggestions
          text={name}
          onPick={(text) => {
            takeName();
            change({ text });
          }}
        />
      </View>
      <View style={styles.amount}>
        <View style={styles.number}>
          <Input
            label={t('shopping.amount')}
            value={inName ? String(upperEnd(inName.quantity!)) : draft.amount}
            inputMode="decimal"
            maxLength={12}
            selectTextOnFocus
            onFocus={takeName}
            error={amount ? undefined : t('pantry.badAmount')}
            onChangeText={(text) => change({ amount: text })}
          />
        </View>
        <View style={styles.grow}>
          <Field label={t('pantry.unit')}>
            <UnitChips value={shownUnit} onChange={(code) => change({ unit: code })} />
          </Field>
        </View>
      </View>
      <Field label={t('pantry.place')}>
        <Tabs
          label={t('pantry.place')}
          value={location}
          options={locations.map((value) => ({ value, label: t(`pantry.places.${value}`) }))}
          onChange={(value) => change({ location: value })}
        />
      </Field>
      <View style={styles.name}>
        <DateField
          label={t('pantry.expires')}
          value={draft.expiresOn}
          emptyText={t('pantry.pickDate')}
          onChange={(expiresOn) => change({ expiresOn })}
        />
        <View style={styles.chips}>
          {periods.map(({ key, count, days }) => {
            const date = addDays(today, days);
            const selected = draft.expiresOn === date;
            return (
              <Chip
                key={days}
                label={t(`pantry.${key}`, { count })}
                selected={selected}
                onPress={() => change({ expiresOn: selected ? null : date })}
              />
            );
          })}
        </View>
      </View>
      <View>
        <Switch
          label={t('pantry.isOpen')}
          value={draft.openedOn !== null}
          onChange={(isOpen) => change({ openedOn: isOpen ? today : null })}
        />
        {draft.openedOn ? (
          <DateField
            label={t('pantry.opened')}
            value={draft.openedOn}
            emptyText={t('pantry.pickDate')}
            onChange={(openedOn) => change({ openedOn })}
          />
        ) : null}
      </View>
      <Switch
        label={t('pantry.always')}
        value={draft.isStaple ?? wasStaple}
        onChange={(isStaple) => change({ isStaple })}
      />
      {target.kind === 'item' && name === target.item.text ? (
        <View style={styles.chips}>
          <Button icon="edit" label={t('totals.title')} onPress={() => onFinds(name)} />
        </View>
      ) : null}
      <View style={styles.buttons}>
        {onNext ? (
          <Button
            size="large"
            grow
            icon="plus"
            label={t('pantry.saveNext')}
            disabled={disabled}
            onPress={() => void save(onNext)}
          />
        ) : (
          <Button size="large" grow icon="trash" label={t('common.remove')} onPress={onRemove} />
        )}
        <Button
          size="large"
          grow
          kind="primary"
          label={t('common.save')}
          disabled={disabled}
          onPress={() => void save(onSaved)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  grow: { flex: 1, minWidth: 220 },
  name: { gap: space.sm },
  amount: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  number: { width: 110 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  buttons: { flexDirection: 'row', gap: space.sm },
});
