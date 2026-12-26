import type { Unit } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { useCatalog, useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { readAmount } from '@/lib/amount';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Spot, Button, Field, IconButton, Input, Sheet, Text } from '@/ui';
import { PlaceCard } from './PlaceCard';
import { setStaple } from './staples';
import { UnitChips } from './UnitChips';
import { useStaples, type SuppliedStaple } from './use-pantry';

/** What should always be at home. It goes on the shopping list by itself when it runs low. */
export function Staples() {
  const { t } = useTranslation();
  const staples = useStaples() ?? [];
  const [target, setTarget] = useState<SuppliedStaple | 'new' | null>(null);
  return (
    <>
      <Spot name="pantry.staples">
        <PlaceCard
          title={t('pantry.staples')}
          count={staples.length}
          action={
            <IconButton
              kind="quiet"
              icon="plus"
              label={`${t('pantry.staples')}: ${t('pantry.add')}`}
              onPress={() => setTarget('new')}
            />
          }
        >
          {staples.map((entry) => (
            <Row key={entry.product.key} entry={entry} onPress={() => setTarget(entry)} />
          ))}
        </PlaceCard>
      </Spot>
      <Sheet
        open={target !== null}
        onClose={() => setTarget(null)}
        title={target && target !== 'new' ? target.product.name : t('pantry.staples')}
      >
        {target ? (
          <Form entry={target === 'new' ? null : target} onDone={() => setTarget(null)} />
        ) : null}
      </Sheet>
    </>
  );
}

function Row({ entry, onPress }: { entry: SuppliedStaple; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { product, supply } = entry;
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: colors.line },
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.grow}>{product.name}</Text>
      <Text variant="small" color={supply === 'enough' ? 'inkMuted' : 'accent'}>
        {t(`pantry.supply.${supply}`)}
      </Text>
    </Pressable>
  );
}

function Form({ entry, onDone }: { entry: SuppliedStaple | null; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const catalog = useCatalog();
  const [text, setText] = useState('');
  const [amountDraft, setAmount] = useState(() =>
    typeof entry?.staple.quantity === 'number'
      ? new Intl.NumberFormat(i18n.language, {
          maximumFractionDigits: 3,
          useGrouping: false,
        }).format(entry.staple.quantity)
      : '',
  );
  const [chosen, setUnit] = useState<Unit | null>(entry?.staple.unit ?? null);
  const [busy, setBusy] = useState(false);
  const name = entry?.product.name ?? text.trim();
  const product = entry?.product ?? (name ? catalog?.find(name) : undefined);
  const amount = readAmount(amountDraft);
  const unit = chosen ?? amount?.unit ?? product?.defaultUnit ?? 'piece';

  async function save(isStaple: boolean) {
    if (!shopper || !amount || !name) return;
    setBusy(true);
    const { quantity } = amount;
    const wanted = quantity ? { quantity, unit } : { quantity: null, unit: null };
    await setStaple(db, shopper, name.slice(0, 120), isStaple ? wanted : null);
    onDone();
  }
  return (
    <View style={styles.form}>
      {entry ? null : (
        <View style={styles.name}>
          <Input
            label={t('pantry.name')}
            need="required"
            value={text}
            autoFocus
            maxLength={120}
            onChangeText={setText}
          />
          <IngredientSuggestions text={name} onPick={setText} />
        </View>
      )}
      <View style={styles.amount}>
        <View style={styles.number}>
          <Input
            label={t('pantry.buyBelow')}
            value={amountDraft}
            inputMode="decimal"
            maxLength={12}
            selectTextOnFocus
            error={amount ? undefined : t('pantry.badAmount')}
            onChangeText={setAmount}
          />
        </View>
        <View style={styles.units}>
          <Field label={t('pantry.unit')}>
            <UnitChips value={unit} onChange={setUnit} />
          </Field>
        </View>
      </View>
      <View style={styles.buttons}>
        {entry ? (
          <Button
            size="large"
            grow
            icon="trash"
            label={t('common.remove')}
            disabled={busy || !shopper}
            onPress={() => void save(false)}
          />
        ) : null}
        <Button
          size="large"
          grow
          kind="primary"
          label={t('common.save')}
          disabled={busy || !shopper || !name || !amount}
          onPress={() => void save(true)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingVertical: space.sm,
    borderTopWidth: 1,
  },
  pressed: { opacity: 0.6 },
  form: { gap: space.lg, paddingTop: space.xs },
  name: { gap: space.sm },
  amount: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  number: { width: 150 },
  units: { flex: 1, minWidth: 220 },
  buttons: { flexDirection: 'row', gap: space.sm },
});
