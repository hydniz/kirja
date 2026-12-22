import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { AmountField } from '@/features/shopping/ItemSheet';
import { space } from '@/theme/tokens';
import { Button, DateField, Field, Input, Sheet, Tabs } from '@/ui';
import { changePantryItem, locations, type PantryChanges } from './store';
import type { StoredItem } from './use-pantry';

interface PantrySheetProps {
  entry: StoredItem | null;
  onClose: () => void;
  onRemove: () => void;
}

/** One thing at home. Changes count right away. */
export function PantrySheet({ entry, onClose, onRemove }: PantrySheetProps) {
  return (
    <Sheet open={entry !== null} onClose={onClose} title={entry?.item.text ?? ''}>
      {entry ? <Details key={entry.item.id} entry={entry} onRemove={onRemove} /> : null}
    </Sheet>
  );
}

function Details({ entry: { item }, onRemove }: { entry: StoredItem; onRemove: () => void }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const shopper = useShopper();
  const [name, setName] = useState(item.text);
  const change = (changes: PantryChanges) => {
    if (shopper) void changePantryItem(db, shopper, item.id, changes);
  };
  return (
    <View style={styles.form}>
      <Input
        label={t('pantry.name')}
        value={name}
        maxLength={200}
        onChangeText={setName}
        onBlur={() => {
          if (name.trim() && name.trim() !== item.text) change({ text: name.trim() });
        }}
      />
      <AmountField label={t('shopping.amount')} value={item} onChange={change} />
      <Field label={t('pantry.place')}>
        <Tabs
          label={t('pantry.place')}
          value={item.location}
          options={locations.map((value) => ({ value, label: t(`pantry.places.${value}`) }))}
          onChange={(location) => change({ location })}
        />
      </Field>
      <DateField
        label={t('pantry.expires')}
        value={item.expiresOn}
        emptyText={t('pantry.noDate')}
        onChange={(expiresOn) => change({ expiresOn })}
      />
      <DateField
        label={t('pantry.opened')}
        value={item.openedOn}
        emptyText={t('pantry.noDate')}
        onChange={(openedOn) => change({ openedOn })}
      />
      <Button size="large" icon="trash" label={t('common.remove')} onPress={onRemove} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg, paddingTop: space.xs } });
