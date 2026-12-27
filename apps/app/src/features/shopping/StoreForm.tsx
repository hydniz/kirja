import type { Store } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { goBack } from '@/lib/go-back';
import { useTheme } from '@/theme/theme';
import { Spot, BackButton, Button, Field, Input, moveItem, Screen, SortableList, Text } from '@/ui';
import { chooseStore, deleteStore, saveStore } from './store';
import { completeOrder } from './use-shopping';

interface StoreFormProps {
  /** Null for a new one. */
  store: Store | null;
  /** The list a new store is used for, null for the main one. */
  listId: string | null;
  /** Where a new one starts, the usual order when left out. */
  learned?: readonly string[];
}

/** A store and the way through its aisles. */
export function StoreForm({ store, listId, learned }: StoreFormProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db } = useApp();
  const shopper = useShopper();
  const [name, setName] = useState(store?.name ?? '');
  const [order, setOrder] = useState(() => completeOrder(store?.aisleOrder ?? learned ?? []));
  return (
    <Screen
      title={store?.name ?? t('shopping.newStore')}
      before={<BackButton fallback="/shopping" />}
      actions={
        <Button
          kind="primary"
          label={t('common.save')}
          disabled={name.trim() === '' || !shopper}
          onPress={async () => {
            if (!shopper) return;
            const values = { name: name.trim(), aisleOrder: order };
            const id = await saveStore(db, shopper.householdId, store?.id ?? null, values);
            if (!store) await chooseStore(db, shopper.householdId, listId, id);
            goBack('/shopping');
          }}
        />
      }
    >
      <Input label={t('common.name')} value={name} onChangeText={setName} maxLength={120} />
      <Spot name="store.order">
        <Field label={t('shopping.order')}>
          <SortableList
            items={order}
            keyOf={(aisle) => aisle}
            onMove={(from, to) => setOrder(moveItem(order, from, to))}
            renderItem={(aisle, handle) => (
              <View style={[styles.row, { borderBottomColor: colors.rowLine }]}>
                <Text style={styles.name}>{t(`aisles.${aisle}` as 'aisles.other')}</Text>
                {handle}
              </View>
            )}
          />
        </Field>
      </Spot>
      {store ? (
        <Button
          icon="trash"
          label={t('shopping.deleteStore')}
          onPress={() => void deleteStore(db, store.id).then(() => goBack('/shopping'))}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1 },
  name: { flex: 1 },
});
