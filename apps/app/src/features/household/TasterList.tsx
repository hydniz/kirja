import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, ListRow } from '@/ui';
import { TasterSheet } from './TasterSheet';
import { useTasters, type Taster } from './use-household';

export function TasterList({ householdId }: { householdId: string }) {
  const { t } = useTranslation();
  const tasters = useTasters(householdId);
  const [editing, setEditing] = useState<Taster | null | undefined>();
  return (
    <View style={styles.list}>
      <View>
        {tasters?.map((taster) => (
          <ListRow
            key={taster.id}
            label={taster.name}
            value={taster.dietTags.map((tag) => t(`diet.${tag}`)).join(', ')}
            onPress={() => setEditing(taster)}
          />
        ))}
      </View>
      <View style={styles.row}>
        <Button icon="plus" label={t('tasters.add')} onPress={() => setEditing(null)} />
      </View>
      <TasterSheet
        householdId={householdId}
        taster={editing}
        onClose={() => setEditing(undefined)}
      />
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: space.md }, row: { flexDirection: 'row' } });
