import type { PantryItem, Unit } from '@kirja/contracts';
import { expectedExpiry, parseIngredient, upperEnd } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useServerFeatures } from '@/features/ai/features';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { saveFinds } from '@/features/catalog/store';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { readAmount } from '@/lib/amount';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import { Button, DateField, Field, Input, Sheet, Switch, Tabs, Text } from '@/ui';
import { ExpiryField } from './ExpiryField';
import { PackageScanner, type ScannedPackage } from './PackageScanner';
import type { ScanSubject } from './scans';
import { setStaple } from './staples';
import { UnitField } from './UnitField';
import {
  addToPantry,
  changePantryItem,
  locations,
  usualLocation,
  type Location,
  type PantryValues,
} from './store';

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

export function PantrySheet({ target, onClose, ...props }: PantrySheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet
      open={target !== null}
      onClose={onClose}
      title={target?.kind === 'item' ? target.item.text : t('pantry.new')}
    >
      {target ? <Steps target={target} onClose={onClose} {...props} /> : null}
    </Sheet>
  );
}

/** Scans a package or fills in the form, again and again for new things. */
function Steps({
  target,
  onClose,
  onRemove,
  onFinds,
}: Omit<PantrySheetProps, 'target'> & { target: PantryTarget }) {
  const features = useServerFeatures();
  const [round, setRound] = useState(0);
  const [isScanning, setScanning] = useState(false);
  const [found, setFound] = useState<ScannedPackage | null>(null);
  const isNew = target.kind === 'new';

  function next() {
    // Whoever scanned one package probably has more of them.
    setScanning(found !== null);
    setFound(null);
    setRound(round + 1);
  }
  if (isScanning) {
    return (
      <PackageScanner
        onFound={(scanned) => {
          setFound(scanned);
          setScanning(false);
        }}
        onCancel={() => setScanning(false)}
      />
    );
  }
  return (
    <Form
      key={isNew ? `${round}:${found?.code ?? ''}` : target.item.id}
      target={target}
      scanned={found}
      onSaved={onClose}
      onNext={isNew ? next : undefined}
      onScan={isNew ? () => setScanning(true) : undefined}
      onPhotos={
        isNew && features?.aiPhotoImport
          ? (place) => {
              onClose();
              router.push({ pathname: '/pantry/scan', params: place ? { place } : {} });
            }
          : undefined
      }
      onRemove={onRemove}
      onFinds={onFinds}
    />
  );
}

interface Draft {
  text: string;
  amount: string;
  /** Null as long as nobody chose one. */
  unit: Unit | null;
  location: Location | null;
  /** Undefined as long as Kirja is to guess it. */
  expiresOn?: string | null;
  openedOn: string | null;
  /** Undefined as long as nobody changed it. */
  isStaple?: boolean;
}

const writeNumber = (quantity: number, language: string) =>
  new Intl.NumberFormat(language, { maximumFractionDigits: 3, useGrouping: false }).format(
    quantity,
  );

function draftOf(target: PantryTarget, scanned: ScannedPackage | null, language: string): Draft {
  const written = (quantity: number | null) =>
    quantity === null ? '' : writeNumber(quantity, language);
  if (target.kind === 'new') {
    const { name = '', quantity = null, unit = null } = scanned?.product ?? {};
    return {
      text: name,
      amount: written(quantity),
      unit,
      location: target.location,
      openedOn: null,
    };
  }
  const { text, quantity, unit, location, expiresOn, expiresIsGuess, openedOn } = target.item;
  return {
    text,
    amount: written(quantity),
    unit,
    location,
    ...(expiresIsGuess ? {} : { expiresOn }),
    openedOn,
  };
}

interface FormProps {
  target: PantryTarget;
  /** Fills in something new. */
  scanned: ScannedPackage | null;
  onSaved: () => void;
  /** Saves and starts the next one. */
  onNext?: () => void;
  /** Reads a barcode instead. */
  onScan?: () => void;
  /** Reads photos of the chosen place instead. */
  onPhotos?: (place: ScanSubject | null) => void;
  onRemove: () => void;
  onFinds: (name: string) => void;
}

function Form(props: FormProps) {
  const { target, scanned, onSaved, onNext, onScan, onPhotos, onRemove, onFinds } = props;
  const { t, i18n } = useTranslation();
  const { language } = i18n;
  const { db } = useApp();
  const shopper = useShopper();
  const catalog = useCatalog();
  const today = useToday();
  const [draft, setDraft] = useState(() => draftOf(target, scanned, language));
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

  const expected = expectedOf();
  const expiresOn = draft.expiresOn === undefined ? expected : draft.expiresOn;
  const isGuess = draft.expiresOn === undefined && expected !== null;

  function expectedOf(): string | null {
    const before = target.kind === 'item' ? target.item : null;
    if (before && before.location === location && before.openedOn === draft.openedOn) {
      return before.expiresOn;
    }
    const date = product ? expectedExpiry(product, location, today, draft.openedOn !== null) : null;
    // Opening something does not make it keep longer.
    const isEarlier = before?.expiresOn && before.location === location && date;
    return isEarlier && before.expiresOn! < date ? before.expiresOn : date;
  }
  function takeName() {
    if (!inName) return;
    change({
      text: inName.name,
      amount: writeNumber(upperEnd(inName.quantity!), language),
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
      expiresOn,
      expiresIsGuess: expiresOn === null ? null : isGuess,
      openedOn: draft.openedOn,
    };
    if (target.kind === 'item') await changePantryItem(db, shopper, target.item.id, values);
    else await addToPantry(db, shopper, values);
    if (scanned) await remember(scanned, values);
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
  /** The next scan of this package fills in the same, also offline. */
  async function remember({ code, product: read }: ScannedPackage, values: PantryValues) {
    if (!shopper) return;
    const text = values.text.slice(0, 120);
    const amountOf = read?.quantity ? read : values;
    const isBetter = read?.energy && (!product?.energy || product.energy.isEstimate);
    await saveFinds(db, shopper, text, {
      package: { code, text, quantity: amountOf.quantity || null, unit: amountOf.unit },
      ...(isBetter ? { energy: read.energy } : {}),
    });
  }
  const disabled = busy || !shopper || !name || !amount;
  return (
    <View style={styles.form}>
      {scanned ? (
        <ScannedNote scanned={scanned} />
      ) : (
        <View style={styles.chips}>
          {onScan ? <Button icon="barcode" label={t('barcode.scan')} onPress={onScan} /> : null}
          {onPhotos ? (
            <>
              <Button
                icon="camera"
                label={t('pantry.photosShort')}
                onPress={() => onPhotos(draft.location)}
              />
              <Button
                icon="document"
                label={t('pantry.receiptShort')}
                onPress={() => onPhotos('receipt')}
              />
            </>
          ) : null}
        </View>
      )}
      <View style={styles.name}>
        <Input
          label={t('pantry.name')}
          need="required"
          value={draft.text}
          autoFocus={target.kind === 'new' && !draft.text}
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
            value={inName ? writeNumber(upperEnd(inName.quantity!), language) : draft.amount}
            inputMode="decimal"
            maxLength={12}
            selectTextOnFocus
            onFocus={takeName}
            error={amount ? undefined : t('pantry.badAmount')}
            onChangeText={(text) => change({ amount: text })}
          />
        </View>
        <View style={styles.grow}>
          <UnitField value={shownUnit} onChange={(code) => change({ unit: code })} />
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
      <ExpiryField
        value={expiresOn}
        isGuess={isGuess}
        onChange={(date) => change({ expiresOn: date })}
      />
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

/** Where the values of a scanned package come from, or why there are none. */
function ScannedNote({ scanned }: { scanned: ScannedPackage }) {
  const { t } = useTranslation();
  const { product, source, reason } = scanned;
  if (!product) {
    return (
      <Text color="inkMuted" role="status">
        {t(reason === 'unavailable' ? 'barcode.unavailable' : 'barcode.unknown')}
      </Text>
    );
  }
  if (source === null) return null;
  const { energy } = product;
  return (
    <Text variant="small" color="inkMuted" role="status">
      {[
        t('barcode.source'),
        energy ? t('barcode.kcal', { count: Math.round(energy.kcal), unit: energy.per }) : '',
      ]
        .filter(Boolean)
        .join(' ')}
    </Text>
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
